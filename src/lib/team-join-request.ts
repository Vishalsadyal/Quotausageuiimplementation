import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { Team } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { getRequiredEnv } from "src/lib/env";
import { writeAuditLog } from "src/lib/audit";
import { siteUrl } from "src/lib/agency";
import { sendMail } from "src/lib/mail";
import { emailHtml, emailText, type EmailContent } from "src/lib/email-template";
import { TeamInputError } from "src/lib/team";
import { syncTeamCandidatePro, teamIsActive } from "src/lib/team-core";

/**
 * "Join request" for a candidate who already has an AutoApply CV account: instead of asking the agency for that
 * person's password, the person gets a link, logs in to their OWN account and taps Allow. That tap is their consent.
 * The link is signed (JWT_SECRET), works 7 days, only for the email it was sent to, and only once.
 * Nothing is stored until it is accepted (no new table); the used nonce is recorded in AuditLog.
 */

const TTL_MS = 7 * 24 * 60 * 60 * 1000;
type Payload = { t: string; e: string; a: string | null; by: string; exp: number; n: string };

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const sign = (body: string) => createHmac("sha256", `${getRequiredEnv("JWT_SECRET", { minLength: 24 })}:team-join-request`).update(body).digest("base64url");

function createToken(input: { teamId: string; email: string; assignTo: string | null; by: string }) {
  const payload: Payload = { t: input.teamId, e: input.email.toLowerCase(), a: input.assignTo, by: input.by, exp: Date.now() + TTL_MS, n: randomBytes(12).toString("hex") };
  const body = b64(JSON.stringify(payload));
  return { token: `${body}.${sign(body)}`, expiresAt: new Date(payload.exp) };
}

function readToken(token: string): Payload | null {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Payload;
    return p?.t && p.e && p.n ? p : null;
  } catch {
    return null;
  }
}

const brandOf = (team: Pick<Team, "name" | "brandName" | "brandColor" | "whiteLabel">) => ({
  name: team.whiteLabel ? team.brandName || team.name : team.name,
  color: team.whiteLabel ? team.brandColor : null,
});

/** The agency asks an existing account holder to join. Returns the link (to share on WhatsApp too). */
export async function createJoinRequest(team: Team, actor: { id: string; name: string }, input: { email: string; name?: string; assignTo: string | null }) {
  if (!teamIsActive(team)) throw new TeamInputError("Your team plan is paused or has ended. Renew it to add candidates.", 403, "TEAM_INACTIVE");
  const count = await prisma.teamCandidate.count({ where: { teamId: team.id } });
  if (count >= team.candidateLimit) throw new TeamInputError(`Your plan allows ${team.candidateLimit} candidates. Upgrade to add more.`, 403, "CANDIDATE_LIMIT");
  const { token, expiresAt } = createToken({ teamId: team.id, email: input.email, assignTo: input.assignTo, by: actor.id });
  const url = `${siteUrl()}/team/candidate-join?t=${encodeURIComponent(token)}`;
  const teamName = team.brandName || team.name;
  const first = (input.name || "").trim().split(/\s+/)[0] || "there";
  const content: EmailContent = {
    preheader: `${teamName} wants to run your job search`,
    heading: `${teamName} wants to help with your job search`,
    paragraphs: [
      `Hi ${first}, ${teamName} would like to apply for jobs for you on LinkedIn, Naukri and Indeed using your AutoApply CV account.`,
      "Your password stays private: you just log in to your own account and tap Allow. Your CV, profile and past applications stay exactly as they are, and you can leave the agency any time.",
    ],
    details: [
      { label: "Agency", value: teamName },
      { label: "Your account", value: input.email },
      { label: "Link works until", value: expiresAt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) },
    ],
    button: { label: "Review and allow", url },
    note: "Didn't expect this? You can ignore this email; nothing changes unless you tap Allow.",
    brand: brandOf(team),
  };
  const mail = { subject: `${teamName} wants to help with your job search`, text: emailText(content), html: emailHtml(content) };
  let emailed = false;
  try {
    await sendMail({ to: input.email, subject: mail.subject, text: mail.text, html: mail.html, template: "team_candidate_join_request" });
    emailed = true;
  } catch {
    emailed = false;
  }
  await writeAuditLog({
    actorUserId: actor.id,
    action: "team.candidate_join_requested",
    targetType: "team",
    targetId: team.id,
    metadataJson: { teamId: team.id, email: input.email, emailed },
  }).catch(() => null);
  const whatsappText = [
    `Hi ${first} 👋`,
    "",
    `*${teamName}* would like to apply for jobs for you through your AutoApply CV account.`,
    "",
    "Your password stays private: open the link, log in and tap *Allow*.",
    "",
    `👉 ${url}`,
  ].join("\n");
  return { url, emailed, expiresAt, message: whatsappText };
}

