import { useEffect, useState } from "react";

// The user's own monthly price for a plan (GET /api/billing/upgrade-quote, src/lib/upsell.ts): one-time offer,
// then credit for the unused days of their current plan. One request per page load, shared by every caller.

export type UpgradePrice = {
  listRupees: number;
  finalRupees: number;
  credit: { fromPlan: string; daysLeft: number; rupees: number } | null;
  offer: { label: string; endsAt: string | null } | null;
};
type Plan = "pro" | "connect" | "coach";

let cached: Promise<Partial<Record<Plan, UpgradePrice>>> | null = null;
function loadQuotes() {
  cached ||= fetch("/api/billing/upgrade-quote", { credentials: "include" })
    .then((r) => r.json())
    .then((body) => (body?.success ? body.data.quotes || {} : {}))
    .catch(() => {
      cached = null;
      return {};
    });
  return cached;
}

/** null until loaded, or when it could not be loaded (callers then show the list price). */
export function useUpgradePrice(plan: Plan) {
  const [price, setPrice] = useState<UpgradePrice | null>(null);
  useEffect(() => {
    let alive = true;
    void loadQuotes().then((q) => {
      if (alive) setPrice(q[plan] || null);
    });
    return () => {
      alive = false;
    };
  }, [plan]);
  return price;
}
