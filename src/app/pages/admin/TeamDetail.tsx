import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ArrowLeft, KeyRound, Loader2, Pause, Play, RefreshCw, Search } from 'lucide-react';
import { AppLoader } from '../../components/AppLoader';

// Admin > Teams > team: everything about one agency: owner, plan, candidates with their applications, saved
// job site logins (count only), payments and recent activity. Plan actions: +30 days, pause/resume, size.

type Candidate = {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  plan: string;
  planExpiresAt: string | null;
  status: 'active' | 'paused';
  consent: boolean;
  hasResume: boolean;
  targetRoles: string;
  city: string;
  dailyCap: number;
  savedLogins: number;
  assignedTo: { id: string; name: string } | null;
  applied: { today: number; week: number; total: number; skipped: number; failed: number; lastAppliedAt: string | null };
  addedAt: string;
};
type Detail = {
  team: {
    id: string;
    name: string;
    brandName: string;
    status: 'active' | 'paused';
    free: boolean;
    planExpiresAt: string | null;
    candidateLimit: number;
    dailyApplyCap: number;
    whiteLabel: boolean;
    contactEmail: string;
    contactPhone: string;
    website: string;
    note: string;
    createdAt: string;
    owner: { id: string; name: string; email: string; phone: string | null; plan: string; createdAt: string };
  };
  totals: { candidates: number; active: number; appliedToday: number; appliedWeek: number; appliedTotal: number; skipped: number; failed: number; withLogins: number };
  candidates: Candidate[];
  seats: { total: number; used: number };
  staff: Array<{
    id: string;
    name: string;
    email: string;
    role: 'manager' | 'recruiter';
    status: 'invited' | 'active';
    since: string;
    assigned: number;
    applied: { today: number; week: number; total: number };
  }>;
  unassigned: number;
  activity: Array<{ action: string; createdAt: string; targetId: string | null }>;
  payments: Array<{ at: string; paymentId: string | null; plan?: string; finalRupees?: number; created?: boolean }>;
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const ACTION_LABEL: Record<string, string> = {
  'team.candidate_added': 'Candidate added',
  'team.candidate_linked': 'Existing account linked',
  'team.candidate_join_requested': 'Join request sent to an existing account',
  'team.candidate_added_existing': 'Existing account added (agency confirmed)',
  'team.candidate_left_by_link': 'Candidate left via the email link',
  'team.candidate_updated': 'Candidate edited',
  'team.candidate_login_reset': 'Login details sent',
  'team.candidate_login_link_created': 'Private-window login opened',
  'team.job_login_save': 'Job site login saved',
  'team.job_login_remove': 'Job site login removed',
  'team.job_login_reveal': 'Job site password shown',
  'team.started_free': 'Started free',
  'team.member_invited': 'Staff invited',
  'team.member_created_login': 'Staff login created',
  'team.member_joined': 'Staff joined',
  'team.member_removed': 'Staff removed',
  'team.member_role_changed': 'Staff role changed',
  'team.member_password_reset': 'Staff login details reset',
  'team.candidates_assigned': 'Candidates assigned',
  'team.candidate_removed': 'Candidate removed from team',
  'team.member_updated': 'Staff details edited',
  'admin.team_created': 'Team created by admin',
  'admin.team_updated': 'Plan changed by admin',
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...init });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(body?.message || 'Request failed');
  return body.data as T;
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{label}</div>
      <div className="mt-0.5 text-2xl font-bold tabular-nums text-gray-900">{value}</div>
      {sub && <div className="text-xs text-gray-500">{sub}</div>}
    </div>
  );
}

