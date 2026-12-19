import type { User } from "@prisma/client";
import { mustPayToFinishOnboarding } from "src/lib/onboarding";
import { managingTeam } from "src/lib/team-core";

/**
 * Server side of the onboarding paywall. The "Choose plan" screen is only in the browser, but the extension works as
 * soon as it is connected, so accounts that never paid still got the free daily applies (23 users, Dec 2026).
 *
 * true = the account has to buy a plan to finish setup and hasn't: no free daily applies and no signup outreach bonus.
 * Hires in the balance keep working. Not for accounts that already finished setup (they keep the Free plan), testers,
 * admins, or candidates managed by an agency team.
 */
export async function setupPaymentDue(user: Pick<User, "id" | "plan" | "role" | "createdAt" | "onboardingCompleted" | "isTester">) {
  if (user.onboardingCompleted || user.isTester || user.role === "admin") return false;
  if (!mustPayToFinishOnboarding({ plan: user.plan, createdAt: user.createdAt.toISOString() })) return false;
  return !(await managingTeam(user.id));
}
