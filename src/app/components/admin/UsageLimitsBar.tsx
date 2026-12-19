import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BellRing, Database, Globe, HardDrive, RefreshCw, Server } from 'lucide-react';

// Neon + Vercel free-plan usage in the admin header (src/lib/usage-limits.ts). Colours step at 15 / 50 / 75 / 95 /
// 100 %. Heavy use (75 %+, or a pace that ends past 100 %, or database autoscaling) shows a warning strip under the
// bars and, when allowed, a desktop notification once per level per month. No emails.

type Meter = {
  key: 'neonCompute' | 'neonStorage' | 'vercelEdge' | 'vercelFunctions';
  label: string;
  help: string;
  estimated?: boolean;
  used: number;
  limit: number;
  unit: string;
  percent: number;
  projectedPercent: number | null;
  runsOutAt: string | null;
  periodStart: string;
  periodEnd: string;
};
type Report = { meters: Meter[]; warnings: string[]; missing: string[]; errors: string[]; checkedAt: string };

const SHORT: Record<Meter['key'], string> = { neonCompute: 'DB hours', neonStorage: 'DB space', vercelEdge: 'Site', vercelFunctions: 'Server' };
const ICON = { neonCompute: Database, neonStorage: HardDrive, vercelEdge: Globe, vercelFunctions: Server };
const LEVELS = [15, 50, 75, 95, 100];

function tone(percent: number) {
  if (percent >= 95) return { bar: 'bg-red-500', text: 'text-red-700', chip: 'bg-red-50 border-red-200' };
  if (percent >= 75) return { bar: 'bg-orange-500', text: 'text-orange-700', chip: 'bg-orange-50 border-orange-200' };
  if (percent >= 50) return { bar: 'bg-amber-400', text: 'text-amber-700', chip: 'bg-amber-50 border-amber-200' };
  return { bar: 'bg-emerald-500', text: 'text-emerald-700', chip: 'bg-white/80 border-gray-200' };
}

const fmt = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 10_000 ? `${Math.round(n / 1000)}K` : n.toLocaleString('en-IN'));
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

function usedText(m: Meter) {
  return `${m.estimated ? 'about ' : ''}${fmt(m.used)} of ${fmt(m.limit)}${m.unit ? ` ${m.unit}` : ''} (${m.estimated ? '~' : ''}${m.percent}%)`;
}
function paceText(m: Meter) {
  if (m.percent >= 100) return 'Limit reached.';
  if (m.runsOutAt) return `At this pace it runs out on ${day(m.runsOutAt)}.`;
  if (m.projectedPercent !== null) return `On pace for ${m.projectedPercent}% by ${day(m.periodEnd)}: OK.`;
  return '';
}

/** Desktop notification the first time a meter passes each level this month (remembered in this browser). */
function notifyNewLevels(meters: Meter[]) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  for (const m of meters) {
    const level = [...LEVELS].reverse().find((l) => m.percent >= l);
    if (!level || level < 50) continue;
    const key = `cp:usage-alert:${m.key}:${m.periodStart.slice(0, 7)}`;
    if (Number(localStorage.getItem(key) || 0) >= level) continue;
    localStorage.setItem(key, String(level));
    new Notification(`${m.label} at ${Math.round(m.percent)}%`, { body: `${usedText(m)}. ${paceText(m)}`, tag: key });
  }
}

