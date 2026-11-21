import type { Campaign, CampaignTask, Prisma, Team } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { teamIsActive } from "src/lib/team-core";
import { fillMissingCandidateDetails, TeamInputError } from "src/lib/team";

/**
 * Campaign Manager (Team > Campaigns), phase 1.
 *
 * A campaign = tasks of (candidate x platform), each with a target of CONFIRMED submissions. Progress is counted from
 * the Application rows the extension already reports (status "submitted" / "skipped" / "failed", provider = platform)
 * for that candidate since the task started, so numbers come from real results, never from a manual tick.
 *
 * States: draft -> ready -> running <-> paused -> completed | completed_with_errors | cancelled  (stopping/pausing are
 * transient and used by the browser workers in phase 2). A task completes by itself when its target is confirmed.
 * Launch re-checks every requirement on the server (a ticked box in the browser never overrides missing data).
 */

export const CAMPAIGN_PLATFORMS = ["linkedin", "naukri", "indeed"] as const;
export type CampaignPlatform = (typeof CAMPAIGN_PLATFORMS)[number];
export const PLATFORM_LABEL: Record<CampaignPlatform, string> = { linkedin: "LinkedIn", naukri: "Naukri", indeed: "Indeed" };
const TERMINAL_TASK = new Set(["completed", "stopped", "failed"]);
export const MAX_TARGET = 500;

export type CheckKey = "cv" | "consent" | "profile" | "login" | "preferences" | "settings" | "free";
export const CHECK_LABEL: Record<CheckKey, string> = {
  cv: "CV uploaded",
  consent: "Candidate consent",
  profile: "Profile completed (onboarding)",
  login: "Platform login saved",
  preferences: "Job preferences set (job titles + location)",
  settings: "Application settings (active, experience answer)",
  free: "Not already running on this platform",
};

type Check = { key: CheckKey; ok: boolean; hint: string };
export type Preflight = { candidateId: string; name: string; platform: CampaignPlatform; checks: Check[]; ready: boolean };

async function latestAnswers(userIds: string[], keys: string[]) {
  const rows = userIds.length
    ? await prisma.auditLog.findMany({
        where: { actorUserId: { in: userIds }, action: "user.screening_answer_saved", targetId: { in: keys } },
        orderBy: { createdAt: "desc" },
        select: { actorUserId: true, targetId: true, metadataJson: true },
      })
    : [];
  const map = new Map<string, Map<string, string>>(); // user -> key -> answer (newest first)
  for (const r of rows) {
    if (!r.actorUserId || !r.targetId) continue;
    const m = map.get(r.actorUserId) || new Map<string, string>();
    if (!m.has(r.targetId)) m.set(r.targetId, String((r.metadataJson as { answer?: string } | null)?.answer || "").trim());
    map.set(r.actorUserId, m);
  }
  return map;
}

