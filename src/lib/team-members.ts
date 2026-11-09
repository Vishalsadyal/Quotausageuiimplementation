import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import type { Team } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { createUserAccount } from "src/lib/account";
import { writeAuditLog } from "src/lib/audit";
import { sendMail } from "src/lib/mail";
import { emailHtml, emailText, type EmailContent } from "src/lib/email-template";
import { setTemporaryPassword, siteUrl, whatsAppUrl } from "src/lib/agency";
import { TeamInputError, teamSeats } from "src/lib/team";

/**
 * Agency staff (Team > Members). Two ways in:
 *   invite        a one-time join link (7 days) for the person's own account, new or existing; copy it or email it
 *   create login  the owner makes the account; the temporary password is shown once (copy / email / WhatsApp)
 * Seats include the owner (teamSeats). Roles: manager (all candidates) or recruiter (assigned candidates only).
 * A person can be in one team only, and can't also be an agency owner or a managed candidate.
 */

export const MEMBER_ROLES = ["manager", "recruiter"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
const INVITE_DAYS = 7;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function seatUsage(team: Pick<Team, "id" | "planExpiresAt" | "candidateLimit">) {
  const staff = await prisma.teamMember.count({ where: { teamId: team.id, status: { in: ["invited", "active"] } } });
  return { total: teamSeats(team), used: 1 + staff };
}

async function assertSeat(team: Team) {
  const seats = await seatUsage(team);
  if (seats.used >= seats.total) {
    throw new TeamInputError(
      !team.planExpiresAt
        ? "The free agency plan is for the owner only. Upgrade to Team 50 or more to add staff."
        : `All ${seats.total} seats are used (the owner counts as one). Remove someone or upgrade to a bigger plan.`,
      403,
      "NO_SEATS",
    );
  }
}

/** The account (if any) behind an email must be free to join: not an owner, a candidate or someone else's staff. */
async function assertJoinable(team: Team, email: string, userId?: string) {
  const user = userId
    ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, ownedTeam: { select: { id: true } }, teamCandidate: { select: { id: true } }, teamMembership: { select: { teamId: true, status: true } } } })
    : await prisma.user.findUnique({ where: { email }, select: { id: true, role: true, ownedTeam: { select: { id: true } }, teamCandidate: { select: { id: true } }, teamMembership: { select: { teamId: true, status: true } } } });
  if (!user) return null;
  if (user.id === team.ownerId) throw new TeamInputError("That's your own account. You're already the owner.", 409, "IS_OWNER");
  if (user.role !== "user") throw new TeamInputError("Admin accounts can't join a team", 400, "ADMIN_ACCOUNT");
  if (user.ownedTeam) throw new TeamInputError("This account runs its own agency team, so it can't join another one.", 409, "OWNS_TEAM");
  if (user.teamCandidate) throw new TeamInputError("This account is a candidate managed by an agency. Use a different email for staff.", 409, "IS_CANDIDATE");
  if (user.teamMembership && user.teamMembership.status !== "removed" && user.teamMembership.teamId !== team.id) {
    throw new TeamInputError("This person is already staff in another agency team.", 409, "OTHER_TEAM");
  }
  return user;
}

// Emails use the shared branded layout (src/lib/email-template.ts); `text` is also what Copy / WhatsApp share.
type Mail = { subject: string; text: string; html?: string };
const teamBrand = (team: Pick<Team, "name" | "brandName" | "brandColor" | "whiteLabel">) => ({
  name: team.whiteLabel ? team.brandName || team.name : team.name,
  color: team.whiteLabel ? team.brandColor : null,
});

function inviteEmail(input: { teamName: string; inviterName: string; role: MemberRole; url: string; brand?: EmailContent["brand"] }): Mail {
  const roleText = input.role === "manager" ? "a manager (you see all candidates)" : "a recruiter (you see the candidates assigned to you)";
  const content: EmailContent = {
    preheader: `Join ${input.teamName} on AutoApply CV`,
    heading: `You're invited to join ${input.teamName}`,
    paragraphs: [
      `Hi, ${input.inviterName} invited you to join ${input.teamName} as ${roleText}.`,
      `You'll run job applications for the team's candidates on LinkedIn, Naukri and Indeed from one team dashboard.`,
    ],
    details: [
      { label: "Team", value: input.teamName },
      { label: "Your role", value: input.role === "manager" ? "Manager" : "Recruiter" },
      { label: "Link valid for", value: `${INVITE_DAYS} days` },
    ],
    button: { label: "Accept the invite", url: input.url },
    note: "Log in with your AutoApply CV account, or create one with this email address. If you weren't expecting this, you can ignore this email.",
    brand: input.brand,
  };
  return { subject: `${input.inviterName} invited you to ${input.teamName}`, text: emailText(content), html: emailHtml(content) };
}