export default function UsageLimitsBar() {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [notifyState, setNotifyState] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

  const load = useCallback(async (fresh = false) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/usage-limits${fresh ? '?fresh=1' : ''}`, { credentials: 'include' });
      const body = await res.json().catch(() => null);
      if (body?.success) {
        setReport(body.data);
        notifyNewLevels(body.data.meters || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    // Every 10 minutes while the admin tab is visible (the server caches for 10 minutes too).
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!report) return <div className="h-9 w-64 rounded-xl bg-white/50 animate-pulse" aria-hidden="true" />;

  const heavy = report.warnings.length > 0;
  const worst = report.meters.reduce((max, m) => Math.max(max, m.percent), 0);
  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center gap-2 overflow-x-auto rounded-xl border px-2 py-1.5 shadow-sm backdrop-blur hover:bg-white ${heavy ? 'border-orange-300 bg-orange-50/80' : 'border-white/60 bg-white/70'}`}
        title="Free-plan limits: database (Neon) and website (Vercel). Click for details."
      >
        {(heavy || worst >= 95) && <AlertTriangle className={`h-4 w-4 shrink-0 ${worst >= 95 ? 'text-red-600' : 'text-orange-500'}`} />}
        {report.meters.map((m) => {
          const t = tone(m.percent);
          const Icon = ICON[m.key];
          return (
            <span key={m.key} title={`${m.label}: ${usedText(m)}. ${paceText(m)}\n${m.help}`} className={`flex min-w-[104px] flex-1 items-center gap-1.5 rounded-lg border px-2 py-1 ${t.chip}`}>
              <Icon className="h-3.5 w-3.5 shrink-0 text-gray-500" />
              <span className="whitespace-nowrap text-[11px] font-semibold text-gray-700">{SHORT[m.key]}</span>
              <span className="relative h-1.5 min-w-[24px] flex-1 overflow-hidden rounded-full bg-gray-200">
                <span className={`absolute inset-y-0 left-0 rounded-full ${t.bar}`} style={{ width: `${Math.min(100, Math.max(2, m.percent))}%` }} />
              </span>
              <span className={`text-[11px] font-bold tabular-nums ${t.text}`}>{m.estimated ? '~' : ''}{Math.round(m.percent)}%</span>
            </span>
          );
        })}
        {report.missing.length > 0 && (
          <span className="shrink-0 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700">Add {report.missing.join(' + ')}</span>
        )}
      </button>

      {heavy && !open && (
        <button type="button" onClick={() => setOpen(true)} className="mt-1 block w-full truncate rounded-lg bg-orange-100 px-2 py-1 text-left text-[11px] font-semibold text-orange-800">
          ⚠ {report.warnings[0]}{report.warnings.length > 1 ? ` (+${report.warnings.length - 1} more)` : ''}
        </button>
      )}

      {open && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-semibold text-gray-900">Free-plan limits this month</span>
            <button type="button" onClick={() => void load(true)} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-50">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          {report.warnings.length > 0 && (
            <div className="mb-3 space-y-1 rounded-lg border border-orange-200 bg-orange-50 p-2">
              {report.warnings.map((w) => (
                <p key={w} className="text-xs font-semibold text-orange-800">⚠ {w}</p>
              ))}
            </div>
          )}

          <ul className="space-y-3">
            {report.meters.map((m) => {
              const t = tone(m.percent);
              return (
                <li key={m.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-900">{m.label}</span>
                    <span className={`font-bold ${t.text}`}>{usedText(m)}</span>
                  </div>
                  <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
                    <span className={`absolute inset-y-0 left-0 rounded-full ${t.bar}`} style={{ width: `${Math.min(100, Math.max(1, m.percent))}%` }} />
                    {[50, 75, 95].map((l) => (
                      <span key={l} className="absolute inset-y-0 w-px bg-white" style={{ left: `${l}%` }} />
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-gray-600">{paceText(m)} {m.help}</p>
                  {m.estimated && <p className="text-[11px] text-gray-400">Estimate: Neon's free plan doesn't report hours, so this is time awake (~18 h/day) x 0.25 CU.</p>}
                </li>
              );
            })}
          </ul>

          {report.missing.length > 0 && (
            <p className="mt-3 text-xs text-amber-700">Missing on Vercel: {report.missing.join(', ')}. Neon: Account settings → API keys. Vercel: Account Settings → Tokens.</p>
          )}
          {report.errors.map((e) => (
            <p key={e} className="mt-1 text-xs text-red-600">{e}</p>
          ))}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2">
            <span className="text-[11px] text-gray-500">Alerts show here at 75 % or a pace past 100 %; desktop alerts at 50 / 75 / 95 / 100 %.</span>
            {notifyState === 'default' && (
              <button
                type="button"
                onClick={() => void Notification.requestPermission().then((p) => { setNotifyState(p); if (p === 'granted' && report) notifyNewLevels(report.meters); })}
                className="flex items-center gap-1 rounded-lg bg-purple-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-purple-700"
              >
                <BellRing className="h-3.5 w-3.5" /> Also show desktop alerts
              </button>
            )}
            {notifyState === 'granted' && <span className="text-[11px] font-semibold text-emerald-700">Desktop alerts on</span>}
          </div>
          <p className="mt-1 text-[11px] text-gray-400">Checked {new Date(report.checkedAt).toLocaleTimeString('en-IN')} · updates every 10 min</p>
        </div>
      )}
    </div>
  );
}
