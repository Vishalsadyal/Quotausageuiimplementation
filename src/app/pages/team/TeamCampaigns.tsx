import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { isUserActive } from 'src/lib/user-activity';
import { Plus, Rocket } from 'lucide-react';
import { fmtDate, teamApi } from './teamApi';
import { AppLoader } from '../../components/AppLoader';
import { CampaignStatusBadge, PlatformLogos } from './campaignUi';

// Team > Campaigns: every campaign with its status and confirmed progress. Tabs: Active / Paused / Completed / All.

type Row = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  candidates: number;
  platforms: string[];
  target: number;
  submitted: number;
  skipped: number;
  failed: number;
};

const TABS = [
  { key: 'active', label: 'Active', match: (s: string) => ['running', 'pausing', 'stopping', 'ready', 'draft'].includes(s) },
  { key: 'paused', label: 'Paused', match: (s: string) => s === 'paused' },
  { key: 'done', label: 'Completed', match: (s: string) => ['completed', 'completed_with_errors', 'cancelled', 'failed'].includes(s) },
  { key: 'all', label: 'All', match: () => true },
] as const;

export default function TeamCampaigns() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('active');

  const lastLoadAt = useRef(0);
  const load = useCallback(async () => {
    lastLoadAt.current = Date.now();
    try {
      const r = await teamApi<{ campaigns: Row[] }>('/api/team/campaigns');
      setRows(r.campaigns);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load campaigns');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const POLL_INTERVAL_MS = 45000;
    // Only while someone is using the page: an agency PC left on overnight kept the database awake.
    const poll = () => {
      if (isUserActive()) {
        void load();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoadAt.current >= 30000) {
        void load();
      }
    };

    const t = window.setInterval(poll, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [load]);

  const shown = useMemo(() => (rows || []).filter((r) => TABS.find((t) => t.key === tab)!.match(r.status)), [rows, tab]);
  if (error) return <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>;
  if (!rows) return <AppLoader />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">Campaigns</h1>
          <p className="text-sm text-gray-600">Run applications for many candidates and platforms at once, each with its own target.</p>
        </div>
        <Link to="/team/campaigns/new" className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800">
          <Plus className="h-4 w-4" /> New campaign
        </Link>
      </div>

      <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-xs">
        {TABS.map((t) => {
          const n = rows.filter((r) => t.match(r.status)).length;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold ${tab === t.key ? 'bg-emerald-700 text-white shadow' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              {t.label}
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${tab === t.key ? 'bg-white/20' : 'bg-gray-100 text-gray-600'}`}>{n}</span>
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
          <Rocket className="mx-auto h-8 w-8 text-gray-300" />
          <p className="mt-2 text-sm text-gray-500">{rows.length ? 'No campaigns here.' : 'No campaigns yet. Start one to apply for several candidates at once.'}</p>
          {!rows.length && (
            <Link to="/team/campaigns/new" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
              <Plus className="h-4 w-4" /> New campaign
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => {
            const pct = c.target ? Math.round((c.submitted / c.target) * 100) : 0;
            return (
              <Link key={c.id} to={`/team/campaigns/${c.id}`} className="group rounded-2xl border border-gray-200 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-gray-900 group-hover:text-emerald-800">{c.name}</div>
                    <div className="text-xs text-gray-500">
                      {c.candidates} candidate{c.candidates === 1 ? '' : 's'} · {c.startedAt ? `started ${fmtDate(c.startedAt)}` : `created ${fmtDate(c.createdAt)}`}
                    </div>
                  </div>
                  <CampaignStatusBadge status={c.status} />
                </div>
                <div className="mt-3 flex items-end justify-between">
                  <div className="text-2xl font-extrabold tabular-nums text-gray-900">
                    {c.submitted}
                    <span className="text-sm font-semibold text-gray-400">/{c.target}</span>
                  </div>
                  <PlatformLogos platforms={c.platforms} />
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <div className="mt-2 flex gap-3 text-[11px] text-gray-500">
                  <span>{pct}% done</span>
                  <span>{c.skipped} skipped</span>
                  <span>{c.failed} failed</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