/** The mandatory checklist for each (candidate, platform), from the real records. */
export async function campaignPreflight(team: Team, items: Array<{ candidateId: string; platforms: CampaignPlatform[] }>, excludeCampaignId?: string) {
  const ids = Array.from(new Set(items.map((i) => i.candidateId)));
  const candidates = await prisma.teamCandidate.findMany({
    where: { id: { in: ids }, teamId: team.id },
    select: {
      id: true,
      status: true,
      consentAt: true,
      userId: true,
      targetRoles: true,
      experienceYears: true,
      city: true,
      user: { select: { name: true, phone: true, resumeFileName: true, onboardingCompleted: true, currentCity: true } },
    },
  });
  const userIds = candidates.map((c) => c.userId);
  const [secrets, answers, busy] = await Promise.all([
    prisma.userSecret.findMany({ where: { userId: { in: userIds }, provider: { startsWith: "job_login:" } }, select: { userId: true, provider: true } }),
    latestAnswers(userIds, ["cp_pref_search_terms", "preferred_job_titles", "cp_pref_search_locations", "years_of_experience", "cp_pref_years_of_experience"]),
    prisma.campaignTask.findMany({
      where: { userId: { in: userIds }, status: { in: ["running", "paused", "pending"] }, campaign: { status: { in: ["running", "paused", "pausing", "ready"] }, ...(excludeCampaignId ? { id: { not: excludeCampaignId } } : {}) } },
      select: { userId: true, platform: true, campaign: { select: { name: true } } },
    }),
  ]);
  const hasLogin = new Set(secrets.map((s) => `${s.userId}|${s.provider.slice("job_login:".length)}`));
  // Older candidates can have job titles / experience / city on their team record but not as the answers the
  // extension searches with: copy them over once (only what is missing), so the check and the search agree.
  for (const c of candidates) {
    const a = answers.get(c.userId) || new Map<string, string>();
    const roles = a.get("cp_pref_search_terms") || a.get("preferred_job_titles") || "";
    const years = a.get("years_of_experience") || a.get("cp_pref_years_of_experience") || "";
    const location = a.get("cp_pref_search_locations") || "";
    const fill = {
      targetRoles: roles ? "" : c.targetRoles,
      experienceYears: years ? "" : c.experienceYears,
      preferredCities: location ? "" : c.city || c.user.currentCity || "",
    };
    if (!fill.targetRoles && !fill.experienceYears && !fill.preferredCities) continue;
    await fillMissingCandidateDetails(c.userId, fill).catch(() => null);
    if (fill.targetRoles) a.set("cp_pref_search_terms", fill.targetRoles);
    if (fill.experienceYears) a.set("years_of_experience", fill.experienceYears);
    if (fill.preferredCities) a.set("cp_pref_search_locations", fill.preferredCities);
    answers.set(c.userId, a);
  }
  const busyMap = new Map(busy.map((b) => [`${b.userId}|${b.platform}`, b.campaign.name]));
  const teamOk = teamIsActive(team);
  const out: Preflight[] = [];
  for (const item of items) {
    const c = candidates.find((x) => x.id === item.candidateId);
    if (!c) continue;
    const a = answers.get(c.userId) || new Map<string, string>();
    const roles = a.get("cp_pref_search_terms") || a.get("preferred_job_titles") || "";
    const location = a.get("cp_pref_search_locations") || c.user.currentCity || "";
    const years = a.get("years_of_experience") || a.get("cp_pref_years_of_experience") || "";
    for (const platform of item.platforms) {
      const other = busyMap.get(`${c.userId}|${platform}`);
      const checks: Check[] = [
        { key: "cv", ok: Boolean(c.user.resumeFileName), hint: "Upload the CV (Candidates > Upload CV)." },
        { key: "consent", ok: Boolean(c.consentAt), hint: "Record consent on the candidate's page." },
        { key: "profile", ok: Boolean(c.user.onboardingCompleted && c.user.name?.trim() && c.user.phone?.trim()), hint: "Finish onboarding (uploading the CV usually does it)." },
        { key: "login", ok: hasLogin.has(`${c.userId}|${platform}`), hint: `Save their ${PLATFORM_LABEL[platform]} login on the candidate's page.` },
        { key: "preferences", ok: Boolean(roles && location), hint: !roles ? "Add job titles (Details or CV)." : "Add a preferred city." },
        { key: "settings", ok: teamOk && c.status === "active" && Boolean(years), hint: !teamOk ? "Your team plan is not active." : c.status !== "active" ? "The candidate is paused." : "Add years of experience." },
        { key: "free", ok: !other, hint: other ? `Already in campaign "${other}" on ${PLATFORM_LABEL[platform]}.` : "" },
      ];
      out.push({ candidateId: c.id, name: c.user.name, platform, checks, ready: checks.every((x) => x.ok) });
    }
  }
  return out;
}

export type NewTask = { candidateId: string; platform: CampaignPlatform; target: number };

