import { underPerDay } from "src/lib/per-day";
import { PLAN_DAYS } from "src/lib/plans";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, BadgeCheck, Bot, Building2, Check, Clock, Lock, Mail, MessageCircle, ShieldCheck, Sparkles, Zap } from "lucide-react";
import type { HrPoolFacets } from "src/lib/hr-job-filters";
import { useUpgradePrice } from "../hooks/useUpgradePrice";
import { useAuth } from "../context/AuthContext";

// Pro upgrade card for HR Contacts, in the style of the dashboard promo banner (purple gradient,
// badges, ticks, one big button). Every number and every sample row is real (the user's own matching pool):
// no countdown, no invented discount. HR Contacts are Pro only, so the card says so plainly.

const fmt = (n: number) => n.toLocaleString("en-IN");

/** "₹499/month · under ₹17/day", or the user's own lower price ("₹212 for you"). */
function ConnectPrice({ short = false }: { short?: boolean }) {
  const q = useUpgradePrice("connect");
  if (q && q.finalRupees < q.listRupees) return <>₹{fmt(q.finalRupees)} for you{short ? "" : ` (was ₹${fmt(q.listRupees)})`}</>;
  return <>{short ? "₹499/month" : `₹499/month · ${underPerDay(499)}`}</>;
}

/** Why the price is lower (unused days, offer), or the per-day price. */
function ConnectPriceNote() {
  const q = useUpgradePrice("connect");
  const lower = q && q.finalRupees < q.listRupees;
  return (
    <p className="text-center text-xs font-bold text-emerald-300">
      {lower && q.credit
        ? `₹${q.credit.rupees} off for your ${q.credit.daysLeft} unused days: pay only the difference`
        : lower && q.offer
          ? q.offer.label
          : `That's ${underPerDay(lower ? q.finalRupees : 499)}`}
    </p>
  );
}

/** The slim banner's right side: the user's own price, why it is lower, and the button. */
function SlimPriceBox({ count }: { count: number }) {
  const { user } = useAuth();
  const q = useUpgradePrice("connect");
  const pro = useUpgradePrice("pro");
  const price = q?.finalRupees ?? 499;
  const list = q?.listRupees ?? 499;
  const lower = price < list;
  // Starter users already pay for Starter: the step up is what matters to them.
  const morePerDay = user?.plan === "pro" && pro ? Math.max(0, Math.ceil(price / 30 - pro.listRupees / PLAN_DAYS.pro)) : 0;
  return (
    <div className="flex w-full shrink-0 flex-col gap-2.5 rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-md md:w-64">
      <div className="text-center">
        <div className="text-[11px] font-medium text-purple-200">{lower ? "Your price" : "30 days of Pro"}</div>
        <div className="flex items-baseline justify-center gap-2">
          <span className="text-3xl font-black text-amber-300">₹{fmt(price)}</span>
          {lower ? <span className="text-sm text-purple-300 line-through">₹{fmt(list)}</span> : null}
        </div>
        <span className="mt-1 inline-block rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
          {morePerDay > 0 ? `Only ₹${morePerDay}/day more than Starter` : underPerDay(price)}
        </span>
        {q?.credit ? (
          <div className="mt-1.5 text-[11px] font-semibold text-emerald-300">₹{q.credit.rupees} off for your {q.credit.daysLeft} unused days</div>
        ) : q?.offer ? (
          <div className="mt-1.5 text-[11px] font-semibold text-amber-200">🎁 {q.offer.label}</div>
        ) : null}
      </div>
      <Link
        to="/dashboard/billing?plan=connect"
        className="relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-3 text-sm font-black text-gray-950 shadow-lg transition-all hover:-translate-y-px hover:from-amber-300 hover:to-amber-400 hover:shadow-amber-500/25"
      >
        <span className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/40 blur-md transition-all duration-700 group-hover:left-[120%]" />
        <Zap className="h-4 w-4 fill-gray-950" />
        Unlock all {fmt(count)}
        <ArrowRight className="h-4 w-4" />
      </Link>
      <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium text-purple-200">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
        <span>{lower ? "Instant UPI & card · 30 days · no auto-renewal" : "Instant UPI & card · cancel anytime"}</span>
      </div>
    </div>
  );
}

type Sample = { jobTitle: string; company: string };

/** Time left until midnight IST, when today's free contacts are replaced (pickDemoContacts picks per IST day). */
function msToIstMidnight(now = Date.now()) {
  const IST = 5.5 * 60 * 60 * 1000;
  const day = 24 * 60 * 60 * 1000;
  return day - ((now + IST) % day);
}

