// Plans in one place. "connect" (Pro Connect, ₹499/month) is Pro plus HR Contacts (20 matched
// recruiter contacts a day, emailed daily, with free outreach to them), Interview Call AI and the
// Upwork Proposal Copilot.
export type UserPlanName = "free" | "pro" | "coach" | "connect";
export type PaidPlan = Exclude<UserPlanName, "free">;

export const PAID_PLANS = ["pro", "coach", "connect"] as const;

export const PLAN_LABEL: Record<UserPlanName, string> = {
  free: "Free",
  pro: "Pro",
  coach: "Coach",
  connect: "Pro Connect",
};

/** Monthly price in paise. Overridable per env so prices can change without a deploy. */
export function planAmountPaise(plan: PaidPlan) {
  if (plan === "pro") return Number(process.env.PLAN_PRO_PAISE || 9900);
  if (plan === "coach") return Number(process.env.PLAN_COACH_PAISE || 184900);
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
  pro: "AutoApply CV Pro Monthly",
  coach: "AutoApply CV Coach Monthly",
  connect: "AutoApply CV Pro Connect Monthly",
};

/** Unlimited applies and outreach (no Hires spent). Coach added 2026-11-26: the extension already treated it as unlimited. */
export function isUnlimitedPlan(plan: string | null | undefined) {
  return plan === "pro" || plan === "connect" || plan === "coach";
}

/** Access to HR Contacts: Pro Connect, and Coach above it (Coach includes everything in Pro Connect). */
export function hasHrContacts(plan: string | null | undefined) {
  return plan === "connect" || plan === "coach";
}

/** Access to Interview Call AI (/dashboard/interview): Pro Connect, and Coach above it. */
export function hasInterviewAi(plan: string | null | undefined) {
  return plan === "connect" || plan === "coach";
}

/** Access to the Upwork Proposal Copilot (extension src/upwork): Pro Connect, and Coach above it. */
export function hasUpworkCopilot(plan: string | null | undefined) {
  return plan === "connect" || plan === "coach";
}

export function isPaidPlan(plan: string | null | undefined): plan is PaidPlan {
  return (PAID_PLANS as readonly string[]).includes(String(plan));
}
