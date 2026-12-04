import { createHash, createHmac, randomBytes } from "crypto";
import jwt from "jsonwebtoken";
import { cookies, headers } from "next/headers";
import { prisma } from "./prisma";
import { getRequiredEnv } from "./env";

const ACCESS_TOKEN_TTL_SECONDS = Number(process.env.ACCESS_TOKEN_TTL_SECONDS || 15 * 60);
const REFRESH_TOKEN_TTL_SECONDS = Number(process.env.REFRESH_TOKEN_TTL_SECONDS || 30 * 24 * 60 * 60);
const ACCESS_COOKIE = "cp_access_token";
const REFRESH_COOKIE = "cp_refresh_token";
// Holds the admin's own refresh token while they are impersonating a user.
const IMPERSONATOR_COOKIE = "cp_impersonator_refresh";
const IMPERSONATION_TTL_SECONDS = 8 * 60 * 60;

export type AuthUser = {
  id: string;
  email: string;
  role: "user" | "admin";
};

type AccessTokenPayload = AuthUser & {
  sessionId: string;
  tokenType: "access";
};

function getJwtSecret() {
  return getRequiredEnv("JWT_SECRET", { minLength: 24 });
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function signAccessToken(payload: AccessTokenPayload) {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

function verifyAccessToken(token: string) {
  return jwt.verify(token, getJwtSecret()) as AccessTokenPayload & { exp: number; iat: number };
}

// Agency private windows (team login link ?to=site): the extension has ONE background for normal and private
// windows, and its server calls carry the normal window's cookies (the agency owner). So the candidate's private
// window hands the extension a bearer token for the candidate's own session; it is sent as
// "Authorization: Bearer ..." and wins over the cookies. Bound to that session (revocable), 8 hours.
const EXTENSION_TOKEN_TTL_SECONDS = 8 * 60 * 60;

export function createExtensionAccessToken(user: AuthUser, sessionId: string) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role, sessionId, tokenType: "access" } satisfies AccessTokenPayload, getJwtSecret(), {
    expiresIn: EXTENSION_TOKEN_TTL_SECONDS,
  });
}

/** A valid "Authorization: Bearer" token on this request (its session still active), else null. */
async function getAuthUserFromBearer() {
  const header = (await headers()).get("authorization") || "";
  const token = header.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return null;
  try {
    const payload = verifyAccessToken(token);
    if (payload.tokenType !== "access" || !payload.sessionId) return null;
    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      select: { status: true, expiresAt: true, user: { select: { id: true, email: true, role: true } } },
    });
    if (!session || session.status !== "active" || session.expiresAt <= new Date() || session.user.id !== payload.id) return null;
    return { sessionId: payload.sessionId, user: { id: session.user.id, email: session.user.email, role: session.user.role } as AuthUser };
  } catch {
    return null; // expired or invalid: the cookies decide
  }
}

function createRefreshToken() {
  return randomBytes(48).toString("hex");
}

async function getRequestMeta() {
  const h = await headers();
  return {
    userAgent: h.get("user-agent") || undefined,
    ipAddress:
      h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      h.get("x-real-ip") ||
      undefined,
  };
}

function isProd() {
  return process.env.NODE_ENV === "production";
}

export function setAuthCookies(accessToken: string, refreshToken: string) {
  return (async () => {
    const store = await cookies();
    store.set(ACCESS_COOKIE, accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd(),
      path: "/",
      maxAge: ACCESS_TOKEN_TTL_SECONDS,
    });
    store.set(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd(),
      path: "/",
      maxAge: REFRESH_TOKEN_TTL_SECONDS,
    });
  })();
}

export function clearAuthCookies() {
  return (async () => {
    const store = await cookies();
    store.delete(ACCESS_COOKIE);
    store.delete(REFRESH_COOKIE);
  })();
}