export default function AdminTeamDetail() {
  const { id = '' } = useParams();
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      setD(await api<Detail>(`/api/admin/teams/${encodeURIComponent(id)}`));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the team');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    try {
      await api(`/api/admin/teams/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) });
      toast.success(done);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update');
    } finally {
      setBusy(false);
    }
  };

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (d?.candidates || []).filter((c) => !needle || [c.name, c.email, c.phone || '', c.targetRoles, c.city].some((v) => v.toLowerCase().includes(needle)));
  }, [d, q]);

  if (error) {
    return (
      <div className="space-y-4">
        <Link to="/admin/teams" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft className="h-4 w-4" /> Teams
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      </div>
    );
  }
  if (!d) return <AppLoader />;
  const t = d.team;
  const planLabel = t.free ? 'Free agency plan' : `Team ${t.candidateLimit}`;

  return (
    <div className="space-y-6">
      <Link to="/admin/teams" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
        <ArrowLeft className="h-4 w-4" /> Teams
      </Link>

      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-5 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">{t.name}</h1>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${t.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
              {t.status === 'active' ? 'Active' : 'Paused'}
            </span>
            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">{planLabel}</span>
            {t.whiteLabel && t.brandName ? <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">Brand: {t.brandName}</span> : null}
          </div>
          <div className="mt-1 text-sm text-gray-600">
            Owner <b>{t.owner.name}</b> · {t.owner.email}
            {t.owner.phone ? ` · ${t.owner.phone}` : ''} · own plan {t.owner.plan}
          </div>
          <div className="mt-0.5 text-xs text-gray-500">
            Created {fmt(t.createdAt)} · plan until {t.free ? 'no end date (free)' : fmt(t.planExpiresAt)} · default {t.dailyApplyCap} applies/candidate/day
            {t.contactEmail ? ` · ${t.contactEmail}` : ''}
            {t.website ? ` · ${t.website}` : ''}
          </div>
          {t.note && <div className="mt-1 text-xs text-gray-500">Note: {t.note}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void patch({ extendDays: 30 }, 'Extended by 30 days')} disabled={busy} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50">
            +30 days
          </button>
          <button
            onClick={() => void patch({ status: t.status === 'active' ? 'paused' : 'active' }, t.status === 'active' ? 'Team paused' : 'Team resumed')}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
          >
            {t.status === 'active' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {t.status === 'active' ? 'Pause' : 'Resume'}
          </button>
          {[50, 150, 300].map((n) => (
            <button
              key={n}
              onClick={() => void patch({ candidateLimit: Math.max(n, d.totals.candidates) }, `Limit set to ${n}`)}
              disabled={busy || t.candidateLimit === n}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-40"
            >
              {n}
            </button>
          ))}
          <button onClick={() => void load()} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Refresh">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat label="Candidates" value={`${d.totals.candidates}/${t.candidateLimit}`} sub={`${d.totals.active} active`} />
        <Stat label="Today" value={d.totals.appliedToday} sub="applied" />
        <Stat label="7 days" value={d.totals.appliedWeek} sub="applied" />
        <Stat label="All time" value={d.totals.appliedTotal} sub="applied" />
        <Stat label="Skipped" value={d.totals.skipped} />
        <Stat label="Failed" value={d.totals.failed} />
        <Stat label="With logins" value={d.totals.withLogins} sub="job site logins saved" />
        <Stat label="Payments" value={d.payments.length} sub={`₹${d.payments.reduce((n, p) => n + Number(p.finalRupees || 0), 0).toLocaleString('en-IN')}`} />
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900">Staff</h2>
          <span className="text-sm text-gray-600">
            {d.seats.used} of {d.seats.total} seats used (owner counts) · {d.unassigned} candidates unassigned
          </span>
        </div>
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50 text-left text-xs uppercase tracking-wider text-gray-500">
                <th className="px-4 py-3">Person</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Candidates</th>
                <th className="px-4 py-3 text-right">Today</th>
                <th className="px-4 py-3 text-right">7 days</th>
                <th className="px-4 py-3 text-right">Applied</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              <tr className="border-b border-gray-50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-gray-900">{d.team.owner.name}</div>
                  <div className="text-xs text-gray-500">{d.team.owner.email}</div>
                </td>
                <td className="px-4 py-3 text-xs font-semibold text-purple-800">Owner</td>
                <td className="px-4 py-3 text-xs text-gray-500">Since {fmt(d.team.createdAt)}</td>
                <td colSpan={4} />
              </tr>
              {d.staff.map((m) => (
                <tr key={m.id} className="border-b border-gray-50 last:border-0">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-gray-900">{m.name || m.email.split('@')[0]}</div>
                    <div className="text-xs text-gray-500">{m.email}</div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold capitalize">{m.role}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${m.status === 'active' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                      {m.status === 'active' ? 'Active' : 'Invited'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">{m.assigned}</td>
                  <td className="px-4 py-3 text-right">{m.applied.today}</td>
                  <td className="px-4 py-3 text-right">{m.applied.week}</td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-700">{m.applied.total}</td>
                </tr>
              ))}
              {d.staff.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-4 text-center text-sm text-gray-500">No staff: the owner works alone.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900">Candidates</h2>
          <label className="relative block sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input id="admin-team-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search candidates" className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm" />
          </label>
        </div>
        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-8 text-center text-sm text-gray-500">No candidates.</div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full min-w-[1000px] text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 text-left text-xs uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Setup</th>
                  <th className="px-4 py-3 text-right">Today</th>
                  <th className="px-4 py-3 text-right">7 days</th>
                  <th className="px-4 py-3 text-right">Applied</th>
                  <th className="px-4 py-3 text-right">Skipped</th>
                  <th className="px-4 py-3 text-right">Failed</th>
                  <th className="px-4 py-3">Last applied</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {rows.map((c) => (
                  <tr key={c.id} className="border-b border-gray-50 last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">{c.name}</div>
                      <div className="text-xs text-gray-500">{c.email}{c.phone ? ` · ${c.phone}` : ''}</div>
                      <div className="max-w-[260px] truncate text-xs text-gray-400">{[c.targetRoles, c.city].filter(Boolean).join(' · ')}</div>
                      {c.assignedTo && <div className="text-[11px] font-semibold text-sky-700">→ {c.assignedTo.name}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs font-semibold uppercase text-gray-700">{c.plan}</span>
                      {c.planExpiresAt && <div className="text-[11px] text-gray-500">until {fmt(c.planExpiresAt)}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className={c.hasResume ? 'text-emerald-700' : 'text-amber-700'}>{c.hasResume ? '✓' : '✕'} CV</div>
                      <div className={c.consent ? 'text-emerald-700' : 'text-amber-700'}>{c.consent ? '✓' : '✕'} Consent</div>
                      <div className="inline-flex items-center gap-1 text-gray-600">
                        <KeyRound className="h-3 w-3" /> {c.savedLogins}/3 logins
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {c.applied.today}
                      <span className="text-gray-400">/{c.dailyCap}</span>
                    </td>
                    <td className="px-4 py-3 text-right">{c.applied.week}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">{c.applied.total}</td>
                    <td className="px-4 py-3 text-right text-gray-600">{c.applied.skipped}</td>
                    <td className="px-4 py-3 text-right text-rose-700">{c.applied.failed}</td>
                    <td className="px-4 py-3 text-gray-600">{c.applied.lastAppliedAt ? fmtTime(c.applied.lastAppliedAt) : 'Never'}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.status === 'active' ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                        {c.status === 'active' ? 'Active' : 'Paused'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="mb-3 font-bold text-gray-900">Payments</h2>
          {d.payments.length === 0 ? (
            <p className="text-sm text-gray-500">No online payments (free plan or set up by admin).</p>
          ) : (
            <ul className="divide-y divide-gray-100 text-sm">
              {d.payments.map((p, i) => (
                <li key={`${p.paymentId}-${i}`} className="flex justify-between gap-3 py-2">
                  <span>
                    {p.plan} {p.created ? '(started)' : '(renewal)'}
                    <span className="block font-mono text-[11px] text-gray-400">{p.paymentId}</span>
                  </span>
                  <span className="text-right">
                    <b>₹{Number(p.finalRupees || 0).toLocaleString('en-IN')}</b>
                    <span className="block text-xs text-gray-500">{fmtTime(p.at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="mb-3 font-bold text-gray-900">Recent activity</h2>
          {d.activity.length === 0 ? (
            <p className="text-sm text-gray-500">No activity yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100 text-sm">
              {d.activity.map((a, i) => (
                <li key={i} className="flex justify-between gap-3 py-2">
                  <span>{ACTION_LABEL[a.action] || a.action}</span>
                  <span className="text-xs text-gray-500">{fmtTime(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
