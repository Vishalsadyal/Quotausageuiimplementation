// Plans in one place. The codes in the database, Razorpay and the extension are older than the names shown:
//   pro     = "Starter"  ₹99 for 7 days (until 2026-12-18 sold as "Pro", ₹99 for 30 days)
//   connect = "Pro"      ₹499 a month: Starter plus HR Contacts, Interview Call AI and the Upwork Proposal Copilot
//                        (until 2026-12-18 "Pro Connect")
//   coach   = "Max"      ₹999 a month: Pro plus 1-on-1 help (until 2026-12-18 "Coach")
export type UserPlanName = "free" | "pro" | "coach" | "connect";
export type PaidPlan = Exclude<UserPlanName, "free">;

export const PAID_PLANS = ["pro", "coach", "connect"] as const;

export const PLAN_LABEL: Record<UserPlanName, string> = {
  free: "Free",
  pro: "Starter",
  coach: "Max",
  connect: "Pro",
};

/** Days one purchase lasts (yearly: YEAR_DAYS). A payment keeps the days written on its order when it was opened. */
export const PLAN_DAYS: Record<PaidPlan, number> = { pro: 7, connect: 30, coach: 30 };
/** "7 days" / "30 days": the length shown next to a price. */
export const planDaysLabel = (plan: PaidPlan) => `${PLAN_DAYS[plan]} days`;

/** Starter is a one-time week: no autopay and no yearly price. */
export function hasYearly(plan: PaidPlan) {
  return plan !== "pro";
}
export const hasAutopay = hasYearly;

/** Price in paise for PLAN_DAYS days. Overridable per env so prices can change without a deploy. */
export function planAmountPaise(plan: PaidPlan) {
  if (plan === "pro") return Number(process.env.PLAN_PRO_PAISE || 9900);
  if (plan === "coach") return Number(process.env.PLAN_COACH_PAISE || 99900);
  return Number(process.env.PLAN_CONNECT_PAISE || 49900);
}

/** Yearly = one payment for 365 days at 10 months' price (2 months free). Plans and team plans alike. */
export const YEARLY_MONTHS_CHARGED = 10;
export const YEAR_DAYS = 365;
export type BillingCycle = "monthly" | "yearly";
export function planYearlyPaise(plan: PaidPlan) {
  return planAmountPaise(plan) * YEARLY_MONTHS_CHARGED;
}

/** Env var holding the Razorpay subscription plan id. */
export const PLAN_RAZORPAY_ENV: Record<PaidPlan, string> = {
  pro: "RZP_PLAN_PRO",
  coach: "RZP_PLAN_COACH",
  connect: "RZP_PLAN_CONNECT",
};

export const PLAN_RAZORPAY_NAME: Record<PaidPlan, string> = {
  pro: "AutoApply CV Starter Monthly", // not sold any more: only for subscribers from before
  coach: "AutoApply CV Max Monthly",
  connect: "AutoApply CV Pro Monthly",
};

/** Unlimited applies and outreach (no Hires spent). Coach added 2026-11-26: the extension already treated it as unlimited. */
export function isUnlimitedPlan(plan: string | null | undefined) {
  return plan === "pro" || plan === "connect" || plan === "coach";
}

/** Access to HR Contacts: Pro, and Max above it. */
export function hasHrContacts(plan: string | null | undefined) {
  return plan === "connect" || plan === "coach";
}

/** Access to Interview Call AI (/dashboard/interview): Pro, and Max above it. */
export function hasInterviewAi(plan: string | null | undefined) {
  return plan === "connect" || plan === "coach";
}

/** Access to the Upwork Proposal Copilot (extension src/upwork): Pro, and Max above it. */
export function hasUpworkCopilot(plan: string | null | undefined) {
  return plan === "connect" || plan === "coach";
}

export function isPaidPlan(plan: string | null | undefined): plan is PaidPlan {
  return (PAID_PLANS as readonly string[]).includes(String(plan));
}
