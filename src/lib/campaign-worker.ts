import type { Team } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { refreshCampaign } from "src/lib/campaigns";
import { createTeamLoginToken } from "src/lib/team-login-link";
import { generateNaukriProfile, getNaukriDraft, naukriOptimizedAt, naukriProfileFailedRecently } from "src/lib/naukri-profile";

/**
 * Naukri profile step before applying: needed when the candidate's profile was never marked optimized. Writes the AI
 * draft from their CV when there is none yet (once per candidate). No CV / AI failure: skip the step, just apply.
 */
async function naukriProfileStep(userId: string, actorUserId: string): Promise<{ needed: boolean; note: string }> {
  try {
    if ((await naukriOptimizedAt([userId])).has(userId)) return { needed: false, note: "" };
    const failed = await naukriProfileFailedRecently(userId);
    if (failed) return { needed: false, note: `Profile step skipped for now (tried in the last 12 hours: ${failed.slice(0, 120)}).` };
    if (await getNaukriDraft(userId)) return { needed: true, note: "" };
    await generateNaukriProfile(userId, actorUserId);
    return { needed: true, note: "AI profile written from the CV." };
  } catch (error) {
    return { needed: false, note: `Profile step skipped: ${error instanceof Error ? error.message : "could not write the profile"}` };
  }
}

// Campaign automatic mode (phase 2). A "worker" is one Chrome profile with the extension, logged in to the dashboard
// as the agency. It takes one task at a time: claim -> private window logged in as the candidate -> job site (the
// extension's auto login fills the saved login) -> applies until the server says the target is met -> next task.
//
// The lease lives on CampaignTask (workerId + lastHeartbeatAt): a task belongs to a worker while its heartbeat is
// fresh. A worker that disappears (Chrome closed) loses the task after LEASE_MS and another worker can take it.
// A task the worker had to give up (OTP asked, no jobs left, stuck) waits until "retry_after" in lastError.

export const LEASE_MS = 2 * 60_000;
/** Platforms the extension can run on its own so far. */
export const AUTO_PLATFORMS = new Set(["naukri"]);

type Access = { team: Team; role: "owner" | "manager" | "recruiter"; memberId: string | null; userId: string };

const RETRY_RE = /^retry_after=(\S+);\s*/;
export function retryAfter(lastError: string) {
  const m = RETRY_RE.exec(lastError || "");
  const t = m ? Date.parse(m[1]) : NaN;
  return Number.isFinite(t) ? t : 0;
}
/** The human part of lastError (without the retry_after= marker). */
export function errorText(lastError: string) {
  return String(lastError || "").replace(RETRY_RE, "");
}

const leaseFresh = (t: { workerId: string | null; lastHeartbeatAt: Date | null }, now: number) =>
  Boolean(t.workerId && t.lastHeartbeatAt && now - t.lastHeartbeatAt.getTime() < LEASE_MS);

function naukriSearchUrl(roles: string) {
  const first = String(roles || "")
    .split(/[,;|/]/)
    .map((s) => s.trim())
    .find(Boolean);
  if (!first) return "https://www.naukri.com/mnjuser/recommendedjobs";
  const slug = first
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `https://www.naukri.com/${slug}-jobs?k=${encodeURIComponent(first)}`;
}