function loginEmail(input: { teamName: string; name: string; email: string; password: string; role: MemberRole; brand?: EmailContent["brand"] }): Mail {
  const content: EmailContent = {
    preheader: `Your login for ${input.teamName}`,
    heading: `Your ${input.teamName} login is ready`,
    paragraphs: [
      `Hi ${input.name.split(/\s+/)[0] || "there"}, you've been added to ${input.teamName} as ${input.role === "manager" ? "a manager" : "a recruiter"}.`,
      "Use these details to log in to the team dashboard:",
    ],
    details: [
      { label: "Email", value: input.email },
      { label: "Temporary password", value: input.password },
      { label: "Role", value: input.role === "manager" ? "Manager" : "Recruiter" },
    ],
    button: { label: "Log in", url: `${siteUrl()}/login` },
    note: "Please change this password after you log in (Settings > Password).",
    brand: input.brand,
  };
  return { subject: `Your ${input.teamName} login`, text: emailText(content), html: emailHtml(content) };
}

async function trySend(to: string, mail: Mail, template: string) {
  try {
    await sendMail({ to, subject: mail.subject, text: mail.text, html: mail.html || emailHtml({ heading: mail.subject, paragraphs: mail.text.split(/\n{2,}/) }), template });
    return true;
  } catch {
    return false;
  }
}

export async function inviteMember(team: Team, actor: { id: string; name: string }, input: { email: string; name: string; role: MemberRole; sendEmail: boolean }) {
  await assertJoinable(team, input.email);
  const existing = await prisma.teamMember.findUnique({ where: { teamId_email: { teamId: team.id, email: input.email } } });
  if (existing && existing.status === "active") throw new TeamInputError("This person is already in your team.", 409, "ALREADY_MEMBER");
  if (!existing || existing.status === "removed") await assertSeat(team);

  const token = randomBytes(24).toString("base64url");
  const data = {
    name: input.name,
    role: input.role,
    status: "invited",
    userId: null,
    inviteTokenHash: hashToken(token),
    inviteExpiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
    invitedById: actor.id,
  };
  const member = existing
    ? await prisma.teamMember.update({ where: { id: existing.id }, data })
    : await prisma.teamMember.create({ data: { ...data, teamId: team.id, email: input.email } });
  const url = `${siteUrl()}/team/join?t=${encodeURIComponent(token)}`;
  const mail = inviteEmail({ teamName: team.brandName || team.name, inviterName: actor.name, role: input.role, url, brand: teamBrand(team) });
  const emailed = input.sendEmail ? await trySend(input.email, mail, "team_invite") : false;
  await writeAuditLog({ actorUserId: actor.id, action: "team.member_invited", targetType: "team_member", targetId: member.id, metadataJson: { teamId: team.id, email: input.email, role: input.role, emailed } }).catch(() => null);
  return { member, inviteUrl: url, emailed, message: mail.text, mailSubject: mail.subject };
}

export async function createMemberLogin(team: Team, actor: { id: string; name: string }, input: { email: string; name: string; role: MemberRole; phone: string; sendEmail: boolean }) {
  const exists = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (exists) throw new TeamInputError("This email already has an AutoApply CV account. Send an invite instead, so they keep their own password.", 409, "EMAIL_EXISTS");
  const existing = await prisma.teamMember.findUnique({ where: { teamId_email: { teamId: team.id, email: input.email } } });
  if (!existing || existing.status === "removed") await assertSeat(team);

  const user = await createUserAccount({
    name: input.name || input.email.split("@")[0],
    email: input.email,
    phone: input.phone || null,
    passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 10),
    // Staff work in the team dashboard; they are not sent through the candidate onboarding.
    onboardingCompleted: true,
  });
  const password = await setTemporaryPassword(user.id);
  const data = { name: input.name, role: input.role, status: "active", userId: user.id, inviteTokenHash: null, inviteExpiresAt: null, invitedById: actor.id };
  const member = existing
    ? await prisma.teamMember.update({ where: { id: existing.id }, data })
    : await prisma.teamMember.create({ data: { ...data, teamId: team.id, email: input.email } });
  const mail = loginEmail({ teamName: team.brandName || team.name, name: input.name, email: input.email, password, role: input.role, brand: teamBrand(team) });
  const emailed = input.sendEmail ? await trySend(input.email, mail, "team_member_login") : false;
  await writeAuditLog({ actorUserId: actor.id, action: "team.member_created_login", targetType: "team_member", targetId: member.id, metadataJson: { teamId: team.id, email: input.email, role: input.role, userId: user.id, emailed } }).catch(() => null);
  return {
    member,
    email: input.email,
    password,
    loginUrl: `${siteUrl()}/login`,
    emailed,
    message: mail.text,
    mailSubject: mail.subject,
    whatsappUrl: input.phone ? whatsAppUrl(input.phone, mail.text) : null,
  };
}