/** impersonatorId: the admin opening this session with "view as user", so it isn't counted as the user's own activity. */
export async function createSessionAndTokens(user: AuthUser, options?: { impersonatorId?: string }) {
  const refreshToken = createRefreshToken();
  const family = randomBytes(16).toString("hex");
  const refreshTokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
  const meta = await getRequestMeta();

  const session = await prisma.session.create({
    data: {
      userId: user.id,
      refreshTokenHash,
      family,
      expiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      status: "active",
      impersonatorId: options?.impersonatorId ?? null,
    },
  });

  const accessToken = signAccessToken({
    id: user.id,
    email: user.email,
    role: user.role,
    sessionId: session.id,
    tokenType: "access",
  });

  return { accessToken, refreshToken, sessionId: session.id };
}

// Several requests often renew at the same moment (a page loading 3 APIs, the extension's background calls, a
// dashboard tab) with the same refresh token, usually on different server instances. Each used to make its own new
// token: the last one won, the others failed and cleared the cookies, and the person was logged out. Now the new
// token is computed from the old one (with the server's secret), so every instance makes the SAME new token, and the
// token just replaced keeps working for ROTATION_GRACE_MS.
const ROTATION_GRACE_MS = 2 * 60_000;
type Rotated = Awaited<ReturnType<typeof rotateOnce>>;
const rotating = new Map<string, Promise<Rotated>>(); // requests in this process share one renewal

/** The login really ended (unknown or expired token), as opposed to a database hiccup. */
export class InvalidSessionError extends Error {}

const nextRefreshToken = (current: string) => createHmac("sha512", getJwtSecret()).update(`refresh:${current}`).digest("hex");

export async function rotateRefreshToken(rawRefreshToken: string): Promise<Rotated> {
  const hashed = hashToken(rawRefreshToken);
  const inFlight = rotating.get(hashed);
  if (inFlight) return inFlight;
  const p = rotateOnce(rawRefreshToken, hashed);
  rotating.set(hashed, p);
  try {
    return await p;
  } finally {
    rotating.delete(hashed);
  }
}

async function rotateOnce(rawRefreshToken: string, hashed: string) {
  const newRefreshToken = nextRefreshToken(rawRefreshToken);
  const newRefreshTokenHash = hashToken(newRefreshToken);
  const session =
    (await prisma.session.findFirst({ where: { refreshTokenHash: hashed, status: "active" }, include: { user: true } })) ||
    // Renewed a moment ago by a parallel request: the same new session.
    (await prisma.session.findFirst({
      where: { refreshTokenHash: newRefreshTokenHash, status: "active", lastUsedAt: { gte: new Date(Date.now() - ROTATION_GRACE_MS) } },
      include: { user: true },
    }));

  if (!session) {
    throw new InvalidSessionError("Invalid refresh session");
  }
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.update({ where: { id: session.id }, data: { status: "expired" } });
    throw new InvalidSessionError("Refresh session expired");
  }

  if (session.refreshTokenHash === newRefreshTokenHash) {
    // Grace period: hand out the same new login, and don't extend how long the old token works.
    const { user } = session;
    const accessToken = signAccessToken({ id: user.id, email: user.email, role: user.role, sessionId: session.id, tokenType: "access" });
    return { accessToken, refreshToken: newRefreshToken, user, sessionId: session.id };
  }

  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
  const meta = await getRequestMeta();

  const updated = await prisma.session.update({
    where: { id: session.id },
    data: {
      refreshTokenHash: newRefreshTokenHash,
      expiresAt,
      lastUsedAt: new Date(),
      userAgent: meta.userAgent || session.userAgent,
      ipAddress: meta.ipAddress || session.ipAddress,
    },
    include: { user: true },
  });

  const accessToken = signAccessToken({
    id: updated.user.id,
    email: updated.user.email,
    role: updated.user.role,
    sessionId: updated.id,
    tokenType: "access",
  });

  return {
    accessToken,
    refreshToken: newRefreshToken,
    user: updated.user,
    sessionId: updated.id,
  };
}

export async function revokeByRefreshToken(rawRefreshToken: string) {
  const hashed = hashToken(rawRefreshToken);
  const session = await prisma.session.findFirst({
    where: { refreshTokenHash: hashed, status: "active" },
  });
  if (!session) return;
  await prisma.session.update({
    where: { id: session.id },
    data: { status: "revoked" },
  });
}

