import { underPerDay } from "src/lib/per-day";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, BadgeCheck, Building2, Check, Clock, Lock, Mail, MessageCircle, ShieldCheck, Sparkles, Zap } from "lucide-react";
import type { HrPoolFacets } from "src/lib/hr-job-filters";

// Pro Connect upgrade card for HR Contacts, in the style of the dashboard promo banner (purple gradient,
// badges, ticks, one big button). Every number and every sample row is real (the user's own matching pool):
// no countdown, no invented discount. HR Contacts are Pro Connect only, so the card says so plainly.

const fmt = (n: number) => n.toLocaleString("en-IN");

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
  const parts = [Math.floor(left / 3_600_000), Math.floor((left % 3_600_000) / 60_000), Math.floor((left % 60_000) / 1000)];
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-black/20 px-3 py-2 ring-1 ring-white/10">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-purple-100">
        <Clock className="h-3.5 w-3.5 text-amber-300" /> Your free contacts refresh in
      </span>
      <span className="flex items-center gap-1 font-mono text-sm font-black tabular-nums text-white">
        {parts.map((n, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span className="text-purple-300">:</span>}
            <span className="rounded-md bg-white/10 px-1.5 py-0.5">{String(n).padStart(2, "0")}</span>
          </span>
        ))}
      </span>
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
  // How many contacts match the page's current filters on Pro Connect (shown when a filter found no free contact).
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
    return (
      <div className="group relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-700 via-purple-800 to-indigo-900 px-4 py-3.5 text-white shadow-lg shadow-purple-900/20">
        <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-fuchsia-500/25 blur-3xl" />
        <div className="relative flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 ring-1 ring-emerald-300/30">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                </span>
                {fmt(pool.newThisWeek)} recruiters posted this week
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-purple-100 ring-1 ring-white/15">
                <Lock className="h-3 w-3" /> Pro Connect
              </span>
            </div>
            <h2 className="text-base font-black leading-snug sm:text-lg">
              {matchingFilters !== undefined ? (
                <>
                  <span className="text-amber-300">{fmt(count)} recruiters</span> match these filters. You&apos;re seeing 0.
                </>
              ) : (
                <>
                  <span className="text-amber-300">{fmt(count)} recruiters</span> are hiring for {topRole || "your roles"}.
                  {freeCount !== undefined && <> You&apos;re seeing {freeCount}.</>}
                </>
              )}
            </h2>
            <p className="text-xs text-purple-100/90">
              Skip the job portal queue: WhatsApp or email the person who is hiring, straight from their LinkedIn post.
            </p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-purple-200">
              <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3 text-emerald-300" /> {fmt(pool.onWhatsApp)} WhatsApp numbers</span>
              <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3 text-sky-300" /> {fmt(pool.emails)} recruiter emails</span>
              <span className="inline-flex items-center gap-1"><Sparkles className="h-3 w-3 text-amber-300" /> + unlimited auto-apply</span>
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-stretch gap-1 md:items-center">
            <Link
              to="/dashboard/billing"
              className="relative inline-flex items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-2.5 text-sm font-black text-violet-950 shadow-lg shadow-amber-500/30 transition hover:brightness-105"
            >
              <span className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/40 blur-md transition-all duration-700 group-hover:left-[120%]" />
              <Zap className="h-4 w-4 fill-violet-950" />
              Unlock all {fmt(count)} recruiters
              <ArrowRight className="h-4 w-4" />
            </Link>
            <span className="text-center text-[10px] text-purple-200">
              ₹499/month · {underPerDay(499)} · Instant UPI
            </span>
          </div>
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
                <Lock className="h-3 w-3" /> Pro Connect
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
                  "Everything in Pro: unlimited auto-apply",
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
              to="/dashboard/billing"
              className="relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-3 text-sm font-black text-violet-950 shadow-lg shadow-amber-500/30 transition hover:brightness-105"
            >
              <span className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/40 blur-md transition-all duration-700 group-hover:left-[120%]" />
              <Zap className="h-4 w-4 fill-violet-950" />
              Unlock all {fmt(count)} · ₹499/month
              <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="text-center text-xs font-bold text-emerald-300">That&apos;s {underPerDay(499)}</p>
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
