import { after } from "next/server";
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import type { Prisma, Team } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { fail } from "src/lib/api";
import { requireAuth } from "src/lib/guards";
import { createUserAccount } from "src/lib/account";
import { writeAuditLog } from "src/lib/audit";
import { parseResumeFile } from "src/lib/resume-parser";
import { readCvFacts } from "src/lib/resume-rules";
import { smartJobTitles } from "src/lib/job-titles-smart";
import { parseResumeWithAi } from "src/lib/resume-ai-parser";
import { mergeResumeFields, saveResumeForUser } from "src/lib/resume-store";
import { generateSearchProfileForUser } from "src/lib/search-profile";
import { invalidateUserAnswersCache } from "src/lib/screening-cache";
import { istDayStart, syncTeamCandidatePro, teamIsActive } from "src/lib/team-core";
import { cacheDel } from "src/lib/cache";
import { expirePlanIfDue } from "src/lib/plan-access";

/**
 * Team dashboard (/team): an agency owner manages many candidates. Each candidate is a normal user account,
 * so their resume, screening answers, search filters and applications work exactly like a self-serve user's.
 *
 *   requireTeamOwner      API guard: signed-in user who owns a team
 *   teamIsActive          active and not past planExpiresAt
 *   candidateStats        applications today / last 7 days / total per candidate (IST days)
 *   readResumeProfile     fields read from a CV to pre-fill the Add candidate form (nothing saved)
 *   addTeamCandidate      creates the candidate's account and links it to the team
 */

export const RESUME_MAX_MB = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

export type TeamRole = "owner" | "manager" | "recruiter";

/**
 * API guard for the team dashboard. The owner (Team.ownerId) or an active staff member (TeamMember). roles limits
 * who may call (e.g. only the owner for billing and settings). Everything a route reads or changes must stay inside
 * access.team.id; recruiters additionally only reach candidates assigned to them (candidateScope).
 */
export async function requireTeamAccess(opts?: { roles?: TeamRole[] }) {
  const result = await requireAuth();
  if ("error" in result) return { error: result.error } as const;
  const userId = result.auth.user.id;
  // Both lookups at once (one trip to the database instead of two for staff).
  const [owned, member] = await Promise.all([
    prisma.team.findUnique({ where: { ownerId: userId } }),
    prisma.teamMember.findUnique({ where: { userId }, include: { team: true } }),
  ]);
  let team = owned;
  let role: TeamRole = "owner";
  let memberId: string | null = null;
  if (!team) {
    if (!member || member.status !== "active") return { error: fail("No team dashboard on this account", 404, "NO_TEAM") } as const;
    team = member.team;
    role = member.role === "manager" ? "manager" : "recruiter";
    memberId = member.id;
  }
  if (opts?.roles && !opts.roles.includes(role)) {
    return { error: fail(role === "recruiter" ? "Only the agency owner or a manager can do this" : "Only the agency owner can do this", 403, "FORBIDDEN") } as const;
  }
  return { auth: result.auth, team, role, memberId } as const;
}

/** Owner-only routes (billing, settings, branding, staff). */
export async function requireTeamOwner() {
  return requireTeamAccess({ roles: ["owner"] });
}

/** Prisma filter for the candidates this caller may see: the whole team, or a recruiter's own. */
export function candidateScope(access: { team: { id: string }; role: TeamRole; memberId: string | null }) {
  return access.role === "recruiter" ? { teamId: access.team.id, assignedMemberId: access.memberId ?? "-" } : { teamId: access.team.id };
}

/** Total seats including the owner: Free 1, Team 50 = 3, Team 150 = 5, Team 300 = 10 (custom sizes scale). */
export function teamSeats(team: Pick<Team, "planExpiresAt" | "candidateLimit">) {
  if (!team.planExpiresAt) return 1;
  if (team.candidateLimit <= 50) return 3;
  if (team.candidateLimit <= 150) return 5;
  if (team.candidateLimit <= 300) return 10;
  return 10 + Math.ceil((team.candidateLimit - 300) / 50);
}

export { ownsTeam, teamIsActive, istDayStart, teamCoverage, syncTeamCandidatePro } from "src/lib/team-core";

export type CandidateStats = { today: number; week: number; total: number; lastAppliedAt: Date | null };