/** The next task this worker may run, leased to it; null when there is nothing to do right now. */
export async function claimTask(access: Access, workerId: string, origin: string) {
  const now = Date.now();
  const campaigns = await prisma.campaign.findMany({
    where: { teamId: access.team.id, status: "running", runMode: "auto" },
    orderBy: { startedAt: "asc" },
    include: { tasks: true },
  });
  // Names the team this login belongs to, so a worker logged in as the wrong account is easy to spot.
  if (!campaigns.length) return { task: null, reason: `No automatic campaign is running for ${access.team.name}.` };

  // Candidates busy anywhere in this team right now (one private window per candidate at a time).
  const busyUsers = new Set(campaigns.flatMap((c) => c.tasks.filter((t) => leaseFresh(t, now)).map((t) => t.userId)));
  const scope = access.role === "recruiter" ? await prisma.teamCandidate.findMany({ where: { teamId: access.team.id, assignedMemberId: access.memberId ?? "-" }, select: { id: true } }) : null;
  const allowed = scope ? new Set(scope.map((s) => s.id)) : null;
  let waiting = "";

  for (const campaign of campaigns) {
    const running = campaign.tasks.filter((t) => leaseFresh(t, now)).length;
    if (running >= campaign.maxConcurrent) {
      waiting ||= `"${campaign.name}" already has ${running} running (its limit).`;
      continue;
    }
    const open = campaign.tasks
      .filter((t) => t.status === "running" && AUTO_PLATFORMS.has(t.platform) && !leaseFresh(t, now) && !busyUsers.has(t.userId))
      .filter((t) => !allowed || allowed.has(t.candidateId))
      .filter((t) => {
        const after = retryAfter(t.lastError);
        if (after > now) waiting ||= `Some candidates are waiting to retry (${errorText(t.lastError)}).`;
        return after <= now;
      })
      // Least done first, so every candidate moves forward.
      .sort((a, b) => a.submitted / a.target - b.submitted / b.target);

    for (const t of open) {
      // Atomic: only one worker wins the lease.
      const won = await prisma.campaignTask.updateMany({
        where: {
          id: t.id,
          status: "running",
          OR: [{ workerId: null }, { lastHeartbeatAt: null }, { lastHeartbeatAt: { lt: new Date(now - LEASE_MS) } }],
        },
        data: { workerId, lastHeartbeatAt: new Date(now), lastError: "" },
      });
      if (won.count !== 1) continue;
      const cand = await prisma.teamCandidate.findUnique({ where: { id: t.candidateId }, select: { targetRoles: true, user: { select: { name: true } } } });
      const profile = t.platform === "naukri" ? await naukriProfileStep(t.userId, access.userId) : { needed: false, note: "" };
      const { token } = createTeamLoginToken({ candidateUserId: t.userId, teamId: access.team.id, ownerId: access.team.ownerId });
      await writeAuditLog({
        actorUserId: access.userId,
        action: "team.campaign_worker_claimed",
        targetType: "campaign",
        targetId: campaign.id,
        metadataJson: { teamId: access.team.id, taskId: t.id, workerId, platform: t.platform },
      }).catch(() => null);
      return {
        task: {
          taskId: t.id,
          campaignId: campaign.id,
          campaignName: campaign.name,
          candidateId: t.candidateId,
          name: cand?.user.name || "Candidate",
          platform: t.platform,
          target: t.target,
          submitted: t.submitted,
          loginUrl: `${origin}/api/team/login-link?t=${encodeURIComponent(token)}`,
          // The candidate's job search. Logged out there, the extension clicks Naukri's "Login" (a drawer on the same
          // page, checked with the login probe) and its auto login fills the saved login; the page stays on the search.
          siteUrl: naukriSearchUrl(cand?.targetRoles || ""),
          searchUrl: naukriSearchUrl(cand?.targetRoles || ""),
          // After the Naukri login: open the profile and optimize it first (extension), then apply.
          profileNeeded: profile.needed,
          profileNote: profile.note,
        },
        reason: "",
      };
    }
  }
  const unsupported = campaigns.some((c) => c.tasks.some((t) => t.status === "running" && !AUTO_PLATFORMS.has(t.platform)));
  return {
    task: null,
    reason: waiting || (unsupported ? "Only Naukri tasks run automatically for now; start LinkedIn / Indeed ones with Login." : "Every task is done or taken by another worker."),
  };
}

async function ownTask(access: Access, taskId: string, workerId: string) {
  const task = await prisma.campaignTask.findFirst({ where: { id: taskId, campaign: { teamId: access.team.id } }, include: { campaign: { include: { tasks: true } } } });
  if (!task || task.workerId !== workerId) return null;
  return task;
}

/** Keeps the lease and returns the confirmed count; stop = the worker should end this task now. */
export async function heartbeat(access: Access, taskId: string, workerId: string) {
  const task = await ownTask(access, taskId, workerId);
  if (!task) return { stop: true, reason: "This task was taken back (another worker or it was stopped)." };
  await prisma.campaignTask.update({ where: { id: task.id }, data: { lastHeartbeatAt: new Date() } });
  const fresh = await refreshCampaign(task.campaign, { force: true });
  const t = fresh.tasks.find((x) => x.id === task.id)!;
  const stop = t.status !== "running" || fresh.status !== "running";
  if (stop) await prisma.campaignTask.update({ where: { id: task.id }, data: { workerId: null } });
  return {
    stop,
    reason: t.status === "completed" ? "Target reached." : fresh.status !== "running" ? `Campaign ${fresh.status}.` : t.status !== "running" ? `Task ${t.status}.` : "",
    submitted: t.submitted,
    skipped: t.skipped,
    failed: t.failed,
    target: t.target,
  };
}

const COOLDOWN: Record<string, number> = { otp: 30 * 60_000, ran_out: 3 * 60 * 60_000, no_hires: 6 * 60 * 60_000, stuck: 10 * 60_000, window_closed: 2 * 60_000, error: 10 * 60_000 };

/** The worker gives the task back (target done, OTP asked, nothing left to apply to, stuck...). */
export async function releaseTask(access: Access, taskId: string, workerId: string, reason: string, message: string) {
  const task = await ownTask(access, taskId, workerId);
  if (!task) return { ok: true };
  const wait = COOLDOWN[reason] ?? 0;
  const text = String(message || reason).slice(0, 180);
  await prisma.campaignTask.update({
    where: { id: task.id },
    data: { workerId: null, lastHeartbeatAt: new Date(), lastError: wait ? `retry_after=${new Date(Date.now() + wait).toISOString()}; ${text}` : "" },
  });
  await writeAuditLog({
    actorUserId: access.userId,
    action: "team.campaign_worker_released",
    targetType: "campaign",
    targetId: task.campaignId,
    metadataJson: { teamId: access.team.id, taskId, workerId, reason, message: text },
  }).catch(() => null);
  await refreshCampaign(task.campaign, { force: true }).catch(() => null);
  return { ok: true };
}