export async function createCampaign(team: Team, actorId: string, input: { name: string; tasks: NewTask[]; maxConcurrent: number; runMode: "manual" | "auto" }) {
  if (!input.tasks.length) throw new TeamInputError("Pick at least one candidate and platform", 400, "NO_TASKS");
  const candidates = await prisma.teamCandidate.findMany({ where: { id: { in: input.tasks.map((t) => t.candidateId) }, teamId: team.id }, select: { id: true, userId: true } });
  const userOf = new Map(candidates.map((c) => [c.id, c.userId]));
  const tasks = input.tasks.filter((t) => userOf.has(t.candidateId));
  if (!tasks.length) throw new TeamInputError("Those candidates are not in your team", 400, "BAD_CANDIDATES");
  const campaign = await prisma.campaign.create({
    data: {
      teamId: team.id,
      name: input.name.trim().slice(0, 80) || `Campaign ${new Date().toLocaleDateString("en-IN")}`,
      status: "draft",
      runMode: input.runMode,
      maxConcurrent: Math.max(1, Math.min(20, input.maxConcurrent)),
      createdById: actorId,
      tasks: {
        create: tasks.map((t) => ({ candidateId: t.candidateId, userId: userOf.get(t.candidateId)!, platform: t.platform, target: Math.max(1, Math.min(MAX_TARGET, Math.round(t.target))) })),
      },
    },
    include: { tasks: true },
  });
  const pf = await campaignPreflight(team, groupItems(campaign.tasks), campaign.id);
  const status = pf.every((p) => p.ready) ? "ready" : "draft";
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status } });
  await writeAuditLog({ actorUserId: actorId, action: "team.campaign_created", targetType: "campaign", targetId: campaign.id, metadataJson: { teamId: team.id, tasks: tasks.length } }).catch(() => null);
  return { id: campaign.id, status };
}

function groupItems(tasks: Pick<CampaignTask, "candidateId" | "platform">[]) {
  const m = new Map<string, CampaignPlatform[]>();
  for (const t of tasks) m.set(t.candidateId, [...(m.get(t.candidateId) || []), t.platform as CampaignPlatform]);
  return [...m.entries()].map(([candidateId, platforms]) => ({ candidateId, platforms }));
}

const lastRefreshAt = new Map<string, number>();
const REFRESH_DEBOUNCE_MS = 10_000; // 10s cooldown per campaign to prevent repeated aggregations on fast polls

/** Recounts confirmed results for the campaign's tasks from Application rows; completes tasks / the campaign. */
export async function refreshCampaign(campaign: Campaign & { tasks: CampaignTask[] }, options?: { force?: boolean }) {
  const now = new Date();
  const last = lastRefreshAt.get(campaign.id) || 0;

  // If refreshed recently and not forced, reuse existing confirmed task counts from DB
  if (!options?.force && Date.now() - last < REFRESH_DEBOUNCE_MS) {
    return campaign;
  }
  lastRefreshAt.set(campaign.id, Date.now());
  if (lastRefreshAt.size > 1000) {
    const oldest = lastRefreshAt.keys().next().value;
    if (oldest) lastRefreshAt.delete(oldest);
  }

  // Only aggregate active, non-terminal tasks. Tasks that already completed, stopped, or failed
  // have their submitted/skipped/failed counts finalized when completedAt was set.
  const active = campaign.tasks.filter((t) => t.startedAt && !TERMINAL_TASK.has(t.status));
  if (active.length) {
    const results = await Promise.all(
      active.map((t) =>
        prisma.application.groupBy({
          by: ["status"],
          where: {
            userId: t.userId,
            metadataJson: { path: ["provider"], equals: t.platform },
            submittedAt: { gte: t.startedAt!, ...(t.completedAt ? { lte: t.completedAt } : {}) },
          },
          _count: { _all: true },
        }),
      ),
    );
    for (const [i, t] of active.entries()) {
      const n = (s: string) => results[i].find((r) => r.status === s)?._count._all ?? 0;
      const submitted = n("submitted");
      const data: Prisma.CampaignTaskUpdateInput = {};
      if (submitted !== t.submitted || n("skipped") !== t.skipped || n("failed") !== t.failed) Object.assign(data, { submitted, skipped: n("skipped"), failed: n("failed") });
      // Target confirmed: this task is done (the others keep going). It ends at the confirmed submission that reached
      // the target, so later applications (and the report) never count past it.
      if (!TERMINAL_TASK.has(t.status) && submitted >= t.target) {
        const hit = await prisma.application.findMany({
          where: { userId: t.userId, status: "submitted", metadataJson: { path: ["provider"], equals: t.platform }, submittedAt: { gte: t.startedAt! } },
          orderBy: { submittedAt: "asc" },
          skip: t.target - 1,
          take: 1,
          select: { submittedAt: true },
        });
        Object.assign(data, { status: "completed", completedAt: hit[0]?.submittedAt ?? now, submitted: Math.min(submitted, t.target) });
      }
      if (Object.keys(data).length) Object.assign(t, await prisma.campaignTask.update({ where: { id: t.id }, data }));
    }
  }
  if (["running", "paused"].includes(campaign.status) && campaign.tasks.length && campaign.tasks.every((t) => TERMINAL_TASK.has(t.status))) {
    const status = campaign.tasks.every((t) => t.status === "completed") ? "completed" : "completed_with_errors";
    Object.assign(campaign, await prisma.campaign.update({ where: { id: campaign.id }, data: { status, completedAt: now } }));
  }
  return campaign;
}