export async function candidateStats(userIds: string[], now = new Date()) {
  const stats = new Map<string, CandidateStats>(userIds.map((id) => [id, { today: 0, week: 0, total: 0, lastAppliedAt: null }]));
  if (!userIds.length) return stats;
  const todayStart = istDayStart(now);
  const weekStart = new Date(todayStart.getTime() - 6 * DAY_MS);
  const base = { userId: { in: userIds }, status: "submitted" as const };

  const [total, week, today] = await Promise.all([
    prisma.application.groupBy({ by: ["userId"], where: base, _count: { _all: true }, _max: { submittedAt: true } }),
    prisma.application.groupBy({ by: ["userId"], where: { ...base, submittedAt: { gte: weekStart } }, _count: { _all: true } }),
    prisma.application.groupBy({ by: ["userId"], where: { ...base, submittedAt: { gte: todayStart } }, _count: { _all: true } }),
  ]);
  for (const row of total) {
    const s = stats.get(row.userId)!;
    s.total = row._count._all;
    s.lastAppliedAt = row._max.submittedAt;
  }
  for (const row of week) stats.get(row.userId)!.week = row._count._all;
  for (const row of today) stats.get(row.userId)!.today = row._count._all;
  return stats;
}

/** Like candidateStats, for one candidate picked by any Application filter (e.g. through the team link). */
export async function candidateStatsWhere(where: Prisma.ApplicationWhereInput, now = new Date()): Promise<CandidateStats> {
  const todayStart = istDayStart(now);
  const weekStart = new Date(todayStart.getTime() - 6 * DAY_MS);
  const base = { ...where, status: "submitted" as const };
  const [total, week, today] = await Promise.all([
    prisma.application.aggregate({ where: base, _count: { _all: true }, _max: { submittedAt: true } }),
    prisma.application.count({ where: { ...base, submittedAt: { gte: weekStart } } }),
    prisma.application.count({ where: { ...base, submittedAt: { gte: todayStart } } }),
  ]);
  return { today, week, total: total._count._all, lastAppliedAt: total._max.submittedAt };
}

export class TeamInputError extends Error {
  constructor(message: string, public status: number, public code: string) {
    super(message);
  }
}

