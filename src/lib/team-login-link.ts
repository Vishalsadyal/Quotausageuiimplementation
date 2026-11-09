import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "src/lib/prisma";
import { getRequiredEnv } from "src/lib/env";

/**
 * One-time login links: the team owner opens a candidate's account (Team > Candidates > Login), usually in a
 * private window so the owner's own session stays. Signed with JWT_SECRET, valid 2 minutes, usable once
 * (the used nonce is recorded in AuditLog). No password is shown or changed.
 */

const TTL_MS = 2 * 60 * 1000;
type Payload = { u: string; t: string; o: string; exp: number; n: string };

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const sign = (body: string) => createHmac("sha256", `${getRequiredEnv("JWT_SECRET", { minLength: 24 })}:team-login-link`).update(body).digest("base64url");

export function createTeamLoginToken(input: { candidateUserId: string; teamId: string; ownerId: string }) {
  const payload: Payload = { u: input.candidateUserId, t: input.teamId, o: input.ownerId, exp: Date.now() + TTL_MS, n: randomBytes(12).toString("hex") };
  const body = b64(JSON.stringify(payload));
  return { token: `${body}.${sign(body)}`, expiresAt: new Date(payload.exp) };
}

export type LinkCheck = { ok: true; payload: Payload } | { ok: false; reason: "invalid" | "expired" | "used" | "not_allowed" };

/** Checks signature, expiry, single use and that the candidate is still in that owner's active team. */
export async function checkTeamLoginToken(token: string): Promise<LinkCheck> {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return { ok: false, reason: "invalid" };
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "invalid" };
  let payload: Payload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (!payload?.u || !payload.n || Date.now() > Number(payload.exp)) return { ok: false, reason: "expired" };
  const used = await prisma.auditLog.findFirst({ where: { action: "team.candidate_login_link_used", targetId: payload.n }, select: { id: true } });
  if (used) return { ok: false, reason: "used" };
  const candidate = await prisma.teamCandidate.findUnique({ where: { userId: payload.u }, include: { team: { select: { id: true, ownerId: true } } } });
  if (!candidate || candidate.team.id !== payload.t || candidate.team.ownerId !== payload.o) return { ok: false, reason: "not_allowed" };
  return { ok: true, payload };
}