/** A real countdown: the free contacts refresh at midnight IST. Nothing "expires", so it never resets to fake urgency. */
function ResetCountdown() {
  const [left, setLeft] = useState(() => msToIstMidnight());
  useEffect(() => {
    const id = window.setInterval(() => setLeft(msToIstMidnight()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const parts: [number, string][] = [
    [Math.floor(left / 3_600_000), "hrs"],
    [Math.floor((left % 3_600_000) / 60_000), "min"],
    [Math.floor((left % 60_000) / 1000), "sec"],
  ];
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/30 bg-gradient-to-r from-amber-400/15 via-amber-400/5 to-transparent px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400/20">
          <span className="absolute inset-0 animate-ping rounded-full bg-amber-400/20" />
          <Clock className="relative h-3.5 w-3.5 text-amber-300" />
        </span>
        <span className="text-xs font-semibold leading-tight text-amber-100">Your free contacts refresh in</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {parts.map(([value, unit], i) => (
          <span key={unit} className="flex items-center gap-1">
            {i > 0 ? <span className="pb-3 text-sm font-black text-amber-300/80">:</span> : null}
            <span className="flex flex-col items-center">
              <span className="min-w-[30px] rounded-md bg-gradient-to-b from-white to-amber-50 px-1.5 py-0.5 text-center font-mono text-sm font-black tabular-nums text-violet-900 shadow-sm">
                {String(value).padStart(2, "0")}
              </span>
              <span className="mt-0.5 text-[9px] font-medium uppercase tracking-wider text-amber-200/80">{unit}</span>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function HrConnectUpsell({
  pool,
  topRole,
  samples = [],
  matchingFilters,
  compact = false,
  slim = false,
  freeCount,
}: {
  pool: HrPoolFacets;
  topRole?: string;
  // Real hiring posts from the user's matches (job title + company only; the contact stays hidden).
  samples?: Sample[];
  // How many contacts match the page's current filters on Pro (shown when a filter found no free contact).
  matchingFilters?: number;
  compact?: boolean;
  // One short strip: headline, real counts and the button. No checklist, sample rows or countdown.
  slim?: boolean;
  // How many free contacts the user can see today (slim banner: "You're seeing 3").
  freeCount?: number;
}) {
  const count = matchingFilters ?? pool.total;
  const rows = samples.filter((s) => s.jobTitle).slice(0, compact ? 2 : 3);

  if (slim) {
    const tiles = [
      { icon: <MessageCircle className="h-3.5 w-3.5 text-emerald-300" />, value: fmt(pool.onWhatsApp), label: "WhatsApp numbers" },
      { icon: <Mail className="h-3.5 w-3.5 text-sky-300" />, value: fmt(pool.emails), label: "recruiter emails" },
      { icon: <Sparkles className="h-3.5 w-3.5 text-amber-300" />, value: `+${fmt(pool.newThisWeek)}`, label: "posted this week" },
    ];
    return (
      <div className="group relative overflow-hidden rounded-2xl border border-purple-400/30 bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-800 p-5 text-white shadow-xl md:p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-purple-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-12 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative z-10 flex flex-col items-stretch justify-between gap-5 md:flex-row md:items-center">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-purple-100">
                <Lock className="h-3 w-3 text-amber-300" /> Pro
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-xs font-bold text-emerald-300 ring-1 ring-emerald-300/30">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                </span>
                Live: new contacts every day
              </span>
            </div>
            <div>
              <h2 className="text-xl font-black leading-snug tracking-tight md:text-2xl">
                {matchingFilters !== undefined ? (
                  <>
                    <span className="text-amber-300">{fmt(count)} recruiters</span> match these filters.{" "}
                    <span className="text-purple-200">You&apos;re seeing 0.</span>
                  </>
                ) : (
                  <>
                    <span className="text-amber-300">{fmt(count)} recruiters</span> are hiring for {topRole || "your roles"}.
                    {freeCount !== undefined && <span className="text-purple-200"> You&apos;re seeing {freeCount}.</span>}
                  </>
                )}
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-purple-100 md:text-sm">
                Skip the job portal queue: WhatsApp or email the person who is hiring, straight from their LinkedIn post. Includes unlimited
                auto-apply.
              </p>
              <p className="mt-1.5 inline-flex items-start gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-purple-50">
                <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>
                  <b className="text-white">Automatic sending:</b> click &quot;Message all&quot; once and your message with your resume goes to every
                  recruiter on WhatsApp and Gmail, one by one, never twice.
                </span>
              </p>
            </div>
            <div className="max-w-2xl space-y-2">
              <div className="grid grid-cols-3 gap-2">
                {tiles.map((t) => (
                  <div key={t.label} className="rounded-lg border border-white/10 bg-white/10 px-2 py-1.5 text-center">
                    <div className="flex items-center justify-center gap-1 text-lg font-black leading-tight">
                      {t.icon}
                      {t.value}
                    </div>
                    <div className="text-[10px] leading-tight text-purple-200">{t.label}</div>
                  </div>
                ))}
              </div>
              {freeCount !== undefined ? <ResetCountdown /> : null}
            </div>
          </div>
          <SlimPriceBox count={count} />
        </div>
      </div>
    );
  }

  return (
    <div className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-700 via-purple-700 to-indigo-900 p-[1px] shadow-2xl shadow-purple-900/30">
      <div className="relative overflow-hidden rounded-[calc(1.5rem-1px)] bg-gradient-to-br from-violet-700 via-purple-800 to-indigo-950 p-5 text-left text-white md:p-7">
        {/* Soft light blobs and a faint grid */}
        <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-fuchsia-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-indigo-400/20 blur-3xl" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "18px 18px" }}
        />

        <div className={`relative z-10 grid gap-6 ${compact ? "" : "lg:grid-cols-[1.25fr_1fr] lg:items-center"}`}>
          {/* Left: the pitch */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-1 text-[11px] font-bold tracking-wide text-emerald-300 ring-1 ring-emerald-300/30">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                {fmt(pool.newThisWeek)} new this week
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-purple-100 ring-1 ring-white/15">
                <Lock className="h-3 w-3" /> Pro
              </span>
            </div>

            <h2 className="text-2xl font-black leading-tight tracking-tight md:text-3xl">
              {matchingFilters !== undefined ? "Unlock " : "Message "}
              <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-orange-300 bg-clip-text text-transparent">
                {fmt(count)} recruiters
              </span>{" "}
              {matchingFilters !== undefined ? "matching these filters" : `hiring for ${topRole || "your roles"}`}
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-purple-100/90">
              Their direct WhatsApp numbers and emails, shared in real LinkedIn hiring posts. Skip the job portal queue and
              reach the person who is hiring.
            </p>

            {!compact && (
              <ul className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                {[
                  "The full list, not 3 a day",
                  "WhatsApp-checked numbers & emails",
                  "New recruiters emailed every morning",
                  "Everything in Starter: unlimited auto-apply",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2 text-[13px] font-medium text-purple-50">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-300 to-emerald-500 shadow-sm shadow-emerald-900/40">
                      <Check className="h-3 w-3 text-emerald-950" strokeWidth={3} />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Right: real numbers, a peek at real posts (contact hidden), the button */}
          <div className="space-y-3 rounded-2xl bg-white/[0.07] p-4 ring-1 ring-white/15 backdrop-blur-md">
            <div className="grid grid-cols-3 gap-2">
              {[
                { icon: Sparkles, value: pool.total, label: "Match you" },
                { icon: MessageCircle, value: pool.onWhatsApp, label: "On WhatsApp" },
                { icon: Mail, value: pool.emails, label: "Emails" },
              ].map(({ icon: Icon, value, label }) => (
                <div key={label} className="rounded-xl bg-white/[0.06] px-2 py-2.5 text-center ring-1 ring-white/10">
                  <Icon className="mx-auto h-4 w-4 text-purple-200" />
                  <div className="mt-1 text-xl font-black leading-none text-white">{fmt(value)}</div>
                  <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-purple-200/80">{label}</div>
                </div>
              ))}
            </div>

            <ResetCountdown />

            {rows.length > 0 && (
              <div className="space-y-1.5">
                {rows.map((s, i) => (
                  <div key={`${s.jobTitle}-${i}`} className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-gray-900 shadow-sm">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-700">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold">{s.jobTitle}</div>
                      <div className="truncate text-[11px] text-gray-500">{s.company || "Hiring now"}</div>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-gray-100 px-2 py-1 font-mono text-[10px] text-gray-500">
                      <Lock className="h-3 w-3" /> +91 •••••
                    </span>
                  </div>
                ))}
              </div>
            )}

            <Link
              to="/dashboard/billing?plan=connect"
              className="relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-3 text-sm font-black text-violet-950 shadow-lg shadow-amber-500/30 transition hover:brightness-105"
            >
              <span className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/40 blur-md transition-all duration-700 group-hover:left-[120%]" />
              <Zap className="h-4 w-4 fill-violet-950" />
              Unlock all {fmt(count)} · <ConnectPrice short />
              <ArrowRight className="h-4 w-4" />
            </Link>
            <ConnectPriceNote />
            <div className="flex items-center justify-center gap-3 text-[10px] text-purple-200">
              <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> Instant UPI & card</span>
              <span className="inline-flex items-center gap-1"><BadgeCheck className="h-3 w-3" /> Real recruiters only</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