export async function readResumeFile(file: File) {
  if (file.size > RESUME_MAX_MB * 1024 * 1024) throw new TeamInputError(`Resume must be ${RESUME_MAX_MB} MB or smaller`, 400, "FILE_TOO_LARGE");
  let parsed;
  try {
    parsed = await parseResumeFile(file.name, Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    throw new TeamInputError(error instanceof Error ? error.message : "Could not read this file", 400, "UNREADABLE_FILE");
  }
  if (parsed.text.trim().length < 50) throw new TeamInputError("This file has no readable text. Upload a text-based PDF or DOCX.", 400, "EMPTY_RESUME");
  return parsed;
}

/**
 * Pre-fill for an Add candidates row, read by our own rules (src/lib/resume-rules.ts). Job titles: rules, and a
 * tiny cached AI call only when the rules find too few (src/lib/job-titles-smart.ts). Fields it can't find stay empty (the page then offers safe defaults, marked auto).
 */
export async function readResumeProfile(file: File) {
  const parsed = await readResumeFile(file);
  const facts = readCvFacts(parsed.text, file.name);
  const titles = await smartJobTitles({ cvTitle: facts.jobTitle, skills: facts.skills, years: facts.experienceYears, cvText: parsed.text });
  const name = String(parsed.extracted.name || "").trim();
  return {
    // CVs often have the name in capitals: "VIDYARAMAN TANGIRALA" -> "Vidyaraman Tangirala".
    name: name === name.toUpperCase() ? name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : name,
    email: String(parsed.extracted.email || "").trim().toLowerCase(),
    phone: String(parsed.extracted.phone || "").replace(/[^\d+]/g, "").replace(/^\+?91(?=\d{10}$)/, ""),
    city: facts.city,
    targetRoles: titles.titles.join(", ") || facts.jobTitle,
    experienceYears: facts.experienceYears,
    preferredCities: facts.city,
    noticePeriod: facts.noticePeriod,
    currentCtc: facts.currentCtc,
    expectedCtc: facts.expectedCtc,
    workMode: facts.workMode,
  };
}

// Screening answers are stored as audit log entries (src/lib/latest-answers.ts reads the newest per key).
async function saveAnswer(userId: string, questionKey: string, questionLabel: string, answer: string, answerType: string) {
  await writeAuditLog({
    actorUserId: userId,
    action: "user.screening_answer_saved",
    targetType: "screening_answer",
    targetId: questionKey,
    metadataJson: { questionKey, questionLabel, answer, answerType, source: "manual", lastUsed: new Date().toISOString() },
  }).catch(() => null);
}

export async function saveCandidateRoles(userId: string, roles: string) {
  await Promise.all([
    saveAnswer(userId, "preferred_job_titles", "Preferred Job Titles / Search Terms", roles, "multiselect"),
    saveAnswer(userId, "cp_pref_search_terms", "Preferred Job Titles / Search Terms", roles, "multiselect"),
  ]);
  invalidateUserAnswersCache(userId);
}

/**
 * Onboarding answers the agency can give when adding a candidate (Add candidates > Details, or CSV columns), saved
 * under the same keys the onboarding and the extension's screening answers use. Empty values are skipped.
 */
export type CandidateDetails = { noticePeriod?: string; currentCtc?: string; expectedCtc?: string; workMode?: string; preferredCities?: string };
export async function saveCandidateDetails(userId: string, d: CandidateDetails) {
  const v = (s?: string) => String(s || "").trim();
  // Different keys, so they are written at the same time (one round trip instead of up to six).
  const writes: Promise<unknown>[] = [];
  if (v(d.noticePeriod)) writes.push(saveAnswer(userId, "notice_period", "Notice Period", v(d.noticePeriod), "text"));
  if (v(d.currentCtc)) writes.push(saveAnswer(userId, "current_ctc", "Current CTC (per year)", v(d.currentCtc), "text"));
  if (v(d.expectedCtc)) {
    writes.push(saveAnswer(userId, "expected_salary", "Expected Salary / CTC", v(d.expectedCtc), "text"));
    const lakhs = Number(v(d.expectedCtc).replace(/[^\d.]/g, ""));
    if (Number.isFinite(lakhs) && lakhs > 0) writes.push(saveAnswer(userId, "cp_pref_salary_min", "Salary Range Min", String(lakhs < 200 ? Math.round(lakhs * 100000) : Math.round(lakhs)), "number"));
  }
  const mode = v(d.workMode).toLowerCase();
  const modeLabel = /remote|wfh|home/.test(mode) ? "Remote" : /hybrid/.test(mode) ? "Hybrid" : /onsite|on-site|office/.test(mode) ? "Onsite" : /any|flex/.test(mode) ? "Remote, Hybrid, Onsite" : "";
  if (modeLabel) writes.push(saveAnswer(userId, "cp_pref_work_mode", "Remote / Onsite / Hybrid", modeLabel, "choice"));
  if (v(d.preferredCities)) writes.push(saveAnswer(userId, "cp_pref_search_locations", "Preferred Locations", v(d.preferredCities).replace(/\s*;\s*/g, ", "), "multiselect"));
  await Promise.all(writes);
  invalidateUserAnswersCache(userId);
}

/** Which of these answer keys the user already has (any value). */
export async function answeredKeys(userId: string, keys: string[]) {
  const rows = await prisma.auditLog.findMany({
    where: { actorUserId: userId, action: "user.screening_answer_saved", targetId: { in: keys } },
    select: { targetId: true },
    distinct: ["targetId"],
  });
  return new Set(rows.map((r) => r.targetId || ""));
}

/**
 * Details from the agency's sheet (or our defaults) for an account that may already have its own answers: only the
 * ones it doesn't have yet are saved, so a person's own preferences are never overwritten.
 */
export async function fillMissingCandidateDetails(userId: string, d: CandidateDetails & { targetRoles?: string; experienceYears?: string }) {
  const has = await answeredKeys(userId, ["notice_period", "current_ctc", "expected_salary", "cp_pref_work_mode", "cp_pref_search_locations", "cp_pref_search_terms", "years_of_experience"]);
  const details = saveCandidateDetails(userId, {
    noticePeriod: has.has("notice_period") ? "" : d.noticePeriod,
    currentCtc: has.has("current_ctc") ? "" : d.currentCtc,
    expectedCtc: has.has("expected_salary") ? "" : d.expectedCtc,
    workMode: has.has("cp_pref_work_mode") ? "" : d.workMode,
    preferredCities: has.has("cp_pref_search_locations") ? "" : d.preferredCities,
  });
  await Promise.all([
    details,
    d.targetRoles?.trim() && !has.has("cp_pref_search_terms") ? saveCandidateRoles(userId, d.targetRoles.trim()) : null,
    d.experienceYears?.trim() && !has.has("years_of_experience") ? saveCandidateExperience(userId, d.experienceYears.trim()) : null,
  ]);
  return has;
}

/** Skills read from the CV, saved where the extension's job matching reads them. */
export async function saveCandidateSkills(userId: string, skills: string[]) {
  const list = skills.filter(Boolean).slice(0, 40).join(", ");
  if (!list) return;
  await Promise.all([
    saveAnswer(userId, "core_skills", "Technical Skills & Competencies", list, "multiselect"),
    saveAnswer(userId, "skills", "Technical Skills & Competencies", list, "multiselect"),
  ]);
  invalidateUserAnswersCache(userId);
}

export async function saveCandidateExperience(userId: string, years: string) {
  await saveAnswer(userId, "years_of_experience", "Years of Experience", years, "number");
  invalidateUserAnswersCache(userId);
}

export type LinkCandidate = {
  email: string;
  password: string;
  city: string;
  targetRoles: string;
  experienceYears: string;
  note: string;
  consent: boolean;
};

/**
 * Links an EXISTING AutoApply CV account to the team. The agency must give that account's current password
 * (proof the person agreed); it is only checked, never changed. Their name, phone, resume and settings stay as
 * they are; target roles / experience typed by the agency are saved as search terms only when given.
 */
export async function linkTeamCandidate(team: Team, actorUserId: string, input: LinkCandidate, assignTo: string | null = null) {
  if (!teamIsActive(team)) throw new TeamInputError("Your team plan is paused or has ended. Contact AutoApply CV to renew it.", 403, "TEAM_INACTIVE");
  const count = await prisma.teamCandidate.count({ where: { teamId: team.id } });
  if (count >= team.candidateLimit) {
    throw new TeamInputError(`Your plan allows ${team.candidateLimit} candidates. Contact AutoApply CV to add more.`, 403, "CANDIDATE_LIMIT");
  }
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, name: true, role: true, passwordHash: true, ownedTeam: { select: { id: true } }, teamCandidate: { select: { teamId: true } } },
  });
  // Same answer for "no account" and "wrong password", so the form can't be used to find out who has an account.
  const wrong = new TeamInputError("Email or password is wrong. Nothing was linked and the password was not changed.", 401, "LINK_FAILED");
  if (!user || user.role !== "user") throw wrong;
  if (!(await bcrypt.compare(input.password, user.passwordHash))) throw wrong;
  if (user.id === team.ownerId || user.ownedTeam) throw new TeamInputError("This account runs its own team, so it can't be a candidate.", 409, "IS_OWNER");
  if (user.teamCandidate?.teamId === team.id) throw new TeamInputError("This candidate is already in your team.", 409, "ALREADY_IN_TEAM");
  if (user.teamCandidate) throw new TeamInputError("This candidate is already managed by another agency.", 409, "OTHER_TEAM");

  const candidate = await prisma.teamCandidate.create({
    data: {
      teamId: team.id,
      userId: user.id,
      targetRoles: input.targetRoles,
      city: input.city,
      experienceYears: input.experienceYears,
      note: input.note,
      consentAt: input.consent ? new Date() : null,
      assignedMemberId: assignTo,
    },
  });
  await writeAuditLog({
    actorUserId,
    action: "team.candidate_linked",
    targetType: "user",
    targetId: user.id,
    metadataJson: { teamId: team.id, email: input.email, consent: input.consent },
  }).catch(() => null);
  if (input.targetRoles) await saveCandidateRoles(user.id, input.targetRoles);
  if (input.experienceYears) await saveCandidateExperience(user.id, input.experienceYears);
  await syncTeamCandidatePro(user.id, team).catch(() => null);
  return { candidate, user: { id: user.id, name: user.name } };
}

