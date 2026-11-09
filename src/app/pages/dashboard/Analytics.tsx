import { useState } from "react";
import { Link } from "react-router";
import { ArrowRight, BarChart3, CheckCircle2, Layers, PieChart, RefreshCw, Target, XCircle } from "lucide-react";
import { useDashboardSummary } from "../../hooks/useDashboardSummary";
import { LoadingPanel } from "../../components/LoadingPanel";

// Analytics: stat tiles, a 7-day column chart and a donut of where applications ended up.
// Each status keeps its own colour wherever it appears (tiles, donut, legend); values are always written next to it.

type Slice = { key: string; label: string; value: number; color: string };

function Donut({ slices }: { slices: Slice[] }) {
  const [active, setActive] = useState<string | null>(null);
  const total = slices.reduce((n, s) => n + s.value, 0);
  const size = 168;
  const stroke = 22;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = total > 0 && slices.filter((s) => s.value > 0).length > 1 ? 2 : 0; // 2px gap between segments
  let offset = 0;
  const shown = slices.find((s) => s.key === active);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={`Applications by status, ${total} in total`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F1F2F4" strokeWidth={stroke} />
          {total > 0 &&
            slices.map((s) => {
              if (!s.value) return null;
              const len = (s.value / total) * c;
              const dash = Math.max(0, len - gap);
              const el = (
                <circle
                  key={s.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={active === s.key ? stroke + 4 : stroke}
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                  opacity={active && active !== s.key ? 0.35 : 1}
                  onMouseEnter={() => setActive(s.key)}
                  onMouseLeave={() => setActive(null)}
                  className="cursor-pointer transition-all duration-150"
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <div className="text-2xl font-extrabold tabular-nums text-gray-900">{shown ? shown.value : total}</div>
          <div className="text-[11px] font-semibold text-gray-500">{shown ? shown.label : "applications"}</div>
          {shown && total > 0 ? <div className="text-[11px] font-bold tabular-nums text-gray-700">{Math.round((shown.value / total) * 100)}%</div> : null}
        </div>
      </div>
      <ul className="w-full space-y-1.5">
        {slices.map((s) => (
          <li
            key={s.key}
            onMouseEnter={() => setActive(s.key)}
            onMouseLeave={() => setActive(null)}
            className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${active === s.key ? "bg-gray-50" : ""}`}
          >
            <span className="flex items-center gap-2 text-gray-700">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="tabular-nums">
              <span className="font-bold text-gray-900">{s.value}</span>
              <span className="ml-1.5 text-gray-400">{total ? `${Math.round((s.value / total) * 100)}%` : "0%"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Columns({ rows }: { rows: Array<{ key: string; label: string; value: number }> }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((n, r) => n + r.value, 0);
  return (
    <div>
      <div className="mb-2 text-xs text-gray-500">
        <span className="text-xl font-extrabold tabular-nums text-gray-900">{total}</span> jobs this week
      </div>
      <div className="flex h-44 items-end gap-2 border-b border-gray-200 pb-0">
        {rows.map((r) => (
          <div key={r.key} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            {/* tooltip */}
            <div className="pointer-events-none absolute -top-1 z-10 -translate-y-full whitespace-nowrap rounded-lg bg-gray-900 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
              {r.label}: {r.value} job{r.value === 1 ? "" : "s"}
            </div>
            {r.value > 0 ? <span className="mb-1 text-[10px] font-bold tabular-nums text-gray-600">{r.value}</span> : null}
            <div
              className="w-full max-w-[38px] rounded-t-[4px] bg-[#6047f5] transition-colors group-hover:bg-[#4932cf]"
              style={{ height: r.value ? `${Math.max(4, (r.value / max) * 100)}%` : "2px", opacity: r.value ? 1 : 0.25 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2">
        {rows.map((r) => (
          <div key={r.key} className="flex-1 text-center text-[10px] font-medium text-gray-500">
            {r.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Analytics() {
  const { summary, loading, loaded, error, refresh } = useDashboardSummary();
  const a = summary.applications;
  const slices: Slice[] = [
    { key: "submitted", label: "Submitted", value: a.submitted, color: "#059669" },
    { key: "skipped", label: "Skipped", value: a.skipped, color: "#D97706" },
    { key: "failed", label: "Failed", value: a.failed, color: "#E11D48" },
    { key: "active", label: "In progress", value: summary.jobs.active, color: "#2563EB" },
    { key: "cancelled", label: "Cancelled", value: summary.jobs.cancelled, color: "#9CA3AF" },
  ];
  const tiles = [
    { label: "Total jobs", value: String(summary.jobs.total), icon: Layers, tone: "text-purple-700 bg-purple-50" },
    { label: "Submitted", value: String(a.submitted), icon: CheckCircle2, tone: "text-emerald-700 bg-emerald-50" },
    { label: "Failed", value: String(a.failed), icon: XCircle, tone: "text-rose-700 bg-rose-50" },
    { label: "Success rate", value: `${summary.metrics.responseRate}%`, icon: Target, tone: "text-indigo-700 bg-indigo-50" },
    { label: "Completion", value: `${summary.metrics.completionRate}%`, icon: PieChart, tone: "text-sky-700 bg-sky-50" },
  ];
  const empty = summary.jobs.total === 0 && a.submitted + a.failed + a.skipped === 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold leading-tight text-gray-900">Analytics</h1>
          <p className="mt-0.5 text-xs text-gray-500">How your auto-apply runs are doing.</p>
        </div>
        <button
          onClick={() => void refresh()}
          className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {!loaded ? (
        <LoadingPanel what="your analytics" detail="Counting your applications and jobs." error={error} onRetry={() => void refresh()} shape="cards" />
      ) : (
        <>
          {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div> : null}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {tiles.map((t) => (
              <div key={t.label} className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-gray-500">{t.label}</span>
                  <span className={`grid h-7 w-7 place-items-center rounded-lg ${t.tone}`}>
                    <t.icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-2 text-2xl font-extrabold tabular-nums text-gray-900">{t.value}</div>
              </div>
            ))}
          </div>

          {empty ? (
            <div className="rounded-2xl border border-dashed border-purple-200 bg-purple-50/40 px-6 py-8 text-center">
              <BarChart3 className="mx-auto h-8 w-8 text-purple-300" />
              <h2 className="mt-2 text-sm font-bold text-gray-900">No applications yet</h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-gray-600">Start an auto-apply run on LinkedIn, Naukri or Indeed and your charts fill in here.</p>
              <Link to="/dashboard/jobs/linkedin" className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#6047f5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4932cf]">
                Start auto apply <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : null}

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs">
              <h2 className="mb-4 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-900">
                <BarChart3 className="h-4 w-4 text-purple-600" />
                Jobs created, last 7 days
              </h2>
              {summary.activityByDay.length === 0 ? <div className="py-10 text-center text-xs text-gray-400">No activity yet.</div> : <Columns rows={summary.activityByDay} />}
            </div>

            <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs">
              <h2 className="mb-4 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-900">
                <PieChart className="h-4 w-4 text-purple-600" />
                Where applications ended up
              </h2>
              <Donut slices={slices} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
              <div className="mb-1 font-bold">Get more submitted</div>
              Keep job titles specific and add the skills from your CV so more jobs match. Answer saved screening questions once and every run reuses them.
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
              <div className="mb-1 font-bold">Fewer failed or skipped</div>
              Most failures are questions the extension couldn't answer. Open the bell icon to answer them, and they won't stop the next run.
            </div>
          </div>
        </>
      )}
    </div>
  );
}
