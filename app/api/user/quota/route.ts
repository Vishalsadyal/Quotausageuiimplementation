import { fail, handleApiError, ok } from "src/lib/api";
import { requireAuth } from "src/lib/guards";
import { getWalletSummary } from "src/lib/hires";
import { cacheGetOrSet } from "src/lib/cache";
import { clearAuthCookies } from "src/lib/auth";

export async function GET() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const summary = await cacheGetOrSet(`user:quota:${userId}`, 30, () => getWalletSummary(userId));
    const quotaTotal = Math.max(1, Number(summary.user.dailyHireCap || 3));
    const quotaUsedRaw = Math.max(0, Number(summary.user.dailyHireUsed || 0));
    const quotaUsed = Math.min(quotaTotal, quotaUsedRaw);
    const tester = Boolean(summary.user.isTester);
    return ok("Hires wallet fetched", {
      quotaUsed,
      quotaUsedRaw,
      quotaTotal,
      quotaResetTime: summary.user.dailyHireResetTime.toISOString(),
      plan: summary.user.plan,
      hireBalance: summary.user.hireBalance,
      freeRemaining: summary.freeRemaining,
      dailyRemaining: summary.dailyRemaining,
      spendable: tester ? Math.max(summary.spendable, 1000000) : summary.spendable,
      // Tester mode (User.isTester, set by an admin): the extension shows its streak and failure reports,
      // and applies are never charged (extension import route), so the run never stops for Hires.
      isTester: tester,
      // Tester pre-checks: answers are weaker without a resume on the dashboard.
      ...(tester ? { hasResume: Boolean(summary.user.resumeFileName || summary.user.resumeText) } : {}),
      ...(tester ? { unlimited: true } : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "User not found") {
      await clearAuthCookies().catch(() => null);
      return fail("User not found", 401, "USER_NOT_FOUND");
    }
    return handleApiError(error, "Failed to fetch user quota");
  }
}