/** Linked accounts keep their own password: the team dashboard never resets it. */
export async function isLinkedAccount(userId: string) {
  const linked = await prisma.auditLog.findFirst({ where: { action: "team.candidate_linked", targetId: userId }, select: { id: true } });
  return Boolean(linked);
}

export type NewCandidate = CandidateDetails & {
  name: string;
  email: string;
  phone: string;
  city: string;
  targetRoles: string;
  experienceYears: string;
  note: string;
  consent: boolean;
};

/**
 * New account for the candidate, linked to the team. An email that already has an account is refused:
 * an agency must not take over someone's existing account (the admin can link one by hand).
 */
export async function addTeamCandidate(team: Team, actorUserId: string, input: NewCandidate, resume: File | null, assignTo: string | null = null) {
  if (!teamIsActive(team)) throw new TeamInputError("Your team plan is paused or has ended. Contact AutoApply CV to renew it.", 403, "TEAM_INACTIVE");
  const count = await prisma.teamCandidate.count({ where: { teamId: team.id } });
  if (count >= team.candidateLimit) {
    throw new TeamInputError(`Your plan allows ${team.candidateLimit} candidates. Contact AutoApply CV to add more.`, 403, "CANDIDATE_LIMIT");
  }
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing && existing.id === team.ownerId) {
    throw new TeamInputError("That is your own login email. Each candidate needs their own email address.", 409, "OWN_EMAIL");
  }
  if (existing) {
    throw new TeamInputError("This email already has an AutoApply CV account. Link it with the candidate's password, or use a different email.", 409, "EMAIL_EXISTS");
  }
  const parsed = resume ? await readResumeFile(resume) : null;

  const user = await createUserAccount({
    name: input.name,
    email: input.email,
    phone: input.phone,
    // Random password nobody knows; "Candidate login" on the team dashboard sets a temporary one.
    passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 10),
    currentCity: input.city || null,
    onboardingCompleted: false,
  });
  const candidate = await prisma.teamCandidate.create({
    data: {
      teamId: team.id,
      userId: user.id,
      targetRoles: input.targetRoles,
      city: input.city,
      experienceYears: input.experienceYears,
      note: input.note,
      consentAt: input.consent ? new Date() : null,
      assignedMemberId: assignTo,
    },
  });

  await writeAuditLog({
    actorUserId: user.id,
    action: "auth.signup",
    targetType: "user",
    targetId: user.id,
    metadataJson: { source: "team_dashboard", teamId: team.id, addedBy: actorUserId },
  }).catch(() => null);
  await writeAuditLog({
    actorUserId,
    action: "team.candidate_added",
    targetType: "user",
    targetId: user.id,
    metadataJson: { teamId: team.id, email: input.email, withResume: Boolean(resume), consent: input.consent },
  }).catch(() => null);

  if (input.targetRoles) await saveCandidateRoles(user.id, input.targetRoles);
  if (input.experienceYears) await saveCandidateExperience(user.id, input.experienceYears);
  await saveCandidateDetails(user.id, { ...input, preferredCities: input.preferredCities || input.city });
  // Starter until the team plan ends (the team pays), so the candidate works like a paying user.
  await syncTeamCandidatePro(user.id, team).catch(() => null);

  if (resume && parsed) {
    const fileInfo = { name: resume.name, size: resume.size };
    // Same as Team > Candidates "Upload CV": profile from the CV, and onboarding finished when it has enough.
    after(async () => {
      try {
        const { applyCandidateResume } = await import("src/lib/team-resume");
        await applyCandidateResume(candidate, fileInfo, parsed, { actorUserId, teamId: team.id, finishOnboarding: true });
      } catch (error) {
        console.error("team candidate resume processing failed:", error);
      }
    });
  }

  return { candidate, user };
}