export type CampaignAction = "launch" | "pause" | "resume" | "stop" | "cancel" | "restart" | "start_task" | "stop_task" | "restart_task";

/** State changes. Launch / resume re-check the requirements on the server first. */
export async function campaignAction(team: Team, actorId: string, campaignId: string, action: CampaignAction, taskId?: string) {
  const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, teamId: team.id }, include: { tasks: true } });
  if (!campaign) throw new TeamInputError("Campaign not found", 404, "NOT_FOUND");
  const now = new Date();
  const s = campaign.status;
  const open = campaign.tasks.filter((t) => !TERMINAL_TASK.has(t.status));

  if (action === "launch" || action === "resume") {
    if (action === "launch" && !["draft", "ready"].includes(s)) throw new TeamInputError("This campaign has already started", 409, "BAD_STATE");
    if (action === "resume" && s !== "paused") throw new TeamInputError("Only a paused campaign can resume", 409, "BAD_STATE");
    const pf = await campaignPreflight(team, groupItems(open), campaign.id);
    const blocked = pf.filter((p) => !p.ready);
    if (blocked.length) {
      throw new TeamInputError(
        `Not ready: ${blocked.slice(0, 3).map((b) => `${b.name} on ${PLATFORM_LABEL[b.platform]} (${b.checks.filter((c) => !c.ok).map((c) => CHECK_LABEL[c.key].toLowerCase()).join(", ")})`).join("; ")}${blocked.length > 3 ? ` and ${blocked.length - 3} more` : ""}`,
        409,
        "PREFLIGHT_FAILED",
      );
    }
    await prisma.$transaction([
      prisma.campaign.update({ where: { id: campaign.id }, data: { status: "running", ...(action === "launch" ? { startedAt: now } : {}), pausedAt: null } }),
      // Tasks keep their original start, so confirmed submissions are never counted twice or lost on resume.
      ...open.map((t) => prisma.campaignTask.update({ where: { id: t.id }, data: { status: "running", ...(t.startedAt ? {} : { startedAt: now }) } })),
    ]);
  } else if (action === "restart") {
    // A stopped campaign (Stop pressed, or ended with some targets not met) runs again for the unfinished tasks.
    // Their original start is kept, so confirmed applications are never counted twice.
    if (!["cancelled", "completed_with_errors"].includes(s) || !campaign.startedAt) throw new TeamInputError("Only a stopped campaign that had started can restart", 409, "BAD_STATE");
    const again = campaign.tasks.filter((t) => ["stopped", "failed"].includes(t.status) && t.submitted < t.target);
    if (!again.length) throw new TeamInputError("Every target in this campaign is already met", 409, "NOTHING_LEFT");
    const pf = await campaignPreflight(team, groupItems(again), campaign.id);
    const blocked = pf.filter((p) => !p.ready);
    if (blocked.length) {
      throw new TeamInputError(
        `Not ready: ${blocked.slice(0, 3).map((b) => `${b.name} on ${PLATFORM_LABEL[b.platform]} (${b.checks.filter((c) => !c.ok).map((c) => CHECK_LABEL[c.key].toLowerCase()).join(", ")})`).join("; ")}`,
        409,
        "PREFLIGHT_FAILED",
      );
    }
    await prisma.$transaction([
      prisma.campaign.update({ where: { id: campaign.id }, data: { status: "running", completedAt: null, pausedAt: null } }),
      ...again.map((t) => prisma.campaignTask.update({ where: { id: t.id }, data: { status: "running", completedAt: null, workerId: null, lastError: "", startedAt: t.startedAt ?? now } })),
    ]);
  } else if (action === "pause") {
    if (s !== "running") throw new TeamInputError("Only a running campaign can pause", 409, "BAD_STATE");
    await prisma.$transaction([
      prisma.campaign.update({ where: { id: campaign.id }, data: { status: "paused", pausedAt: now } }),
      prisma.campaignTask.updateMany({ where: { campaignId: campaign.id, status: "running" }, data: { status: "paused" } }),
    ]);
  } else if (action === "stop" || action === "cancel") {
    if (["completed", "completed_with_errors", "cancelled"].includes(s)) throw new TeamInputError("This campaign has already ended", 409, "BAD_STATE");
    const neverStarted = s === "draft" || s === "ready";
    await prisma.$transaction([
      prisma.campaignTask.updateMany({ where: { campaignId: campaign.id, status: { in: ["pending", "running", "paused"] } }, data: { status: "stopped", completedAt: now } }),
      prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: action === "cancel" || neverStarted ? "cancelled" : campaign.tasks.some((t) => t.status === "completed") ? "completed_with_errors" : "cancelled", completedAt: now },
      }),
    ]);
  } else {
    const task = campaign.tasks.find((t) => t.id === taskId);
    if (!task) throw new TeamInputError("Task not found", 404, "NOT_FOUND");
    if (action === "stop_task") {
      if (TERMINAL_TASK.has(task.status)) throw new TeamInputError("This task has already ended", 409, "BAD_STATE");
      await prisma.campaignTask.update({ where: { id: task.id }, data: { status: "stopped", completedAt: now } });
    } else {
      if (s !== "running") throw new TeamInputError("Start or resume the campaign first", 409, "BAD_STATE");
      if (action === "restart_task" && task.status !== "stopped" && task.status !== "failed") throw new TeamInputError("Only a stopped task can restart", 409, "BAD_STATE");
      const pf = await campaignPreflight(team, [{ candidateId: task.candidateId, platforms: [task.platform as CampaignPlatform] }], campaign.id);
      if (!pf[0]?.ready) throw new TeamInputError("This candidate isn't ready for this platform any more", 409, "PREFLIGHT_FAILED");
      // Restart keeps the original start (confirmed ones still count; target unchanged).
      await prisma.campaignTask.update({ where: { id: task.id }, data: { status: "running", completedAt: null, startedAt: task.startedAt ?? now } });
      if (["completed", "completed_with_errors"].includes(s)) await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "running", completedAt: null } });
    }
  }
  await writeAuditLog({ actorUserId: actorId, action: `team.campaign_${action}`, targetType: "campaign", targetId: campaign.id, metadataJson: { teamId: team.id, taskId: taskId || null } }).catch(() => null);
  const fresh = await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id }, include: { tasks: true } });
  return refreshCampaign(fresh, { force: true });
}

/** Latest application results of the campaign (live activity feed), newest first. */
export async function campaignActivity(campaign: Campaign & { tasks: CampaignTask[] }, take = 40) {
  const started = campaign.tasks.filter((t) => t.startedAt);
  if (!started.length) return [];
  const rows = await prisma.application.findMany({
    where: {
      OR: started.map((t) => ({
        userId: t.userId,
        metadataJson: { path: ["provider"], equals: t.platform },
        submittedAt: { gte: t.startedAt!, ...(t.completedAt ? { lte: t.completedAt } : {}) },
      })),
    },
    orderBy: { submittedAt: "desc" },
    take,
    select: { id: true, userId: true, status: true, title: true, company: true, submittedAt: true, metadataJson: true },
  });
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    status: r.status,
    title: r.title,
    company: r.company,
    at: r.submittedAt,
    platform: String((r.metadataJson as { provider?: string } | null)?.provider || ""),
    reason: String((r.metadataJson as { reason?: string } | null)?.reason || ""),
  }));
}
