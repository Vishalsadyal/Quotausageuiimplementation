import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { ArrowRight, Check, Clock, Contact, Flame, GraduationCap, Loader2, ShieldCheck, Sparkles, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { underPerDay } from "src/lib/per-day";
import { useAuth } from "../context/AuthContext";

// The upgrade banner at the top of the dashboard for paid users (GET /api/user/upsell, src/lib/upsell.ts), in the
// same style as the free plan's DashboardPromoBanner: Pro users see Pro Connect, Pro Connect users see Coach,
// each with their own numbers and their own price. A countdown only shows for a real offer with a real end
// date. It has no close button: it shows on every visit.

type Quote = {
  listRupees: number;
  finalRupees: number;
  credit: { fromPlan: string; daysLeft: number; rupees: number } | null;
  offer: { label: string; endsAt: string | null } | null;
};
type Card =
  | {
      kind: "connect";
      appliesThisWeek: number;
      companiesThisWeek: number;
      recruitersAtYourCompanies: number;
      freshContactsThisWeek: number;
      poolTotal: number;
      proRupees: number;
      quote: Quote;
      trial: { eligible: boolean; applies: number; needed: number; days: number; used: boolean };
    }
  | { kind: "coach"; appliesRecent: number; days: number; quote: Quote };

const fmt = (n: number) => n.toLocaleString("en-IN");
const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`;

/** Next midnight IST: when the 3 free HR contacts are replaced (pickDemoContacts picks per IST day). */
function nextIstMidnight(now = Date.now()) {
  const IST = 5.5 * 3_600_000;
  const day = 86_400_000;
  return now + (day - ((now + IST) % day));
}

/** One-line countdown under the number tiles, to a real moment (an offer's end, or the daily contacts refresh). */
function InlineTimer({ label, endsAt, repeatDaily = false }: { label: string; endsAt?: string; repeatDaily?: boolean }) {
  const target = () => (endsAt ? new Date(endsAt).getTime() : nextIstMidnight());
  const [left, setLeft] = useState(() => Math.max(0, target() - Date.now()));
  useEffect(() => {
    const id = window.setInterval(() => setLeft(Math.max(0, target() - Date.now())), 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, repeatDaily]);
  const days = Math.floor(left / 86_400_000);
  const parts: [number, string][] = [
    ...(days > 0 ? ([[days, "d"]] as [number, string][]) : []),
    [Math.floor((left % 86_400_000) / 3_600_000), "h"],
    [Math.floor((left % 3_600_000) / 60_000), "m"],
    [Math.floor((left % 60_000) / 1000), "s"],
  ];
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/30 bg-gradient-to-r from-amber-400/15 via-amber-400/5 to-transparent px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400/20">
          <span className="absolute inset-0 animate-ping rounded-full bg-amber-400/20" />
          <Clock className="relative h-3.5 w-3.5 text-amber-300" />
        </span>
        <span className="text-xs font-semibold leading-tight text-amber-100">{label}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {parts.map(([value, unit], i) => (
          <span key={unit} className="flex items-center gap-1">
            {i > 0 ? <span className="pb-3 text-sm font-black text-amber-300/80">:</span> : null}
            <span className="flex flex-col items-center">
              <span className="min-w-[30px] rounded-md bg-gradient-to-b from-white to-amber-50 px-1.5 py-0.5 text-center font-mono text-sm font-black tabular-nums text-violet-900 shadow-sm">
                {String(value).padStart(2, "0")}
              </span>
              <span className="mt-0.5 text-[9px] font-medium uppercase tracking-wider text-amber-200/80">{unit === "d" ? "days" : unit === "h" ? "hrs" : unit === "m" ? "min" : "sec"}</span>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Tick({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 text-xs font-medium text-purple-100">
      <div className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-400/20">
        <Check className="h-3 w-3 text-emerald-400" />
      </div>
      <span>{children}</span>
    </div>
  );
}

// The last banner, so a repeat visit shows it at once while fresh numbers load (per user, at most a day old).
const CACHE_KEY = "cp_upsell_card";
function cachedCard(userId: string | undefined): Card | null {
  if (!userId) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    return raw && raw.userId === userId && Date.now() - raw.at < 86_400_000 ? (raw.card as Card) : null;
  } catch {
    return null;
  }
}

export function UpsellCard() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [card, setCard] = useState<Card | null>(() => cachedCard(user?.id));
  const [busy, setBusy] = useState(false);
  const plan = user?.plan;

  useEffect(() => {
    if (plan !== "pro" && plan !== "connect") {
      setCard(null);
      return;
    }
    let alive = true;
    const userId = user?.id;
    setCard((c) => c || cachedCard(userId));
    fetch("/api/user/upsell", { credentials: "include" })
      .then((r) => r.json())
      .then((body) => {
        if (!alive || !body?.success) return;
        const fresh = (body.data.card || null) as Card | null;
        setCard(fresh);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ userId, at: Date.now(), card: fresh }));
        } catch {
          // storage blocked: no cache, the banner still loads
        }
      })
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, [plan, user?.id]);

  if (!card) return null;

  const startTrial = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/billing/connect-trial", { method: "POST", credentials: "include" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) throw new Error(body?.message || "Could not start the trial");
      toast.success(`Pro Connect is on for ${body.data.days} days. Your Pro days are kept for afterwards.`);
      await refreshUser();
      navigate("/dashboard/hr-contacts");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start the trial");
    } finally {
      setBusy(false);
    }
  };

  const q = card.quote;
  const lower = q.finalRupees < q.listRupees;
  const isConnect = card.kind === "connect";
  const planName = isConnect ? "Pro Connect" : "Career Coach";
  // Only a real reason gets a badge: an offer, or credit for unused days.
  const badge = q.offer ? q.offer.label : q.credit ? `₹${q.credit.rupees} off: pay only the difference` : null;

  let headline: ReactNode;
  let subline: string;
  let stats: { value: string; label: string }[];
  let compare: { feature: string; now: boolean }[];
  let nowLabel: string;
  let perDayLine: string;
  if (card.kind === "connect") {
    headline = (
      <>
        Stop waiting in the pile. <span className="text-amber-300">Message the recruiter directly.</span>
      </>
    );
    subline =
      (card.recruitersAtYourCompanies > 0
        ? `${plural(card.recruitersAtYourCompanies, "recruiter", "recruiters")} at companies you applied to this week ${card.recruitersAtYourCompanies === 1 ? "is" : "are"} in HR Contacts. A WhatsApp lands on their phone, not in a pile of hundreds of applications.`
        : card.appliesThisWeek > 0
          ? `You applied to ${plural(card.appliesThisWeek, "job", "jobs")} this week. Each recruiter gets hundreds of applications; a WhatsApp from you lands on their phone.`
          : "Recruiters get hundreds of applications for every job. A WhatsApp or email from you lands on their phone, straight from their hiring post.") + " With automatic sending, one click messages all of them on WhatsApp and Gmail.";
    stats = [
      { value: fmt(card.poolTotal), label: "recruiter contacts" },
      { value: `+${fmt(card.freshContactsThisWeek)}`, label: "added this week" },
      card.recruitersAtYourCompanies > 0
        ? { value: fmt(card.recruitersAtYourCompanies), label: "at your companies" }
        : { value: "Auto", label: "send to all in 1 click" },
    ];
    nowLabel = "Pro (now)";
    compare = [
      { feature: "Unlimited auto-apply", now: true },
      { feature: "Recruiter WhatsApp & email", now: false },
      { feature: "Auto-send to all recruiters", now: false },
      { feature: "Interview Call AI", now: false },
    ];
    const more = Math.ceil(Math.max(0, q.finalRupees - card.proRupees) / 30);
    perDayLine = more > 0 ? `Only ₹${more}/day more than Pro` : `${underPerDay(q.finalRupees)}`;
  } else {
    headline =
      card.appliesRecent >= 100 ? (
        <>
          {fmt(card.appliesRecent)} applications in {card.days} days. <span className="text-amber-300">Are the calls coming?</span>
        </>
      ) : (
        <>
          Turn applications into <span className="text-amber-300">interview calls</span> with a Career Coach
        </>
      );
    subline =
      card.appliesRecent >= 100
        ? "If not, the problem is usually the CV or the pitch, not the number of applications. A coach fixes both, and you keep everything in Pro Connect."
        : "A strong CV and pitch get more calls from the same applications. A coach works on both with you, and you keep everything in Pro Connect.";
    stats = [
      { value: fmt(card.appliesRecent), label: `applied in ${card.days} days` },
      { value: "1-on-1", label: "with a real coach" },
      { value: "100%", label: "of Pro Connect kept" },
    ];
    nowLabel = "Pro Connect (now)";
    compare = [
      { feature: "Auto-apply + HR contacts", now: true },
      { feature: "1-on-1 CV & LinkedIn review", now: false },
      { feature: "Mock interview prep", now: false },
      { feature: "Personal job search plan", now: false },
    ];
    perDayLine = underPerDay(q.finalRupees);
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-purple-400/30 bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-800 p-5 text-white shadow-xl md:p-6">
      <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-purple-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-12 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />

      <div className="relative z-10 flex flex-col items-stretch justify-between gap-5 lg:flex-row lg:items-center">
        {/* Left: the pitch */}
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-purple-100">
              {isConnect ? <Contact className="h-3 w-3 text-amber-300" /> : <GraduationCap className="h-3 w-3 text-amber-300" />}
              {planName}
            </span>
            {badge ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/20 px-3 py-0.5 text-xs font-bold text-amber-300">
                <Flame className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {badge}
              </span>
            ) : null}
          </div>

          <div>
            <h2 className="text-xl font-black leading-snug tracking-tight md:text-2xl">{headline}</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-purple-100 md:text-sm">{subline}</p>
          </div>

          <div className="grid max-w-2xl grid-cols-1 gap-3 md:grid-cols-[1fr_1.15fr]">
            {/* Real numbers */}
            {/* self-start: the tiles keep their own height instead of stretching to the table beside them */}
            <div className="space-y-2 self-start">
            <div className="grid grid-cols-3 gap-2">
              {stats.map((st) => (
                <div key={st.label} className="rounded-lg border border-white/10 bg-white/10 px-2 py-1.5 text-center">
                  <div className="text-lg font-black leading-tight text-white">{st.value}</div>
                  <div className="text-[10px] leading-tight text-purple-200">{st.label}</div>
                </div>
              ))}
            </div>
            {q.offer?.endsAt ? (
              <InlineTimer label="Offer ends in" endsAt={q.offer.endsAt} />
            ) : isConnect ? (
              <InlineTimer label="Today's free contacts refresh in" repeatDaily />
            ) : null}
            </div>
            {/* What changes */}
            <div className="rounded-xl border border-white/10 bg-black/15 p-2.5 text-[11px]">
              <div className="mb-1 grid grid-cols-[1fr_auto_auto] gap-x-3 text-[10px] font-bold uppercase tracking-wide text-purple-300">
                <span />
                <span className="w-16 text-center">{nowLabel.replace(" (now)", "")}</span>
                <span className="w-16 text-center text-amber-300">{planName}</span>
              </div>
              {compare.map((row) => (
                <div key={row.feature} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 py-0.5">
                  <span className="text-purple-50">{row.feature}</span>
                  <span className="flex w-16 justify-center">
                    {row.now ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <X className="h-3.5 w-3.5 text-purple-300/60" />}
                  </span>
                  <span className="flex w-16 justify-center">
                    <Check className="h-3.5 w-3.5 text-amber-300" />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: price and action */}
        <div className="flex w-full shrink-0 flex-col gap-3 rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-md lg:w-72">
          <div className="text-center">
            <div className="text-[11px] font-medium text-purple-200">{lower ? "Your price" : "30 days of " + planName}</div>
            <div className="flex items-baseline justify-center gap-2">
              <span className="text-3xl font-black text-amber-300">₹{fmt(q.finalRupees)}</span>
              {lower ? <span className="text-sm text-purple-300 line-through">₹{fmt(q.listRupees)}</span> : null}
            </div>
            <span className="mt-1 inline-block rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">{perDayLine}</span>
            {q.credit ? (
              <div className="mt-1.5 text-[11px] font-semibold text-emerald-300">
                ₹{q.credit.rupees} off for your {q.credit.daysLeft} unused days
              </div>
            ) : null}
          </div>

          <button
            onClick={() => navigate(`/dashboard/billing?plan=${card.kind}`)}
            className="flex w-full transform cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3 text-sm font-black text-gray-950 shadow-lg transition-all hover:-translate-y-px hover:from-amber-300 hover:to-amber-400 hover:shadow-amber-500/25 active:scale-[0.98]"
          >
            <Zap className="h-4 w-4 fill-gray-950 text-gray-950" />
            <span>Get {planName}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          {card.kind === "connect" && card.trial.eligible ? (
            <button
              onClick={() => void startTrial()}
              disabled={busy}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/30 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-amber-300" />}
              {busy ? "Starting..." : `Or try it free for ${card.trial.days} days`}
            </button>
          ) : card.kind === "connect" ? (
            <button onClick={() => navigate("/dashboard/hr-contacts")} className="text-center text-xs font-semibold text-purple-100 underline-offset-2 hover:underline">
              See 3 recruiter contacts free first
            </button>
          ) : null}
          <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium text-purple-200">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>{lower ? "Instant UPI & card · 30 days · no auto-renewal" : "Instant UPI & card · cancel anytime"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
