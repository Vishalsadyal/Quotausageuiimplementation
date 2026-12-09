import { underPerDay } from "src/lib/per-day";
import { isUnlimitedPlan } from "src/lib/plans";
import { LoadingPanel } from "../../components/LoadingPanel";
import { useEffect, useMemo, useRef, useState } from "react";
import { trackActionFailed, trackCheckoutAbandoned } from "src/lib/posthog-client";
import { trackCheckout } from "src/lib/checkout-tracking";
import {
  Coins,
  Tag,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Zap,
  Crown,
  Check,
  Sparkles,
  Flame,
  ShieldCheck,
  Loader2,
  Users,
  Contact,
  ArrowRight,
  Layers,
  Star,
  CreditCard,
} from "lucide-react";
import { Building2, UserRound } from "lucide-react";
import { AgencyPlanCards } from "../../components/AgencyPlans";
import { useAuth } from "../../context/AuthContext";
import { useExtensionPipelineStats } from "../../hooks/useExtensionPipelineStats";
import { toast } from "sonner";

import { PageTitle } from "../../components/PageTitle";
const PLAN_COUPON_PLANS = ["pro", "connect", "coach"] as const;
type PlanCouponPrices = Partial<Record<(typeof PLAN_COUPON_PLANS)[number], { code: string; baseRupees: number; finalRupees: number }>>;

const PLAN_UPGRADE_DESCRIPTION = {
  pro: "Pro Plan Upgrade - ₹99",
  connect: "Pro Connect Upgrade - ₹499",
  coach: "Coach Plan Upgrade - ₹1,849",
} as const;

// Personal monthly price from /api/billing/upgrade-quote (src/lib/upsell.ts): offer or coupon, then credit for unused days.
type UpgradeQuote = {
  plan: "pro" | "connect" | "coach";
  listRupees: number;
  credit: { fromPlan: string; daysLeft: number; rupees: number } | null;
  offer: { key: string; rupees: number; label: string; endsAt: string | null } | null;
  couponUsed: boolean;
  finalRupees: number;
};
type TrialStatus = { eligible: boolean; applies: number; needed: number; days: number; used: boolean };

type WalletSummary = {
  plan: "free" | "pro" | "coach" | "connect";
  hireBalance: number;
  hireSpent: number;
  hirePurchased: number;
  freeRemaining: number;
  dailyUsed: number;
  dailyCap: number;
  dailyRemaining: number;
  spendable: number;
  outreachBonus?: number;
  dailyResetTime: string;
};

type WalletTxn = {
  id: string;
  type: "credit_purchase" | "credit_bonus" | "debit_apply" | "refund_apply" | "admin_adjustment";
  status: "posted" | "voided";
  amount: number;
  balanceAfter: number;
  referenceType?: string | null;
  referenceId?: string | null;
  createdAt: string;
};

type PlanPurchase = {
  id: string;
  paymentId: string;
  createdAt: string;
  plan: string;
  amountRupees: number | null;
  discountCode: string | null;
  expiresAt: string | null;
  source: "one_time" | "subscription";
};

const PLAN_PURCHASE_NAME: Record<string, string> = { pro: "Pro", connect: "Pro Connect", coach: "Coach" };

type TopupOrder = {
  provider: "razorpay";
  orderId: string;
  amount: number;
  currency: string;
  baseRupees: number;
  finalRupees: number;
  discountRupees: number;
  discountCode?: string | null;
  rupees: number;
  hires: number;
  keyId: string;
  minTopupRupees: number;
  conversion: string;
};

type DiscountPreview = {
  code: string;
  description?: string | null;
  baseRupees: number;
  discountRupees: number;
  finalRupees: number;
  hires: number;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

async function ensureRazorpayScript() {
  if (window.Razorpay) return true;
  const existing = document.querySelector<HTMLScriptElement>('script[data-rzp="1"]');
  if (existing) return true;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.rzp = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Razorpay checkout script"));
    document.body.appendChild(script);
  });
  return Boolean(window.Razorpay);
}

const HISTORY_PAGE = 10;