export async function getAuthUserFromRequest() {
  const fromBearer = await getAuthUserFromBearer();
  if (fromBearer) return fromBearer;

  const store = await cookies();
  const accessToken = store.get(ACCESS_COOKIE)?.value;

  if (accessToken) {
    try {
      const payload = verifyAccessToken(accessToken);
      const user = await prisma.user.findUnique({
        where: { id: payload.id },
        select: { id: true, email: true, role: true },
      });
      if (!user) {
        await clearAuthCookies().catch(() => null);
        return null;
      }
      return {
        sessionId: payload.sessionId,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
        } as AuthUser,
      };
    } catch {
      // Access token expired or invalid — try refresh below.
    }
  }

  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return null;

  try {
    const rotated = await rotateRefreshToken(refreshToken);
    await setAuthCookies(rotated.accessToken, rotated.refreshToken);
    return {
      sessionId: rotated.sessionId,
      user: {
        id: rotated.user.id,
        email: rotated.user.email,
        role: rotated.user.role,
      } as AuthUser,
    };
  } catch (error) {
    // Only when the login is really over: a database hiccup must not log everyone out.
    if (error instanceof InvalidSessionError) await clearAuthCookies().catch(() => null);
    return null;
  }
}

export function readRefreshTokenFromCookies() {
  return (async () => {
    const store = await cookies();
    return store.get(REFRESH_COOKIE)?.value || null;
  })();
}

export function toClientUser(user: {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  avatar: string | null;
  phone?: string | null;
  currentCity?: string | null;
  addressLine?: string | null;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
  resumeFileName?: string | null;
  onboardingCompleted?: boolean;
  plan: "free" | "pro" | "coach" | "connect";
  createdAt: Date;
  quotaUsed: number;
  quotaTotal: number;
  quotaResetTime: Date;
  hireBalance: number;
  hireSpent: number;
  hirePurchased: number;
  outreachBonusHires?: number;
  dailyHireUsed: number;
  dailyHireCap: number;
  dailyHireResetTime: Date;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar ?? undefined,
    phone: user.phone ?? undefined,
    currentCity: user.currentCity ?? undefined,
    addressLine: user.addressLine ?? undefined,
    linkedinUrl: user.linkedinUrl ?? undefined,
    portfolioUrl: user.portfolioUrl ?? undefined,
    resumeFileName: user.resumeFileName ?? undefined,
    onboardingCompleted: Boolean(user.onboardingCompleted),
    plan: user.plan,
    createdAt: user.createdAt.toISOString(),
    quotaUsed: user.quotaUsed,
    quotaTotal: user.quotaTotal,
    quotaResetTime: user.quotaResetTime.toISOString(),
    hireBalance: user.hireBalance,
    hireSpent: user.hireSpent,
    hirePurchased: user.hirePurchased,
    outreachBonusHires: user.outreachBonusHires ?? 0,
    dailyHireUsed: user.dailyHireUsed,
    dailyHireCap: user.dailyHireCap,
    dailyHireResetTime: user.dailyHireResetTime.toISOString(),
  };
}

export function setImpersonatorCookie(adminRefreshToken: string) {
  return (async () => {
    const store = await cookies();
    store.set(IMPERSONATOR_COOKIE, adminRefreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd(),
      path: "/",
      maxAge: IMPERSONATION_TTL_SECONDS,
    });
  })();
}

export function readImpersonatorCookie() {
  return (async () => {
    const store = await cookies();
    return store.get(IMPERSONATOR_COOKIE)?.value || null;
  })();
}

export function clearImpersonatorCookie() {
  return (async () => {
    const store = await cookies();
    store.delete(IMPERSONATOR_COOKIE);
  })();
}

export async function revokeSessionById(sessionId: string) {
  await prisma.session.updateMany({
    where: { id: sessionId, status: "active" },
    data: { status: "revoked" },
  });
}

// Returns the admin behind the current impersonation, if any.
export async function getImpersonator() {
  const token = await readImpersonatorCookie();
  if (!token) return null;
  const session = await prisma.session.findFirst({
    where: { refreshTokenHash: hashToken(token), status: "active", expiresAt: { gt: new Date() } },
    include: { user: { select: { id: true, email: true, name: true, role: true } } },
  });
  if (!session || session.user.role !== "admin") return null;
  return { id: session.user.id, email: session.user.email, name: session.user.name };
}
