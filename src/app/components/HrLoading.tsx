import { useEffect, useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";

// HR Contacts while recruiters load: grey cards in the shape of the real ones, and what is being done.

/** Placeholder contact cards, each a little fainter than the one before. */
export function ContactSkeletons({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-2xl border border-gray-200 bg-white p-4" style={{ opacity: Math.max(0.35, 1 - i * 0.13) }}>
          <div className="motion-safe:animate-pulse" style={{ animationDelay: `${i * 140}ms` }}>
            <div className="flex justify-between gap-6">
              <div className="h-4 w-2/5 rounded-full bg-gray-200" />
              <div className="h-3 w-16 rounded-full bg-gray-100" />
            </div>
            <div className="mt-2.5 h-3 w-1/4 rounded-full bg-gray-100" />
            <div className="mt-4 flex items-center gap-2">
              <div className="h-5 w-5 rounded-full bg-emerald-100" />
              <div className="h-3.5 w-36 rounded-full bg-gray-200" />
              <div className="h-4 w-20 rounded-full bg-emerald-50" />
            </div>
            <div className="mt-4 h-3 w-full rounded-full bg-gray-100" />
            <div className="mt-2 h-3 w-4/5 rounded-full bg-gray-100" />
            <div className="mt-4 flex gap-2">
              <div className="h-8 w-24 rounded-xl bg-emerald-100" />
              <div className="h-8 w-16 rounded-xl bg-gray-100" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

const STEPS = ["Reading the latest hiring posts", "Matching recruiters to your roles", "Putting the best matches first"];

/** First load of the page. */
export function HrLoading() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1600);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="space-y-4">
      <div role="status" className="flex items-center gap-4 rounded-2xl border border-emerald-200/70 bg-gradient-to-b from-emerald-50/80 to-white p-5">
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-emerald-300/60 motion-safe:animate-ping" />
          <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
            <MessageCircle className="h-5 w-5" />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold tracking-tight text-gray-900">Finding recruiters who are hiring</p>
          <p className="mt-0.5 text-sm text-gray-600">{STEPS[step]}…</p>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {STEPS.map((label, i) => (
              <span key={label} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${i <= step ? "bg-emerald-500" : "bg-emerald-100"}`} />
            ))}
          </div>
        </div>
      </div>
      <ContactSkeletons count={6} />
    </div>
  );
}

/** "Load more" under today's contacts, with how much of the day's limit is used. */
export function LoadMoreContacts({ next, available, viewed, limit, matching, busy, onClick }: { next: number; available: number; viewed: number; limit: number; matching: string; busy: boolean; onClick: () => void }) {
  return (
    <div className="space-y-3">
      {busy && <ContactSkeletons count={2} />}
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-emerald-200/70 bg-emerald-50/60 px-5 py-4 text-center sm:flex-row sm:justify-between sm:text-left">
        <div>
          <p className="text-sm font-bold text-gray-900">
            {available.toLocaleString("en-IN")} more recruiter{available === 1 ? "" : "s"} {matching}
          </p>
          <div className="mt-2 flex items-center gap-2.5 text-[11px] text-gray-600">
            <span className="h-1.5 w-32 overflow-hidden rounded-full bg-emerald-100" aria-hidden="true">
              <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, (viewed / Math.max(1, limit)) * 100)}%` }} />
            </span>
            {viewed} of {limit} opened today
          </div>
        </div>
        <button
          type="button"
          onClick={onClick}
          disabled={busy}
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 disabled:opacity-70"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {busy ? "Finding recruiters…" : `Show ${next} more`}
        </button>
      </div>
    </div>
  );
}
