import { fail, handleApiError, ok } from "src/lib/api";
import { requireAuth } from "src/lib/guards";
import { getWalletSummary } from "src/lib/hires";
import { isUnlimitedPlan } from "src/lib/plans";
import { cacheGetOrSet } from "src/lib/cache";
import { clearAuthCookies } from "src/lib/auth";
import { managingTeam, teamCoverage } from "src/lib/team-core";

export async function GET() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    // All three at once (each may go to the cache and the database).
    const [summary, team, managed] = await Promise.all([
      cacheGetOrSet(`user:quota:${userId}`, 30, () => getWalletSummary(userId)),
      // Candidate managed by an agency team: the team plan pays for applies up to the daily limit.
      cacheGetOrSet(`user:team-coverage:${userId}`, 30, () => teamCoverage(userId)),
      // White label: the extension shows the agency's name, colour and logo instead of ours (null = our brand).
      cacheGetOrSet(`user:managed-team:${userId}`, 60, () => managingTeam(userId)),
    ]);
    const quotaTotal = Math.max(1, Number(summary.user.dailyHireCap || 3));
    const quotaUsedRaw = Math.max(0, Number(summary.user.dailyHireUsed || 0));
    // Setup not paid yet: the free applies show as used up, so the extension stops and offers the upgrade.
    const quotaUsed = summary.paymentDue ? quotaTotal : Math.min(quotaTotal, quotaUsedRaw);
    const tester = Boolean(summary.user.isTester);
    const unlimited = tester || isUnlimitedPlan(summary.user.plan);
    const brand = managed?.whiteLabel ? { name: managed.name, color: managed.color, logoUrl: managed.logoUrl } : null;
    return ok("Hires wallet fetched", {
      quotaUsed,
      quotaUsedRaw,
      quotaTotal,
      // new Date(): on a Redis cache hit the summary comes back from JSON, so this is a string, not a Date
      // (calling .toISOString() on it threw, and the route answered 500 for 30 s after every fresh read).
      quotaResetTime: new Date(summary.user.dailyHireResetTime).toISOString(),
      plan: summary.user.plan,
      hireBalance: summary.user.hireBalance,
      freeRemaining: summary.freeRemaining,
      dailyRemaining: summary.dailyRemaining,
      spendable: tester ? Math.max(summary.spendable, 1000000) : team.covered ? Math.max(summary.spendable, team.remainingToday) : summary.spendable,
      ...(team.covered ? { teamCovered: true, teamName: team.teamName, teamDailyCap: team.dailyCap, teamRemainingToday: team.remainingToday } : {}),
      // Tester mode (User.isTester, set by an admin): the extension shows its streak and failure reports,
      // and applies are never charged (extension import route), so the run never stops for Hires.
      isTester: tester,
      brand,
      // Tester pre-checks: answers are weaker without a resume on the dashboard.
      ...(tester ? { hasResume: Boolean(summary.user.resumeFileName || summary.user.resumeText) } : {}),
      ...(unlimited ? { unlimited: true } : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "User not found") {
      await clearAuthCookies().catch(() => null);
      return fail("User not found", 401, "USER_NOT_FOUND");
    }
    return handleApiError(error, "Failed to fetch user quota");
  }
}
