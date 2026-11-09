import crypto from "crypto";
import Razorpay from "razorpay";
import { getPaymentMode, getRazorpayCredentials, rzpEnv } from "./payment-mode";
import { PLAN_RAZORPAY_ENV, PLAN_RAZORPAY_NAME, planAmountPaise, planYearlyPaise, type BillingCycle, type PaidPlan } from "./plans";

export async function getRazorpayClient() {
  const { keyId, keySecret } = await getRazorpayCredentials();
  if (!keyId || !keySecret) {
    throw new Error("Razorpay is not configured");
  }
  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

export async function getPlanRazorpayId(plan: PaidPlan) {
  const planId = rzpEnv(PLAN_RAZORPAY_ENV[plan], await getPaymentMode());
  if (!planId) throw new Error(`Razorpay plan id missing for ${plan}`);
  return planId;
}

// Razorpay plan ids already checked in this server instance: "mode:plan:amount" -> plan id (10 minutes).
const planIdCache = new Map<string, { id: string; at: number }>();
const PLAN_CACHE_MS = 10 * 60 * 1000;

type RzpPlan = { id: string; period: string; interval: number; item?: { name?: string; amount?: number; currency?: string } };
const chargesRight = (p: RzpPlan | null | undefined, amountPaise: number, period: "monthly" | "yearly" = "monthly") =>
  Boolean(p?.id && p.period === period && Number(p.interval) === 1 && Number(p.item?.amount) === amountPaise && (p.item?.currency || "INR") === "INR");

/**
 * The Razorpay subscription plan to charge for `plan`, always at the price in src/lib/plans.ts (planAmountPaise).
 *   1. The plan id in the env (RZP_PLAN_<PLAN>_<MODE>) when it charges exactly that price, monthly.
 *   2. Otherwise (price changed, or no id set) an existing Razorpay plan with that exact price, else a new one.
 * So changing a price in the code is enough: no wrong amount is ever charged and no plan has to be made by hand.
 * Razorpay plans can't be edited, so a new price always means a new plan; old subscribers keep their old plan.
 */
export async function getOrCreatePlanRazorpayId(plan: PaidPlan, cycle: BillingCycle = "monthly") {
  const mode = await getPaymentMode();
  const yearly = cycle === "yearly";
  const period = yearly ? "yearly" : "monthly";
  // Yearly: 10 months' price, charged once a year (2 months free).
  const amountPaise = yearly ? planYearlyPaise(plan) : planAmountPaise(plan);
  const key = `${mode}:${plan}:${period}:${amountPaise}`;
  const cached = planIdCache.get(key);
  if (cached && Date.now() - cached.at < PLAN_CACHE_MS) return cached.id;
  const remember = (id: string) => {
    planIdCache.set(key, { id, at: Date.now() });
    return id;
  };

  const razorpay = await getRazorpayClient();
  // Optional fixed ids: RZP_PLAN_PRO_<MODE> (monthly), RZP_PLAN_PRO_YEARLY_<MODE> (yearly).
  const envName = yearly ? `${PLAN_RAZORPAY_ENV[plan]}_YEARLY` : PLAN_RAZORPAY_ENV[plan];
  const configured = rzpEnv(envName, mode);
  if (configured) {
    const p = (await razorpay.plans.fetch(configured).catch(() => null)) as RzpPlan | null;
    if (chargesRight(p, amountPaise, period)) return remember(configured);
    console.warn(`[billing] ${envName}_${mode.toUpperCase()} does not charge ₹${amountPaise / 100} ${period}; using a plan with the right price`);
  }

  // Same price made earlier (by us or by hand): reuse it. Newest first; plan names carry the price.
  const baseName = yearly ? PLAN_RAZORPAY_NAME[plan].replace(/Monthly$/, "Yearly") : PLAN_RAZORPAY_NAME[plan];
  const name = `${baseName} ₹${(amountPaise / 100).toLocaleString("en-IN")}`;
  const existing = await razorpay.plans.all({ count: 100 });
  const items = ((existing.items || []) as RzpPlan[]).filter((p) => chargesRight(p, amountPaise, period));
  const found = items.find((p) => p.item?.name === name) || items.find((p) => p.item?.name?.startsWith(baseName));
  if (found) return remember(found.id);

  const created = await razorpay.plans.create({
    period,
    interval: 1,
    item: { name, amount: amountPaise, currency: "INR", description: `${plan.toUpperCase()} ${period} subscription` },
    notes: { source: "careerpilot_auto_plan", plan, cycle: period },
  });
  return remember(created.id);
}

export function verifyRazorpayWebhook(bodyRaw: string, signature: string) {
  // Razorpay signs with the webhook secret of the dashboard (test or live) that sent the event, so both are accepted.
  const secrets = (["live", "test"] as const).map((m) => rzpEnv("RZP_WEBHOOK_SECRET", m)).filter(Boolean);
  if (secrets.length === 0) throw new Error("Razorpay webhook secret is not configured");
  return secrets.some((secret) => {
    const expected = crypto.createHmac("sha256", secret).update(bodyRaw).digest("hex");
    return expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  });
}

export async function verifyRazorpaySubscriptionPaymentSignature(input: {
  paymentId: string;
  subscriptionId: string;
  signature: string;
}) {
  const { keySecret: secret } = await getRazorpayCredentials();
  if (!secret) throw new Error("Razorpay key secret is not configured");
  const payload = `${input.paymentId}|${input.subscriptionId}`;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return expected === input.signature;
}

export async function verifyRazorpayOrderPaymentSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
}) {
  const { keySecret: secret } = await getRazorpayCredentials();
  if (!secret) throw new Error("Razorpay key secret is not configured");
  const payload = `${input.orderId}|${input.paymentId}`;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return expected === input.signature;
}
