import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { getPaymentMode, rzpEnv } from "src/lib/payment-mode";
import { getRazorpayClient } from "src/lib/billing";
import { TEAM_PLANS, teamPlanPaise, type TeamPlanKey } from "src/lib/team-plans";

/**
 * Auto-renew (monthly Razorpay subscription) for Team 50 and Team 150. Bigger amounts need the payer's approval on
 * every automatic debit (RBI e-mandate rules), so Team 300 and yearly plans stay one-time payments.
 *
 * Each monthly charge runs activateTeamPurchase (same as a one-time payment: +30 days from the current end).
 * Which subscription belongs to which agency is kept in AuditLog (no new table):
 *   team.autorenew_started { subscriptionId, teamPlan }   targetId = owner's user id
 *   team.autorenew_ended   { subscriptionId, reason }     targetId = owner's user id
 */
export const AUTO_RENEW_PLANS = ["team50", "team150"] as const satisfies readonly TeamPlanKey[];
export function canAutoRenew(plan: TeamPlanKey) {
  return (AUTO_RENEW_PLANS as readonly string[]).includes(plan);
}

type RzpPlan = { id: string; period: string; interval: number; item?: { name?: string; amount?: number; currency?: string } };
const planIdCache = new Map<string, { id: string; at: number }>();

/** The monthly Razorpay plan at the team plan's price (found, or made the first time). Env RZP_PLAN_TEAM50_<MODE> optional. */
export async function teamRazorpayPlanId(plan: TeamPlanKey) {
  const mode = await getPaymentMode();
  const amountPaise = teamPlanPaise(plan, "monthly");
  const key = `${mode}:${plan}:${amountPaise}`;
  const cached = planIdCache.get(key);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.id;
  const remember = (id: string) => (planIdCache.set(key, { id, at: Date.now() }), id);
  const right = (p: RzpPlan | null | undefined) =>
    Boolean(p?.id && p.period === "monthly" && Number(p.interval) === 1 && Number(p.item?.amount) === amountPaise && (p.item?.currency || "INR") === "INR");

  const razorpay = await getRazorpayClient();
  const configured = rzpEnv(`RZP_PLAN_${plan.toUpperCase()}`, mode);
  if (configured) {
    const p = (await razorpay.plans.fetch(configured).catch(() => null)) as RzpPlan | null;
    if (right(p)) return remember(configured);
  }
  const baseName = `AutoApply CV ${TEAM_PLANS[plan].label} Monthly`;
  const name = `${baseName} ₹${(amountPaise / 100).toLocaleString("en-IN")}`;
  const all = ((await razorpay.plans.all({ count: 100 })).items || []) as RzpPlan[];
  const found = all.filter(right).find((p) => p.item?.name === name || p.item?.name?.startsWith(baseName));
  if (found) return remember(found.id);
  const created = await razorpay.plans.create({
    period: "monthly",
    interval: 1,
    item: { name, amount: amountPaise, currency: "INR", description: `${TEAM_PLANS[plan].label} agency plan, monthly auto-renew` },
    notes: { source: "careerpilot_auto_plan", teamPlan: plan },
  });
  return remember(created.id);
}

export async function recordAutoRenewStarted(ownerId: string, subscriptionId: string, plan: TeamPlanKey) {
  await writeAuditLog({ actorUserId: ownerId, action: "team.autorenew_started", targetType: "user", targetId: ownerId, metadataJson: { subscriptionId, teamPlan: plan } }).catch(() => null);
}

export async function recordAutoRenewEnded(ownerId: string, subscriptionId: string, reason: string) {
  await writeAuditLog({ actorUserId: ownerId, action: "team.autorenew_ended", targetType: "user", targetId: ownerId, metadataJson: { subscriptionId, reason } }).catch(() => null);
}

/** Owners (user ids) whose latest auto-renew subscription is running. */
export async function autoRenewingOwners(ownerIds: string[]) {
  if (!ownerIds.length) return new Map<string, { subscriptionId: string; teamPlan: string }>();
  const rows = await prisma.auditLog.findMany({
    where: { action: { in: ["team.autorenew_started", "team.autorenew_ended"] }, targetId: { in: ownerIds } },
    select: { action: true, targetId: true, metadataJson: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  const latest = new Map<string, { subscriptionId: string; teamPlan: string }>();
  const ended = new Set<string>();
  for (const r of rows) {
    const m = (r.metadataJson || {}) as { subscriptionId?: string; teamPlan?: string };
    if (!r.targetId || !m.subscriptionId) continue;
    if (r.action === "team.autorenew_started") latest.set(r.targetId, { subscriptionId: m.subscriptionId, teamPlan: m.teamPlan || "" });
    else ended.add(m.subscriptionId);
  }
  for (const [owner, s] of latest) if (ended.has(s.subscriptionId)) latest.delete(owner);
  return latest;
}
