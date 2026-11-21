import { NextRequest, NextResponse } from "next/server";
import { prisma } from "src/lib/prisma";
import { createSessionAndTokens } from "src/lib/auth";
import { writeAuditLog } from "src/lib/audit";
import { checkTeamLoginToken } from "src/lib/team-login-link";

export const dynamic = "force-dynamic";

const REASON_TEXT: Record<string, string> = {
  invalid: "This login link is not valid.",
  expired: "This login link has expired (links work for 2 minutes).",
  used: "This login link was already used. Each link works once.",
  not_allowed: "This candidate is no longer in that team.",
};

function page(message: string, status: number) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Login link</title></head>
<body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#F4F6F2;color:#16201C;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px">
<div style="max-width:420px;background:#fff;border:1px solid #dce3de;border-radius:16px;padding:28px">
<h1 style="font-size:20px;margin:0 0 8px">Can't log in with this link</h1><p style="margin:0 0 16px;color:#5A6862">${message}</p>
<p style="margin:0;color:#5A6862">Go back to the team dashboard and click <b>Login</b> again.</p></div></body></html>`;
  return new NextResponse(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

/** GET /api/team/login-link?t= : uses a one-time link and logs this browser in as the candidate. */
export async function GET(req: NextRequest) {
  const check = await checkTeamLoginToken(req.nextUrl.searchParams.get("t") || "");
  if ("reason" in check) return page(REASON_TEXT[check.reason], check.reason === "invalid" ? 400 : 410);
  const { payload } = check;

  // Mark the link used before the session exists, so it can't be used twice.
  await writeAuditLog({
    actorUserId: payload.o,
    action: "team.candidate_login_link_used",
    targetType: "login_link",
    targetId: payload.n,
    metadataJson: { teamId: payload.t, candidateUserId: payload.u },
  });
  const user = await prisma.user.findUnique({ where: { id: payload.u }, select: { id: true, email: true, role: true, name: true } });
  if (!user || user.role !== "user") return page(REASON_TEXT.not_allowed, 410);

  const { accessToken, refreshToken } = await createSessionAndTokens({ id: user.id, email: user.email, role: user.role });
  // ?to=site (extension opening a job site next): a tiny "Signed in" page instead of the whole dashboard, so the
  // private window is ready at once; the extension then sends this same tab to Naukri / LinkedIn / Indeed.
  const toSite = req.nextUrl.searchParams.get("to") === "site";
  const response = toSite
    ? new NextResponse(
        `<!doctype html><html><head><meta charset="utf-8"><title>Signed in</title></head><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#F4F6F2;color:#16201C"><p>Signed in as <b>${String(user.name || "").replace(/[<>&"]/g, "")}</b>. Opening the job site…</p></body></html>`,
        { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
      )
    : NextResponse.redirect(`${req.nextUrl.origin}/dashboard`);
  const isProd = process.env.NODE_ENV === "production";
  response.cookies.set("cp_access_token", accessToken, { httpOnly: true, sameSite: "lax", secure: isProd, path: "/", maxAge: Number(process.env.ACCESS_TOKEN_TTL_SECONDS || 15 * 60) });
  response.cookies.set("cp_refresh_token", refreshToken, { httpOnly: true, sameSite: "lax", secure: isProd, path: "/", maxAge: Number(process.env.REFRESH_TOKEN_TTL_SECONDS || 30 * 24 * 60 * 60) });
  response.headers.set("cache-control", "no-store");
  return response;
}