/**
 * Removes a candidate from the team: only the TeamCandidate link is deleted. The person's account, CV, profile and
 * applications stay. Starter the team gave them (timed Starter ending with the team plan) ends now and their own earlier plan
 * comes back (plan-access expirePlanIfDue). Returns whether Team Pro was ended.
 */
/**
 * Removes many candidates at once (same rules as removeTeamCandidate) in a few queries instead of a few per person.
 * Returns how many were removed.
 */
export async function removeTeamCandidates(team: Pick<Team, "id" | "planExpiresAt">, ids: string[]) {
  const rows = await prisma.teamCandidate.findMany({ where: { id: { in: ids }, teamId: team.id }, select: { id: true, userId: true } });
  if (!rows.length) return 0;
  const userIds = rows.map((r) => r.userId);
  const now = new Date();
  await prisma.$transaction([
    prisma.teamCandidate.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } }),
    // Team Pro (timed Starter ending exactly with the team plan) ends now; plan-access puts their own plan back
    // the next time the account is read (expirePlanIfDue).
    ...(team.planExpiresAt
      ? [prisma.user.updateMany({ where: { id: { in: userIds }, plan: "pro", planExpiresAt: team.planExpiresAt }, data: { planExpiresAt: now } })]
      : []),
  ]);
  await Promise.all(userIds.map((id) => cacheDel(`user:managed-team:${id}`).catch(() => null)));
  return rows.length;
}

export async function removeTeamCandidate(team: Pick<Team, "planExpiresAt">, candidate: { id: string; userId: string }) {
  await prisma.teamCandidate.delete({ where: { id: candidate.id } });
  let proEnded = false;
  const teamEnd = team.planExpiresAt;
  const u = await prisma.user.findUnique({ where: { id: candidate.userId }, select: { id: true, plan: true, planExpiresAt: true, planAfterExpiry: true } });
  if (teamEnd && u?.plan === "pro" && u.planExpiresAt && u.planExpiresAt.getTime() === teamEnd.getTime()) {
    const now = new Date();
    await prisma.user.update({ where: { id: candidate.userId }, data: { planExpiresAt: now } });
    await expirePlanIfDue({ ...u, planExpiresAt: now }, now).catch(() => null);
    proEnded = true;
  }
  await cacheDel(`user:managed-team:${candidate.userId}`).catch(() => null);
  return proEnded;
}