/** Invite details for the join page (no secrets). */
export async function inviteInfo(token: string) {
  const member = await prisma.teamMember.findUnique({ where: { inviteTokenHash: hashToken(token) }, include: { team: { select: { name: true, brandName: true, owner: { select: { name: true } } } } } });
  if (!member || member.status !== "invited") return { ok: false as const, reason: "This invite was already used or cancelled." };
  if (!member.inviteExpiresAt || member.inviteExpiresAt < new Date()) return { ok: false as const, reason: "This invite has expired. Ask for a new one." };
  return { ok: true as const, email: member.email, role: member.role, teamName: member.team.brandName || member.team.name, inviterName: member.team.owner.name };
}

export async function acceptInvite(token: string, user: { id: string; email: string }) {
  const member = await prisma.teamMember.findUnique({ where: { inviteTokenHash: hashToken(token) }, include: { team: true } });
  if (!member || member.status !== "invited") throw new TeamInputError("This invite was already used or cancelled.", 410, "INVITE_USED");
  if (!member.inviteExpiresAt || member.inviteExpiresAt < new Date()) throw new TeamInputError("This invite has expired. Ask for a new one.", 410, "INVITE_EXPIRED");
  if (member.email.toLowerCase() !== user.email.toLowerCase()) {
    throw new TeamInputError(`This invite is for ${member.email}. Log in with that email to accept it.`, 403, "WRONG_ACCOUNT");
  }
  await assertJoinable(member.team, user.email, user.id);
  const updated = await prisma.teamMember.update({ where: { id: member.id }, data: { userId: user.id, status: "active", inviteTokenHash: null, inviteExpiresAt: null } });
  // Staff work in the team dashboard; skip the candidate onboarding for them.
  await prisma.user.update({ where: { id: user.id }, data: { onboardingCompleted: true } }).catch(() => null);
  await writeAuditLog({ actorUserId: user.id, action: "team.member_joined", targetType: "team_member", targetId: member.id, metadataJson: { teamId: member.teamId } }).catch(() => null);
  return updated;
}

export async function removeMember(team: Team, actorId: string, memberId: string) {
  const member = await prisma.teamMember.findFirst({ where: { id: memberId, teamId: team.id } });
  if (!member) throw new TeamInputError("Staff member not found", 404, "NOT_FOUND");
  // Their candidates go back to unassigned (the owner and managers still see them). Nothing is deleted.
  await prisma.$transaction([
    prisma.teamCandidate.updateMany({ where: { teamId: team.id, assignedMemberId: member.id }, data: { assignedMemberId: null } }),
    prisma.teamMember.update({ where: { id: member.id }, data: { status: "removed", userId: null, inviteTokenHash: null, inviteExpiresAt: null } }),
  ]);
  await writeAuditLog({ actorUserId: actorId, action: "team.member_removed", targetType: "team_member", targetId: member.id, metadataJson: { teamId: team.id, email: member.email } }).catch(() => null);
}

export async function resetMemberPassword(team: Team, actorId: string, memberId: string) {
  const member = await prisma.teamMember.findFirst({ where: { id: memberId, teamId: team.id, status: "active" } });
  if (!member?.userId) throw new TeamInputError("Staff member not found", 404, "NOT_FOUND");
  // Only for logins the owner created; people who joined by invite keep their own password.
  const created = await prisma.auditLog.findFirst({ where: { action: "team.member_created_login", targetId: member.id }, select: { id: true } });
  if (!created) throw new TeamInputError("This person joined with their own account and keeps their own password.", 409, "OWN_ACCOUNT");
  const password = await setTemporaryPassword(member.userId);
  const mail = loginEmail({ teamName: team.brandName || team.name, name: member.name, email: member.email, password, role: member.role as MemberRole, brand: teamBrand(team) });
  await writeAuditLog({ actorUserId: actorId, action: "team.member_password_reset", targetType: "team_member", targetId: member.id, metadataJson: { teamId: team.id } }).catch(() => null);
  return { email: member.email, password, loginUrl: `${siteUrl()}/login`, message: mail.text, mailSubject: mail.subject };
}

export async function emailMemberLogin(to: string, mail: Mail) {
  return trySend(to, mail, "team_member_login");
}