export default function Billing() {
  const { user, refreshUser } = useAuth();
  const extensionStats = useExtensionPipelineStats();
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  // Plan switches (like the pricing page). Yearly = one payment for 365 days at 10 months' price (2 months free).
  const [audience, setAudience] = useState<"individual" | "agency">(() => (new URLSearchParams(window.location.search).get("for") === "agency" ? "agency" : "individual"));
  const [cycle, setCycle] = useState<"monthly" | "yearly">(() => (new URLSearchParams(window.location.search).get("cycle") === "yearly" ? "yearly" : "monthly"));
  const [txns, setTxns] = useState<WalletTxn[]>([]);
  const [purchases, setPurchases] = useState<PlanPurchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingTopup, setProcessingTopup] = useState(false);
  const [upgradingPlan, setUpgradingPlan] = useState<string | null>(null);
  const [subInfo, setSubInfo] = useState<{ active: boolean; plan: string | null; cancelAtPeriodEnd: boolean; accessUntil: string | null } | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [applyingDiscount, setApplyingDiscount] = useState(false);
  const [usdAmount, setUsdAmount] = useState(1.0);
  const [discountCode, setDiscountCode] = useState("");
  const [discountPreview, setDiscountPreview] = useState<DiscountPreview | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // Plan coupon (e.g. GOINDIA): checked on the server per plan; the order route re-checks it.
  const [planCoupon, setPlanCoupon] = useState("");
  const [planCouponPrices, setPlanCouponPrices] = useState<PlanCouponPrices>({});
  const [planCouponBusy, setPlanCouponBusy] = useState(false);
  const [planCouponError, setPlanCouponError] = useState("");
  const [quotes, setQuotes] = useState<Partial<Record<"pro" | "connect" | "coach", UpgradeQuote>>>({});
  const [trial, setTrial] = useState<TrialStatus | null>(null);
  const [startingTrial, setStartingTrial] = useState(false);
  const [quotesReady, setQuotesReady] = useState(false);

  const loadQuotes = async (coupon = "") => {
    try {
      const res = await fetch(`/api/billing/upgrade-quote${coupon ? `?coupon=${encodeURIComponent(coupon)}` : ""}`, { credentials: "include" });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        setQuotes(body.data.quotes || {});
        setTrial(body.data.trial || null);
      }
    } catch {
      // the list prices still show
    } finally {
      setQuotesReady(true);
    }
  };
  useEffect(() => {
    void loadQuotes();
  }, []);

  /** The user's own price is lower than the list price (credit, offer or coupon). */
  const personalQuote = (plan: "pro" | "connect" | "coach") => {
    const q = quotes[plan];
    return cycle === "monthly" && q && q.finalRupees < q.listRupees ? q : null;
  };

  const startTrial = async () => {
    setStartingTrial(true);
    try {
      const res = await fetch("/api/billing/connect-trial", { method: "POST", credentials: "include" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) throw new Error(body?.message || "Could not start the trial");
      toast.success(`Pro Connect is on for ${body.data.days} days. Your Pro days are kept for afterwards.`);
      await refreshUser();
      await loadQuotes(planCoupon);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start the trial");
    } finally {
      setStartingTrial(false);
    }
  };

  const personalPriceBox = (plan: "pro" | "connect" | "coach") => {
    const q = personalQuote(plan);
    if (!q || currentPlan === plan) return null;
    const PLAN_NAME: Record<string, string> = { pro: "Pro", connect: "Pro Connect", coach: "Coach" };
    return (
      <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
        <div className="flex items-baseline gap-1.5">
          <span className="font-bold">Your price:</span>
          <span className="text-base font-black">₹{q.finalRupees.toLocaleString("en-IN")}</span>
          <span className="line-through text-amber-700/60">₹{q.listRupees.toLocaleString("en-IN")}</span>
        </div>
        {q.offer ? <div>🎁 {q.offer.label}{q.offer.endsAt ? ` (ends ${new Date(q.offer.endsAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })})` : ""}</div> : null}
        {q.couponUsed && planCouponPrices[plan] ? <div>🏷️ Coupon {planCouponPrices[plan]!.code}</div> : null}
        {q.credit ? (
          <div>
            ✅ ₹{q.credit.rupees} off for your {q.credit.daysLeft} unused {PLAN_NAME[q.credit.fromPlan] || q.credit.fromPlan} days: you only pay the difference
          </div>
        ) : null}
      </div>
    );
  };

  const applyPlanCoupon = async (codeInput = planCoupon) => {
    const code = codeInput.trim().toUpperCase();
    if (!code) return;
    setPlanCouponBusy(true);
    setPlanCouponError("");
    const results = await Promise.all(
      PLAN_COUPON_PLANS.map(async (plan) => {
        try {
          const res = await fetch("/api/billing/discount/preview", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ plan, discountCode: code }),
          });
          const body = await res.json().catch(() => null);
          return res.ok && body?.success ? { plan, data: body.data } : { plan, error: String(body?.message || "Invalid coupon") };
        } catch {
          return { plan, error: "Could not check the coupon" };
        }
      })
    );
    const prices: PlanCouponPrices = {};
    for (const r of results) if ("data" in r && r.data) prices[r.plan] = { code, baseRupees: r.data.baseRupees, finalRupees: r.data.finalRupees };
    setPlanCouponPrices(prices);
    if (!Object.keys(prices).length) {
      const reason = results.find((r) => r.plan === "connect" && "error" in r) as { error?: string } | undefined;
      setPlanCouponError(reason?.error || "This coupon can't be used on any plan");
    } else {
      toast.success(`Coupon ${code} applied`);
      void loadQuotes(code);
    }
    setPlanCouponBusy(false);
  };

  // ?coupon=GOINDIA, or a code remembered from the site banner, fills in and applies the coupon.
  useEffect(() => {
    let fromUrl = new URLSearchParams(window.location.search).get("coupon");
    try {
      fromUrl = fromUrl || sessionStorage.getItem("cp_pending_coupon");
      sessionStorage.removeItem("cp_pending_coupon");
    } catch {
      // storage blocked
    }
    if (fromUrl) {
      setPlanCoupon(fromUrl.toUpperCase());
      void applyPlanCoupon(fromUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const couponLine = (plan: "pro" | "coach" | "connect") => {
    const price = planCouponPrices[plan];
    if (!price) return null;
    return (
      <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-purple-50 px-2 py-0.5 text-[11px] font-bold text-purple-700">
        With {price.code}: ₹{price.finalRupees.toLocaleString("en-IN")}
        <span className="font-normal line-through text-purple-400">₹{price.baseRupees.toLocaleString("en-IN")}</span>
      </div>
    );
  };

  const INR_PER_USD = 92.5;
  const minTopupRupees = 49;
  const minTopupUsd = 0.54;
  const minTopupUsdCents = Math.round(minTopupUsd * 100);

  const loadWallet = async () => {
    try {
      setLoading(true);
      const [walletRes, txRes] = await Promise.all([
        fetch("/api/wallet", { credentials: "include" }),
        fetch("/api/wallet/transactions?limit=50", { credentials: "include" }),
      ]);
      const walletData = await walletRes.json();
      const txData = await txRes.json();
      if (!walletRes.ok || !walletData?.success) {
        throw new Error(walletData?.message || "Failed to fetch wallet");
      }
      setWallet(walletData.data as WalletSummary);
      setTxns((txData?.data?.transactions || []) as WalletTxn[]);
      setPurchases((txData?.data?.purchases || []) as PlanPurchase[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch wallet");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWallet();
  }, []);

  const currentPlan = user?.plan || wallet?.plan || "free";

  const formattedReset = useMemo(() => {
    if (!wallet?.dailyResetTime) return "-";
    return new Date(wallet.dailyResetTime).toLocaleString();
  }, [wallet?.dailyResetTime]);

  const mergedDailyUsage = useMemo(() => {
    const cap = Math.max(1, wallet?.dailyCap ?? 3);
    const baseUsed = wallet?.dailyUsed ?? 0;
    const extensionUsedToday = extensionStats.loaded ? extensionStats.appliedToday : 0;
    const used = Math.min(cap, Math.max(baseUsed, extensionUsedToday));
    const remaining = Math.max(0, cap - used);
    const spendableBase = wallet?.spendable ?? 0;
    const spendable = Math.max(0, Math.min(spendableBase, remaining));
    return { used, cap, remaining, spendable };
  }, [wallet?.dailyCap, wallet?.dailyUsed, wallet?.spendable, extensionStats.loaded, extensionStats.appliedToday]);

  const usdAmountCents = Math.round((Number.isFinite(usdAmount) ? usdAmount : 0) * 100);
  const belowMinUsd = !Number.isFinite(usdAmount) || usdAmountCents < minTopupUsdCents;
  const effectiveUsdAmount = belowMinUsd ? minTopupUsd : usdAmount;
  const computedRupees = Math.max(minTopupRupees, Math.round(effectiveUsdAmount * INR_PER_USD));
  const computedHires = Math.max(0, computedRupees);

  useEffect(() => {
    setDiscountPreview((prev) => {
      if (!prev) return prev;
      if (prev.baseRupees === computedRupees) return prev;
      return null;
    });
  }, [computedRupees]);

  const handlePlanPayOnce = async (targetPlan: "pro" | "coach" | "connect", payCycle: "monthly" | "yearly" = "monthly") => {
    let stage = "script_load";
    const tracker = trackCheckout("billing", targetPlan, "one_time");
    try {
      setUpgradingPlan(targetPlan);
      setError("");
      setMessage("");

      const ready = await ensureRazorpayScript();
      if (!ready) {
        throw new Error("Unable to load Razorpay payment gateway");
      }

      stage = "order_create";
      const orderRes = await fetch("/api/billing/order", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": `billing_plan_${targetPlan}_${user?.id}_${Date.now()}`,
        },
        body: JSON.stringify(
          payCycle === "yearly"
            ? { plan: targetPlan, cycle: "yearly" }
            : { plan: targetPlan, ...(planCouponPrices[targetPlan] ? { discountCode: planCouponPrices[targetPlan]!.code } : {}) },
        ),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData?.success) {
        throw new Error(orderData?.message || "Failed to initiate plan upgrade");
      }

      const order = orderData.data;
      let paymentSubmitted = false;

      const rzp = new (window.Razorpay as any)({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "AutoApply CV",
        description:
          payCycle === "yearly"
            ? `${PLAN_UPGRADE_DESCRIPTION[targetPlan].split(" - ")[0]} - 1 year (2 months free)`
            : order.discountCode
              ? `${PLAN_UPGRADE_DESCRIPTION[targetPlan].split(" - ")[0]} - ₹${order.finalRupees} with ${order.discountCode}`
              : order.credit || order.offer
                ? `${PLAN_UPGRADE_DESCRIPTION[targetPlan].split(" - ")[0]} - ₹${order.finalRupees} for 30 days`
                : PLAN_UPGRADE_DESCRIPTION[targetPlan],
        order_id: order.orderId,
        prefill: {
          name: user?.name || "",
          email: user?.email || "",
          contact: user?.phone || "",
        },
        theme: { color: "#7C3AED" },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          paymentSubmitted = true;
          try {
            setUpgradingPlan(targetPlan);
            const verifyRes = await fetch("/api/billing/order/verify", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                plan: targetPlan,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData?.success) {
              throw new Error(verifyData?.message || "Payment verification failed");
            }

            tracker.paid();
            toast.success(`🎉 Upgrade successful! You are now on the ${targetPlan.toUpperCase()} plan.`);
            setMessage(`Your account has been upgraded to ${targetPlan.toUpperCase()}.`);
            await loadWallet();
            await refreshUser();
            void loadQuotes();
          } catch (err) {
            trackActionFailed("plan_purchase", "payment_verification", err, { plan: targetPlan });
            tracker.failed("payment_verification", err);
            toast.error(err instanceof Error ? err.message : "Payment verification failed");
            setError(err instanceof Error ? err.message : "Payment verification failed");
          } finally {
            setUpgradingPlan(null);
          }
        },
        modal: {
          ondismiss: () => {
            if (!paymentSubmitted) {
              trackCheckoutAbandoned("plan_purchase", { plan: targetPlan });
              tracker.dismissed();
            }
            setUpgradingPlan(null);
          },
        },
      });

      stage = "checkout_open";
      rzp.open();
      tracker.opened(Number(order.amount));
    } catch (err) {
      trackActionFailed("plan_purchase", stage, err, { plan: targetPlan });
      tracker.failed(stage, err);
      toast.error(err instanceof Error ? err.message : "Failed to initiate checkout");
      setError(err instanceof Error ? err.message : "Failed to initiate checkout");
      setUpgradingPlan(null);
    }
  };

  // Monthly subscription: Razorpay charges the card or UPI mandate every month until the user cancels.
  const handlePlanSubscribe = async (targetPlan: "pro" | "coach" | "connect", subCycle: "monthly" | "yearly" = "monthly") => {
    let stage = "script_load";
    const tracker = trackCheckout("billing", targetPlan, "subscription");
    try {
      setUpgradingPlan(targetPlan);
      setError("");
      setMessage("");
      const ready = await ensureRazorpayScript();
      if (!ready) throw new Error("Unable to load Razorpay payment gateway");

      stage = "subscription_create";
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: targetPlan, cycle: subCycle }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || "Failed to start subscription");
      const checkout = data.data;
      if (checkout.mock) throw new Error("Subscriptions are not configured on this server");
      let paymentSubmitted = false;

      const rzp = new (window.Razorpay as any)({
        key: checkout.keyId,
        subscription_id: checkout.subscriptionId,
        name: "AutoApply CV",
        description: `${PLAN_UPGRADE_DESCRIPTION[targetPlan].split(" - ")[0]} - ${subCycle === "yearly" ? "yearly (2 months free)" : "monthly"}, cancel anytime`,
        prefill: { name: user?.name || "", email: user?.email || "", contact: user?.phone || "" },
        theme: { color: "#7C3AED" },
        handler: async (response: { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }) => {
          paymentSubmitted = true;
          try {
            setUpgradingPlan(targetPlan);
            const verifyRes = await fetch("/api/billing/verify", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                plan: targetPlan,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_subscription_id: response.razorpay_subscription_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData?.success) throw new Error(verifyData?.message || "Payment verification failed");
            tracker.paid();
            toast.success(`You are subscribed to ${targetPlan.toUpperCase()}. Cancel anytime from this page.`);
            setMessage(`You are subscribed to ${targetPlan.toUpperCase()}. It renews monthly until you cancel.`);
            await loadWallet();
            await refreshUser();
            await loadSubscription();
          } catch (err) {
            trackActionFailed("plan_subscription", "payment_verification", err, { plan: targetPlan });
            tracker.failed("payment_verification", err);
            toast.error(err instanceof Error ? err.message : "Payment verification failed");
            setError(err instanceof Error ? err.message : "Payment verification failed");
          } finally {
            setUpgradingPlan(null);
          }
        },
        modal: {
          ondismiss: () => {
            if (!paymentSubmitted) {
              trackCheckoutAbandoned("plan_subscription", { plan: targetPlan });
              tracker.dismissed();
            }
            setUpgradingPlan(null);
          },
        },
      });
      stage = "checkout_open";
      rzp.open();
      tracker.opened(Number(checkout.amount));
    } catch (err) {
      trackActionFailed("plan_subscription", stage, err, { plan: targetPlan });
      tracker.failed(stage, err);
      toast.error(err instanceof Error ? err.message : "Failed to start subscription");
      setError(err instanceof Error ? err.message : "Failed to start subscription");
      setUpgradingPlan(null);
    }
  };

  // Yearly: a yearly subscription (10 months' price). Monthly: a one-time 30-day payment (coupon, offer or credit for
  // unused days applied by /api/billing/order), the same as onboarding. Autopay is the "Subscribe monthly" link under
  // each plan: on 2026-12-09 only 40% paid when the main button was autopay, against 58% for one-time ₹99 in onboarding.
  const handlePlanUpgrade = (targetPlan: "pro" | "coach" | "connect") =>
    cycle === "yearly" ? handlePlanSubscribe(targetPlan, "yearly") : handlePlanPayOnce(targetPlan);
  // "Prefer autopay?" link: only for a plain monthly price (a coupon, offer or credit can't be carried by autopay).
  const canOfferAutopay = (targetPlan: "pro" | "coach" | "connect") =>
    cycle === "monthly" && currentPlan !== targetPlan && !planCouponPrices[targetPlan] && !personalQuote(targetPlan);

  // ?plan=pro (a plan picked at the end of onboarding) opens that plan's checkout once, after loading.
  const planFromUrlStartedRef = useRef(false);
  useEffect(() => {
    // Waits for the user's own price too, so a credit or offer is used (a one-time payment, not autopay).
    if (loading || !quotesReady || planFromUrlStartedRef.current) return;
    const wanted = new URLSearchParams(window.location.search).get("plan");
    if (wanted !== "pro" && wanted !== "coach" && wanted !== "connect") return;
    planFromUrlStartedRef.current = true;
    if (currentPlan !== wanted) void handlePlanUpgrade(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, quotesReady, currentPlan]);

  const loadSubscription = async () => {
    try {
      const res = await fetch("/api/billing/cancel", { credentials: "include" });
      const body = await res.json();
      if (res.ok && body?.success) setSubInfo(body.data);
    } catch {
      // the Billing page works without it
    }
  };

  const cancelSubscription = async () => {
    if (!window.confirm("Cancel your monthly subscription? Your plan stays active until the end of the period you already paid for.")) return;
    try {
      setCancelling(true);
      setError("");
      const res = await fetch("/api/billing/cancel", { method: "POST", credentials: "include" });
      const body = await res.json();
      if (!res.ok || !body?.success) throw new Error(body?.message || "Could not cancel");
      toast.success(body.message || "Subscription cancelled");
      await loadSubscription();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel");
    } finally {
      setCancelling(false);
    }
  };

  useEffect(() => {
    void loadSubscription();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyDiscount = async () => {
    try {
      if (belowMinUsd) {
        throw new Error(`Minimum top-up is $${minTopupUsd.toFixed(2)} before discount`);
      }
      const code = discountCode.trim().toUpperCase();
      if (!code) {
        setDiscountPreview(null);
        throw new Error("Enter a discount code");
      }
      setApplyingDiscount(true);
      setError("");
      setMessage("");
      const res = await fetch("/api/wallet/topup/discount/preview", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rupees: computedRupees,
          discountCode: code,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setDiscountPreview(null);
        throw new Error(data?.message || "Failed to apply discount code");
      }
      setDiscountPreview(data.data as DiscountPreview);
      setMessage(`Discount code ${String(data?.data?.code || code)} applied.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to apply discount");
    } finally {
      setApplyingDiscount(false);
    }
  };

  const startTopup = async () => {
    let stage = "validation";
    let tracker: ReturnType<typeof trackCheckout> | null = null;
    try {
      const cents = Math.round((Number.isFinite(usdAmount) ? usdAmount : 0) * 100);
      if (!Number.isFinite(usdAmount) || cents < minTopupUsdCents) {
        throw new Error(`Minimum top-up is $${minTopupUsd.toFixed(2)}`);
      }
      setProcessingTopup(true);
      setMessage("");
      setError("");
      tracker = trackCheckout("billing", "hires", "topup");

      stage = "order_create";
      const orderRes = await fetch("/api/wallet/topup/order", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": `wallet-${Date.now()}-${usdAmount.toFixed(2)}-${discountCode.trim().toUpperCase() || "nocode"}`,
        },
        body: JSON.stringify({
          rupees: computedRupees,
          discountCode: discountCode.trim().toUpperCase() || undefined,
        }),
      });
      const orderBody = await orderRes.json();
      if (!orderRes.ok || !orderBody?.success) {
        throw new Error(orderBody?.message || "Failed to create top-up order");
      }

      const order = orderBody.data as TopupOrder;
      stage = "script_load";
      await ensureRazorpayScript();
      if (!window.Razorpay) throw new Error("Razorpay checkout is not available");
      let paymentSubmitted = false;

      const razorpay = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "AutoApply CV Hires Wallet",
        description: `${order.hires} Hires top-up${order.discountRupees > 0 ? ` (${order.discountCode} applied)` : ""}`,
        prefill: {
          name: user?.name || "",
          email: user?.email || "",
          contact: user?.phone || "",
        },
        method: {
          upi: true,
          card: true,
          netbanking: true,
          wallet: true,
          emi: true,
          paylater: true,
        },
        theme: { color: "#6047f5" },
        handler: async (response: Record<string, string>) => {
          paymentSubmitted = true;
          const verifyRes = await fetch("/api/wallet/topup/verify", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const verifyBody = await verifyRes.json();
          if (!verifyRes.ok || !verifyBody?.success) {
            trackActionFailed("wallet_topup", "payment_verification", new Error("verification_rejected"));
            tracker?.failed("payment_verification", verifyBody?.message || "verification_rejected");
            setError(verifyBody?.message || "Payment verification failed");
            return;
          }
          tracker?.paid();
          setMessage(`Top-up successful. Credited ${verifyBody?.data?.creditedHires || order.hires} Hires.`);
          toast.success(`Credited ${verifyBody?.data?.creditedHires || order.hires} Hires.`);
          await loadWallet();
          await refreshUser();
        },
        modal: {
          ondismiss: () => {
            if (!paymentSubmitted) {
              trackCheckoutAbandoned("wallet_topup");
              tracker?.dismissed();
            }
          },
        },
      });

      stage = "checkout_open";
      razorpay.open();
      tracker?.opened(Number(order.amount));
    } catch (e) {
      // A below-minimum amount is a local validation message, not a failed action.
      if (stage !== "validation") trackActionFailed("wallet_topup", stage, e);
      tracker?.failed(stage, e);
      setError(e instanceof Error ? e.message : "Failed to process top-up");
    } finally {
      setProcessingTopup(false);
    }
  };

  // Hires movements and plan purchases in one list, newest first.
  const historyRows = useMemo(() => {
    const rows: Array<{ kind: "txn"; at: string; txn: WalletTxn } | { kind: "purchase"; at: string; purchase: PlanPurchase }> = [
      ...txns.map((txn) => ({ kind: "txn" as const, at: txn.createdAt, txn })),
      ...purchases.map((purchase) => ({ kind: "purchase" as const, at: purchase.createdAt, purchase })),
    ];
    return rows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [txns, purchases]);

  // Transaction history: 10 rows at a time.
  const [historyLimit, setHistoryLimit] = useState(HISTORY_PAGE);

  const txnLabel = (txn: WalletTxn) => {
    if (txn.type === "credit_purchase") return "Top-up";
    if (txn.type === "debit_apply") return "Auto-Apply charge";
    if (txn.type === "refund_apply") return "Refund";
    if (txn.type === "credit_bonus") return "Bonus";
    return "Admin adjustment";
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle title="Plans & Billing" subtitle="Manage your subscription, upgrade your daily apply limits, or top up Hires credits." />
      </div>

      {message ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-emerald-800 text-xs font-medium">{message}</div> : null}
      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-rose-800 text-xs font-medium">{error}</div> : null}

      {/* ======================================================== */}
      {/* 1. CURRENT PLAN & PLANS UPGRADE SECTION                  */}
      {/* ======================================================== */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="text-xs font-bold text-gray-900 uppercase tracking-wider inline-flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-purple-600" />
            Select Your Plan
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* Plan coupon (e.g. GOINDIA), on the same line as the heading */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void applyPlanCoupon();
              }}
              className="flex items-center gap-1.5"
            >
              <Tag className="w-3.5 h-3.5 text-purple-600" aria-hidden="true" />
              <input
                value={planCoupon}
                onChange={(e) => {
                  setPlanCoupon(e.target.value.toUpperCase());
                  setPlanCouponError("");
                }}
                placeholder="Coupon code"
                aria-label="Coupon code"
                className="w-32 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-wide outline-none placeholder:normal-case placeholder:font-normal placeholder:tracking-normal focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
              />
              <button
                type="submit"
                disabled={planCouponBusy || !planCoupon.trim()}
                className="rounded-lg bg-[#6047f5] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#4f38e0] disabled:opacity-60 cursor-pointer"
              >
                {planCouponBusy ? "Checking…" : "Apply"}
              </button>
            </form>
            <span className="text-xs font-medium text-gray-500">
              Current Plan: <span className="font-bold uppercase text-purple-700">{currentPlan}</span>
            </span>
          </div>
        </div>

        {/* Same switches as the pricing page: who it's for, and monthly or yearly prices */}
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Who is it for" className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-xs">
            {(
              [
                { key: "individual", label: "Job seekers", icon: UserRound, on: "bg-[#6047f5] text-white shadow" },
                { key: "agency", label: "Agencies", icon: Building2, on: "bg-emerald-700 text-white shadow" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={audience === t.key}
                onClick={() => setAudience(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${audience === t.key ? t.on : "text-gray-600 hover:text-gray-900"}`}
              >
                <t.icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            ))}
          </div>
          <div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-xs">
            {(["monthly", "yearly"] as const).map((c) => (
              <button
                key={c}
                onClick={() => setCycle(c)}
                aria-pressed={cycle === c}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-all ${cycle === c ? "bg-gray-900 text-white shadow" : "text-gray-600 hover:text-gray-900"}`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {subInfo?.active ? (
          <div className="mb-3 flex flex-col gap-2 rounded-xl border border-purple-200 bg-purple-50 px-4 py-3 text-xs text-purple-900 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {subInfo.cancelAtPeriodEnd ? (
                <>
                  Your <b className="uppercase">{subInfo.plan}</b> subscription is cancelled and will not renew.
                  {subInfo.accessUntil ? <> You keep access until <b>{new Date(subInfo.accessUntil).toLocaleDateString()}</b>.</> : null}
                </>
              ) : (
                <>
                  You are subscribed to <b className="uppercase">{subInfo.plan}</b>. It renews automatically. Cancel anytime and keep access until the period ends.
                </>
              )}
            </span>
            {subInfo.cancelAtPeriodEnd ? null : (
              <button
                onClick={() => void cancelSubscription()}
                disabled={cancelling}
                className="shrink-0 rounded-lg border border-purple-300 bg-white px-3 py-1.5 font-semibold text-purple-700 hover:bg-purple-100 disabled:opacity-60"
              >
                {cancelling ? "Cancelling..." : "Cancel subscription"}
              </button>
            )}
          </div>
        ) : null}
        {(Object.keys(planCouponPrices).length > 0 || planCouponError) && (
          <div className="flex justify-end -mt-1">
            {Object.keys(planCouponPrices).length > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                <Check className="w-3 h-3" /> {Object.values(planCouponPrices)[0]?.code} applied to{" "}
                {Object.keys(planCouponPrices).map((p) => (p === "connect" ? "Pro Connect" : p === "pro" ? "Pro" : "Coach")).join(", ")}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-rose-700">{planCouponError}</span>
            )}
          </div>
        )}

        {audience === "agency" ? (
          <AgencyPlanCards cycle={cycle} />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Plan 1: Free Plan */}
          <div
            className={`rounded-2xl border p-4 bg-white transition-all relative flex flex-col justify-between ${
              currentPlan === "free"
                ? "border-gray-300 ring-2 ring-gray-400/20 shadow-xs"
                : "border-gray-200 hover:border-gray-300"
            }`}
          >
            {currentPlan === "free" && (
              <span className="absolute -top-2.5 right-4 bg-gray-800 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                Current Plan
              </span>
            )}
            <div>
              <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-700 mb-2">
                <Zap className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-gray-900">Free</h3>
              <p className="text-xs text-gray-500 mt-0.5">Try auto apply at no cost</p>

              <div className="my-3">
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-black text-gray-900">₹0</span>
                  <span className="text-xs text-gray-500 font-medium">{cycle === "yearly" ? "/year" : "/month"}</span>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs text-gray-600 mb-4">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>3 auto applies a day</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>30 free recruiter messages</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>LinkedIn, Naukri and Indeed</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Application tracker</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Saved screening answers</span>
                </li>
              </ul>
            </div>

            <button
              disabled={currentPlan === "free"}
              className={`w-full py-2 rounded-xl text-xs font-bold transition-all ${
                currentPlan === "free"
                  ? "bg-gray-100 text-gray-400 cursor-default"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
              }`}
            >
              {currentPlan === "free" ? "Active" : "Downgrade"}
            </button>
          </div>

          {/* Plan 2: Pro Plan (HERO / ₹99) */}
          <div
            className={`rounded-2xl border-2 p-4 bg-gradient-to-b from-purple-50/60 via-white to-indigo-50/40 relative flex flex-col justify-between shadow-md transition-all ${
              currentPlan === "pro"
                ? "border-purple-600 ring-4 ring-purple-600/15"
                : "border-purple-500 hover:border-purple-600 hover:shadow-lg"
            }`}
          >
            {currentPlan !== "pro" && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-400 to-amber-500 text-gray-950 text-[10px] font-black px-3 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1 shadow-xs">
                <Flame className="w-3 h-3 fill-gray-950" />
                BEST VALUE • 80% OFF
              </div>
            )}

            {currentPlan === "pro" && (
              <span className="absolute -top-2.5 right-4 bg-purple-700 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                Current Plan
              </span>
            )}

            <div>
              <div className="w-8 h-8 rounded-lg bg-purple-600 flex items-center justify-center text-white mb-2 shadow-md shadow-purple-600/20">
                <Crown className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                Pro Plan
                <Sparkles className="w-4 h-4 text-amber-500" />
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">Unlimited auto apply</p>

              <div className="my-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-purple-700">{cycle === "yearly" ? "₹990" : "₹99"}</span>
                  <span className="text-xs text-gray-500 font-medium">{cycle === "yearly" ? "/year" : "/month"}</span>
                  <span className="text-xs line-through text-gray-400 ml-1">{cycle === "yearly" ? "₹5,988" : "₹499"}</span>
                </div>
                <div className="text-[10px] text-emerald-700 font-bold mt-0.5">⚡ Limited Time Launch Pricing</div>
                {cycle === "yearly" ? <div className="text-[10px] font-bold text-emerald-700 mt-0.5">2 months free · billed yearly</div> : null}
                <div className="mt-1 w-fit rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{cycle === "yearly" ? underPerDay(990, 365) : underPerDay(99)}</div>
                {personalQuote("pro") ? null : couponLine("pro")}
                {personalPriceBox("pro")}
              </div>

              <ul className="space-y-1.5 text-xs text-gray-700 mb-4">
                <li className="flex items-start gap-2 font-semibold text-gray-900">
                  <Check className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                  <span>Unlimited auto applies</span>
                </li>
                <li className="flex items-start gap-2 font-semibold text-gray-900">
                  <Check className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                  <span>Unlimited recruiter messages</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                  <span>AI answers for new questions</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                  <span>AI assistant and resume tools</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                  <span>Priority WhatsApp support</span>
                </li>
              </ul>
            </div>

            <button
              onClick={() => handlePlanUpgrade("pro")}
              disabled={upgradingPlan === "pro" || currentPlan === "pro"}
              className={`w-full py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md ${
                currentPlan === "pro"
                  ? "bg-purple-100 text-purple-700 cursor-default"
                  : "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-500/20 hover:-translate-y-px active:scale-[0.98]"
              }`}
            >
              {upgradingPlan === "pro" ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : currentPlan === "pro" ? (
                <span>Active Plan</span>
              ) : (
                <>
                  <span>{cycle === "yearly" ? "Subscribe yearly · ₹990" : personalQuote("pro") ? `Pay once ₹${personalQuote("pro")!.finalRupees}` : planCouponPrices.pro ? `Pay once ₹${planCouponPrices.pro.finalRupees} (${planCouponPrices.pro.code})` : "Pay once ₹99 · 30 days"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
            <p className="mt-1.5 text-center text-[10px] text-gray-500">
              {cycle === "yearly" ? "Renews yearly. Cancel anytime, you keep access until the year ends." : "One-time payment for 30 days. No autopay, nothing is charged again."}
            </p>
            {canOfferAutopay("pro") ? (
              <button
                type="button"
                data-testid="subscribe-pro"
                onClick={() => void handlePlanSubscribe("pro")}
                disabled={upgradingPlan === "pro"}
                className="mt-1 w-full text-center text-[11px] font-semibold text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline disabled:opacity-60"
              >
                Prefer autopay? Subscribe monthly
              </button>
            ) : null}
          </div>

          {/* Plan 3: Pro Connect (Pro + HR Contacts) */}
          <div
            className={`rounded-2xl border-2 p-4 bg-white transition-all relative flex flex-col justify-between ${
              currentPlan === "connect"
                ? "border-emerald-600 ring-4 ring-emerald-600/15 shadow-md"
                : "border-emerald-200 hover:border-emerald-400 hover:shadow-md"
            }`}
          >
            {/* One badge at a time, so "New" and "Current Plan" never overlap */}
            {currentPlan !== "connect" && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-[10px] font-black px-3 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
                New
              </div>
            )}
            {currentPlan === "connect" && (
              <span className="absolute -top-2.5 right-4 bg-emerald-700 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                Current Plan
              </span>
            )}
            <div>
              <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white mb-2 shadow-md shadow-emerald-600/20">
                <Contact className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-gray-900">Pro Connect</h3>
              <p className="text-xs text-gray-500 mt-0.5">Pro plus recruiter contacts</p>

              <div className="my-3">
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-black text-emerald-700">{cycle === "yearly" ? "₹4,990" : "₹499"}</span>
                  <span className="text-xs text-gray-500 font-medium">{cycle === "yearly" ? "/year" : "/month"}</span>
                  {cycle === "yearly" ? <span className="text-xs line-through text-gray-400 ml-1">₹5,988</span> : null}
                </div>
                {cycle === "yearly" ? <div className="text-[10px] font-bold text-emerald-700 mt-0.5">2 months free · billed yearly</div> : null}
                <div className="mt-1 w-fit rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{cycle === "yearly" ? underPerDay(4990, 365) : underPerDay(499)}</div>
                {personalQuote("connect") ? null : couponLine("connect")}
                {personalPriceBox("connect")}
              </div>

              <ul className="space-y-1.5 text-xs text-gray-700 mb-4">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Everything in Pro</span>
                </li>
                <li className="flex items-start gap-2 font-semibold text-gray-900">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Full list of HR contacts for your roles</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Verified WhatsApp numbers and emails</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Interview Call AI</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Upwork Proposal Copilot</span>
                </li>
              </ul>
            </div>

            <button
              onClick={() => handlePlanUpgrade("connect")}
              disabled={upgradingPlan === "connect" || currentPlan === "connect"}
              className={`w-full py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                currentPlan === "connect"
                  ? "bg-emerald-100 text-emerald-700 cursor-default"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white hover:-translate-y-px"
              }`}
            >
              {upgradingPlan === "connect" ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : currentPlan === "connect" ? (
                <span>Active Plan</span>
              ) : (
                <>
                  <span>{cycle === "yearly" ? "Subscribe yearly · ₹4,990" : personalQuote("connect") ? `Pay once ₹${personalQuote("connect")!.finalRupees}` : planCouponPrices.connect ? `Pay once ₹${planCouponPrices.connect.finalRupees} (${planCouponPrices.connect.code})` : "Pay once ₹499 · 30 days"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
            <p className="mt-1.5 text-center text-[10px] text-gray-500">
              {cycle === "yearly" ? "Renews yearly. Cancel anytime, you keep access until the year ends." : "One-time payment for 30 days. No autopay, nothing is charged again."}
            </p>
            {canOfferAutopay("connect") ? (
              <button
                type="button"
                data-testid="subscribe-connect"
                onClick={() => void handlePlanSubscribe("connect")}
                disabled={upgradingPlan === "connect"}
                className="mt-1 w-full text-center text-[11px] font-semibold text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline disabled:opacity-60"
              >
                Prefer autopay? Subscribe monthly
              </button>
            ) : null}
            {currentPlan === "pro" && trial?.eligible ? (
              <button
                onClick={() => void startTrial()}
                disabled={startingTrial}
                className="mt-2 w-full rounded-xl border border-emerald-600 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
              >
                {startingTrial ? "Starting..." : `Try Pro Connect free for ${trial.days} days`}
              </button>
            ) : currentPlan === "pro" && trial && !trial.used && trial.applies < trial.needed ? (
              <p className="mt-1.5 text-center text-[10px] font-semibold text-emerald-700">
                Free {trial.days}-day trial unlocks at {trial.needed} applications ({trial.applies} so far)
              </p>
            ) : null}
          </div>

          {/* Plan 4: Coach Plan */}
          <div
            className={`rounded-2xl border p-4 bg-white transition-all relative flex flex-col justify-between ${
              currentPlan === "coach"
                ? "border-indigo-600 ring-2 ring-indigo-600/20 shadow-xs"
                : "border-gray-200 hover:border-gray-300"
            }`}
          >
            {currentPlan === "coach" && (
              <span className="absolute -top-2.5 right-4 bg-indigo-700 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                Current Plan
              </span>
            )}
            <div>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-700 mb-2">
                <Users className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-gray-900">Career Coach</h3>
              <p className="text-xs text-gray-500 mt-0.5">1-on-1 human guidance + automation</p>

              <div className="my-3">
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-black text-gray-900">{cycle === "yearly" ? "₹18,490" : "₹1,849"}</span>
                  <span className="text-xs text-gray-500 font-medium">{cycle === "yearly" ? "/year" : "/month"}</span>
                  <span className="text-xs line-through text-gray-400 ml-1">{cycle === "yearly" ? "₹59,988" : "₹4,999"}</span>
                </div>
                {cycle === "yearly" ? <div className="text-[10px] font-bold text-emerald-700 mt-0.5">2 months free · billed yearly</div> : null}
                <div className="mt-1 w-fit rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{cycle === "yearly" ? underPerDay(18490, 365) : underPerDay(1849)}</div>
                {personalQuote("coach") ? null : couponLine("coach")}
                {personalPriceBox("coach")}
              </div>

              <ul className="space-y-1.5 text-xs text-gray-600 mb-4">
                <li className="flex items-start gap-2 font-semibold text-gray-900">
                  <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                  <span>Everything in Pro Connect (HR contacts, Interview Call AI, Upwork)</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                  <span>1-on-1 resume and LinkedIn review</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                  <span>Mock interview prep session</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                  <span>Dedicated job hunt mentor</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                  <span>Personal job search plan</span>
                </li>
              </ul>
            </div>

            <button
              onClick={() => handlePlanUpgrade("coach")}
              disabled={upgradingPlan === "coach" || currentPlan === "coach"}
              className={`w-full py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                currentPlan === "coach"
                  ? "bg-indigo-100 text-indigo-700 cursor-default"
                  : "bg-gray-900 hover:bg-black text-white hover:-translate-y-px"
              }`}
            >
              {upgradingPlan === "coach" ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : currentPlan === "coach" ? (
                <span>Active Plan</span>
              ) : (
                <span>{cycle === "yearly" ? "Subscribe yearly · ₹18,490" : personalQuote("coach") ? `Pay once ₹${personalQuote("coach")!.finalRupees}` : planCouponPrices.coach ? `Pay once ₹${planCouponPrices.coach.finalRupees} (${planCouponPrices.coach.code})` : "Pay once ₹1,849 · 30 days"}</span>
              )}
            </button>
            <p className="mt-1.5 text-center text-[10px] text-gray-500">
              {cycle === "yearly" ? "Renews yearly. Cancel anytime, you keep access until the year ends." : "One-time payment for 30 days. No autopay, nothing is charged again."}
            </p>
            {canOfferAutopay("coach") ? (
              <button
                type="button"
                data-testid="subscribe-coach"
                onClick={() => void handlePlanSubscribe("coach")}
                disabled={upgradingPlan === "coach"}
                className="mt-1 w-full text-center text-[11px] font-semibold text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline disabled:opacity-60"
              >
                Prefer autopay? Subscribe monthly
              </button>
            ) : null}
          </div>
        </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* 2. STATS OVERVIEW                                       */}
      {/* ======================================================== */}
      {/* Until the wallet loads, a loading panel instead of "0 Hires" (a paid balance briefly showing 0). */}
      {!wallet ? (
        <div className="pt-2">
          <LoadingPanel what="your wallet" detail="Getting your Hires balance and today's usage." error={error} onRetry={() => void loadWallet()} shape="cards" />
        </div>
      ) : (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
        <div className="bg-white rounded-xl p-3.5 border border-gray-200/80 shadow-xs">
          <div className="text-[10px] uppercase font-bold tracking-wider text-gray-400">Wallet Balance</div>
          <div className="text-lg font-bold text-gray-900 mt-1 inline-flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-purple-600" />
            <span>{wallet?.hireBalance ?? 0}</span>
            <span className="text-xs font-normal text-gray-500">Hires</span>
          </div>
          {(wallet?.outreachBonus ?? 0) > 0 && currentPlan !== "pro" && currentPlan !== "connect" ? (
            <div className="text-[11px] font-semibold text-emerald-700">+ {wallet?.outreachBonus} free recruiter messages</div>
          ) : null}
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-gray-200/80 shadow-xs">
          <div className="text-[10px] uppercase font-bold tracking-wider text-gray-400">Daily Applies Usage</div>
          <div className="text-lg font-bold text-gray-900 mt-1">
            {mergedDailyUsage.used} / {isUnlimitedPlan(currentPlan) ? "∞" : mergedDailyUsage.cap}
          </div>
          <div className="text-[11px] text-gray-500">
            {isUnlimitedPlan(currentPlan) ? "Unlimited Pro Active" : `Remaining today: ${mergedDailyUsage.remaining}`}
          </div>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-gray-200/80 shadow-xs">
          <div className="text-[10px] uppercase font-bold tracking-wider text-gray-400">Purchased Hires</div>
          <div className="text-lg font-bold text-gray-900 mt-1">
            {wallet?.hirePurchased ?? 0} <span className="text-xs font-normal text-gray-500">Hires</span>
          </div>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-gray-200/80 shadow-xs">
          <div className="text-[10px] uppercase font-bold tracking-wider text-gray-400">Daily Reset Time</div>
          <div className="text-xs font-semibold text-gray-900 mt-1.5 truncate">{formattedReset}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">Free balance: {wallet?.freeRemaining ?? 0}</div>
        </div>
      </div>
      )}

      {/* ======================================================== */}
      {/* 3. CUSTOM HIRES TOP UP WALLET                            */}
      {/* ======================================================== */}
      <div className="bg-white rounded-xl p-5 border border-gray-200/80 shadow-xs">
        <div className="mb-4">
          <h2 className="text-xs font-bold text-gray-900 uppercase tracking-wider inline-flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-purple-600" />
            Top Up Hires Credits
          </h2>
          <p className="text-xs text-gray-500 mt-1">Pay as you go. Each Hire covers one application.</p>
        </div>

        <div className="grid gap-5 md:grid-cols-[minmax(0,360px)_320px] md:gap-8 md:items-start">
          {/* Inputs */}
          <div className="space-y-5">
            <div>
              <label htmlFor="topup-amount" className="block text-xs font-semibold text-gray-700 mb-1.5">
                Top-up amount (USD)
              </label>
              <div className="relative w-full">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-semibold text-gray-400">$</span>
                <input
                  id="topup-amount"
                  type="number"
                  min={minTopupUsd}
                  step={0.01}
                  value={usdAmount}
                  onChange={(e) => setUsdAmount(Math.max(0, Number(e.target.value) || 0))}
                  className={`h-10 w-full rounded-lg border bg-white pl-7 pr-3 text-sm outline-none transition-colors focus:ring-2 ${
                    belowMinUsd
                      ? "border-rose-300 focus:border-rose-400 focus:ring-rose-100"
                      : "border-gray-300 focus:border-purple-400 focus:ring-purple-100"
                  }`}
                />
              </div>
              {belowMinUsd ? (
                <p className="mt-1.5 text-[11px] font-semibold text-rose-600">Minimum top-up is ${minTopupUsd.toFixed(2)}.</p>
              ) : (
                <p className="mt-1.5 text-[11px] text-gray-500">Minimum ${minTopupUsd.toFixed(2)}.</p>
              )}
            </div>

            <div>
              <label htmlFor="topup-code" className="block text-xs font-semibold text-gray-700 mb-1.5">
                Discount code <span className="font-normal text-gray-400">(optional)</span>
              </label>
              <div className="flex w-full items-center gap-2">
                <input
                  id="topup-code"
                  type="text"
                  value={discountCode}
                  onChange={(e) => {
                    setDiscountCode(String(e.target.value || "").toUpperCase());
                    setDiscountPreview(null);
                  }}
                  placeholder="WELCOME10"
                  className="h-10 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 text-sm uppercase outline-none transition-colors focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
                />
                <button
                  onClick={() => void applyDiscount()}
                  disabled={applyingDiscount || belowMinUsd}
                  className="h-10 shrink-0 rounded-lg border border-gray-300 bg-white px-4 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-60 cursor-pointer"
                >
                  {applyingDiscount ? "Applying..." : "Apply"}
                </button>
              </div>
              {discountPreview ? (
                <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
                  <div className="font-semibold">Code applied: {discountPreview.code}</div>
                  <div className="mt-0.5 text-[11px]">
                    Base: INR {discountPreview.baseRupees} &middot; Discount: INR {discountPreview.discountRupees} &middot; Payable: INR{" "}
                    {discountPreview.finalRupees}
                  </div>
                  {discountPreview.description ? <div className="mt-0.5 text-[11px] text-emerald-700">{discountPreview.description}</div> : null}
                </div>
              ) : null}
            </div>
          </div>

          {/* Summary + pay */}
          <div className="rounded-xl border border-purple-100 bg-purple-50/50 p-5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">You will get</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-3xl font-black leading-none text-purple-700">{computedHires}</span>
              <span className="text-sm font-semibold text-gray-700">Hires</span>
            </div>
            <div className="mt-1 text-[11px] text-gray-500">1 Hire = 1 application</div>
            {discountPreview ? (
              <div className="mt-3 flex items-center justify-between border-t border-purple-100 pt-3 text-xs">
                <span className="text-gray-600">Payable</span>
                <span className="font-bold text-gray-900">INR {discountPreview.finalRupees}</span>
              </div>
            ) : null}
            <button
              onClick={() => void startTopup()}
              disabled={processingTopup || belowMinUsd}
              className="mt-4 h-11 w-full rounded-lg bg-[#6047f5] text-sm font-bold text-white shadow-xs transition-all hover:bg-[#5538e8] hover:shadow-sm disabled:opacity-60 cursor-pointer"
            >
              {processingTopup ? "Processing..." : "Pay with Razorpay"}
            </button>
            <p className="mt-2.5 text-center text-[11px] leading-relaxed text-gray-500">
              Charged in INR at about $1 = INR {INR_PER_USD.toFixed(1)}.
              <br />
              Instant UPI / card activation.
            </p>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 4. TRANSACTION HISTORY                                  */}
      {/* ======================================================== */}
      <div className="bg-white rounded-xl border border-gray-200/80 p-4 shadow-xs">
        <h2 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3">Transaction History</h2>
        {loading && !wallet ? (
          <div className="space-y-1.5 animate-pulse" role="status" aria-label="Loading transactions">
            {[0, 1, 2].map((i) => <div key={i} className="h-11 rounded-lg bg-gray-100" />)}
          </div>
        ) : null}
        {!loading && wallet && historyRows.length === 0 ? <div className="text-xs text-gray-500 py-4 text-center">No transactions yet.</div> : null}
        <div className="space-y-1.5">
          {historyRows.slice(0, historyLimit).map((row) => {
            if (row.kind === "purchase") return (
            <div key={`purchase-${row.purchase.id}`} className="flex items-center justify-between p-2.5 rounded-lg border border-purple-100 bg-purple-50/40 hover:bg-purple-50/70 transition-colors">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-purple-100">
                  <CreditCard className="w-3.5 h-3.5 text-purple-700" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-gray-900">
                    {PLAN_PURCHASE_NAME[row.purchase.plan] || row.purchase.plan} plan {row.purchase.source === "subscription" ? "payment" : "purchase"}
                  </div>
                  <div className="text-[11px] text-gray-500">
                    {new Date(row.purchase.createdAt).toLocaleString()}
                    {row.purchase.discountCode ? ` · coupon ${row.purchase.discountCode}` : ""}
                    {row.purchase.expiresAt ? ` · valid until ${new Date(row.purchase.expiresAt).toLocaleDateString()}` : ""}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold text-purple-700">
                  {row.purchase.amountRupees === null ? "Plan activated" : `₹${row.purchase.amountRupees.toLocaleString("en-IN")}`}
                </div>
                <div className="text-[11px] text-gray-500">Paid</div>
              </div>
            </div>
          );
            const txn = row.txn;
            return (
            <div key={txn.id} className="flex items-center justify-between p-2.5 rounded-lg border border-gray-100 hover:bg-purple-50/30 transition-colors">
              <div className="flex items-center gap-2.5">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${txn.amount >= 0 ? "bg-emerald-100" : "bg-rose-100"}`}>
                  {txn.amount >= 0 ? <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-700" /> : <ArrowUpRight className="w-3.5 h-3.5 text-rose-700" />}
                </div>
                <div>
                  <div className="text-xs font-semibold text-gray-900">{txnLabel(txn)}</div>
                  <div className="text-[11px] text-gray-500">{new Date(txn.createdAt).toLocaleString()}</div>
                </div>
              </div>
              <div className="text-right">
                <div className={`text-xs font-bold ${txn.amount >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                  {txn.amount >= 0 ? "+" : ""}{txn.amount} Hires
                </div>
                <div className="text-[11px] text-gray-500">Bal: {txn.balanceAfter}</div>
              </div>
            </div>
            );
          })}
        </div>
        {historyRows.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
            <span>
              Showing {Math.min(historyLimit, historyRows.length)} of {historyRows.length}
            </span>
            <div className="flex gap-2">
              {historyLimit > HISTORY_PAGE && (
                <button onClick={() => setHistoryLimit(HISTORY_PAGE)} className="rounded-lg px-2.5 py-1 font-semibold text-gray-600 hover:bg-gray-100">
                  Show less
                </button>
              )}
              {historyRows.length > historyLimit && (
                <button onClick={() => setHistoryLimit((n) => n + HISTORY_PAGE)} className="rounded-lg border border-gray-200 px-2.5 py-1 font-semibold text-purple-700 hover:bg-purple-50">
                  Show {Math.min(HISTORY_PAGE, historyRows.length - historyLimit)} more
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