type Check =
  | { ok: true; payload: Payload; team: Team }
  | { ok: false; reason: string };

async function check(token: string): Promise<Check> {
  const payload = readToken(token);
  if (!payload) return { ok: false, reason: "This link is not valid. Ask the agency to send it again." };
  if (Date.now() > Number(payload.exp)) return { ok: false, reason: "This link has expired. Ask the agency to send a new one." };
  const used = await prisma.auditLog.findFirst({ where: { action: "team.candidate_join_request_used", targetId: payload.n }, select: { id: true } });
  if (used) return { ok: false, reason: "This link was already used." };
  const team = await prisma.team.findUnique({ where: { id: payload.t } });
  if (!team || !teamIsActive(team)) return { ok: false, reason: "This agency's team plan is not active right now." };
  return { ok: true, payload, team };
}

/** For the join page (no login needed): which agency, and for which email (partly hidden). */
export async function joinRequestInfo(token: string) {
  const c = await check(token);
  if ("reason" in c) return { ok: false as const, reason: c.reason };
  const [user, domain] = c.payload.e.split("@");
  const masked = `${user.slice(0, 2)}${"•".repeat(Math.max(1, user.length - 2))}@${domain}`;
  return { ok: true as const, teamName: c.team.brandName || c.team.name, email: c.payload.e, maskedEmail: masked, brandColor: c.team.whiteLabel ? c.team.brandColor : "" };
}

/** The signed-in person (same email) allows the agency: they become its candidate, with consent recorded now. */
export async function acceptJoinRequest(token: string, me: { id: string; email: string }) {
  const c = await check(token);
  if ("reason" in c) throw new TeamInputError(c.reason, 410, "REQUEST_INVALID");
  if (me.email.toLowerCase() !== c.payload.e) throw new TeamInputError(`This request is for ${c.payload.e}. Log in with that account to accept it.`, 403, "WRONG_ACCOUNT");
  const team = c.team;
  const user = await prisma.user.findUnique({
    where: { id: me.id },
    select: { id: true, role: true, ownedTeam: { select: { id: true } }, teamCandidate: { select: { teamId: true } }, teamMembership: { select: { status: true } } },
  });
  if (!user || user.role !== "user") throw new TeamInputError("This account can't join as a candidate.", 403, "NOT_ALLOWED");
  if (user.ownedTeam) throw new TeamInputError("This account runs its own agency team, so it can't be a candidate.", 409, "IS_OWNER");
  if (user.teamMembership?.status === "active") throw new TeamInputError("This account is agency staff, so it can't be a candidate.", 409, "IS_STAFF");
  if (user.teamCandidate?.teamId === team.id) throw new TeamInputError("You are already with this agency.", 409, "ALREADY_IN_TEAM");
  if (user.teamCandidate) throw new TeamInputError("Your account is already managed by another agency. Leave it first.", 409, "OTHER_TEAM");
  const count = await prisma.teamCandidate.count({ where: { teamId: team.id } });
  if (count >= team.candidateLimit) throw new TeamInputError("This agency's plan is full right now. Ask them to make room.", 403, "CANDIDATE_LIMIT");
  // Assigned staff member must still be active in this team.
  const assignTo = c.payload.a
    ? (await prisma.teamMember.findFirst({ where: { id: c.payload.a, teamId: team.id, status: "active" }, select: { id: true } }))?.id ?? null
    : null;

  const candidate = await prisma.teamCandidate.create({
    data: { teamId: team.id, userId: user.id, consentAt: new Date(), note: "Joined by request (own consent)", assignedMemberId: assignTo },
  });
  await Promise.all([
    writeAuditLog({ actorUserId: user.id, action: "team.candidate_join_request_used", targetType: "join_request", targetId: c.payload.n, metadataJson: { teamId: team.id } }),
    // Same record as a password link: the agency can never reset this account's password.
    writeAuditLog({ actorUserId: user.id, action: "team.candidate_linked", targetType: "user", targetId: user.id, metadataJson: { teamId: team.id, email: me.email, consent: true, via: "join_request" } }),
  ]).catch(() => null);
  await syncTeamCandidatePro(user.id, team).catch(() => null);
  return { candidateId: candidate.id, teamName: team.brandName || team.name };
}
