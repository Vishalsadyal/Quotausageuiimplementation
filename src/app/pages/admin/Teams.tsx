import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Pause, Play, Plus, RefreshCw, UsersRound } from 'lucide-react';
import { AppLoader } from '../../components/AppLoader';

// Admin > Teams: open the team dashboard (/team) for an agency owner's account, set how many candidates the
// plan allows, renew it and pause it. Payment is taken by hand (Razorpay link / UPI) for now.

type Team = {
  id: string;
  name: string;
  owner: { id: string; name: string; email: string; phone: string | null };
  candidateLimit: number;
  candidates: number;
  dailyApplyCap: number;
  status: 'active' | 'paused';
  active: boolean;
  planExpiresAt: string | null;
  note: string;
  createdAt: string;
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...init });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(body?.message || 'Request failed');
  return body.data as T;
}

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const EMPTY = { ownerEmail: '', name: '', candidateLimit: '50', days: '30', note: '' };

export default function AdminTeams() {
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setTeams((await api<{ teams: Team[] }>('/api/admin/teams')).teams);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not load teams');
      setTeams([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api('/api/admin/teams', {
        method: 'POST',
        body: JSON.stringify({
          ownerEmail: form.ownerEmail,
          name: form.name,
          candidateLimit: Number(form.candidateLimit),
          days: Number(form.days),
          note: form.note,
        }),
      });
      toast.success('Team created. The owner can open it at /team after logging in.');
      setForm(EMPTY);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create team');
    } finally {
      setCreating(false);
    }
  };

  const patch = async (id: string, body: Record<string, unknown>, done: string) => {
    setBusyId(id);
    try {
      await api(`/api/admin/teams/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      toast.success(done);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update');
    } finally {
      setBusyId(null);
    }
  };

  const changeLimit = (t: Team, value: string) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n === t.candidateLimit) return;
    void patch(t.id, { candidateLimit: n }, `Limit set to ${n} candidates`);
  };

  const input = (key: keyof typeof EMPTY, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-gray-600">{label}</span>
      <input
        id={`team-${key}`}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        {...props}
      />
    </label>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <UsersRound className="w-7 h-7 text-purple-600" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Teams</h1>
          <p className="text-sm text-gray-600">Team dashboards for agencies that manage many candidates (at /team).</p>
        </div>
      </div>

      <form onSubmit={create} className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4">
        <h2 className="font-semibold text-gray-900">New team</h2>
        <p className="text-xs text-gray-500">The owner must already have an AutoApply CV account (they can sign up first). Take the payment, then create the team.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {input('ownerEmail', 'Owner email *', { type: 'email', required: true, placeholder: 'owner@agency.com' })}
          {input('name', 'Team / agency name *', { required: true, placeholder: 'Sharma Career Consultants' })}
          {input('candidateLimit', 'Candidates allowed *', { type: 'number', min: 1, max: 5000, required: true })}
          {input('days', 'Plan length (days) *', { type: 'number', min: 1, max: 400, required: true })}
        </div>
        {input('note', 'Note (only admins see this)', { placeholder: 'Team 50 · ₹5,000 paid by UPI on …' })}
        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
        >
          {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Create team
        </button>
      </form>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">All teams</h2>
          <button onClick={() => void load()} className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
        {teams === null ? (
          <AppLoader />
        ) : teams.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-8 text-center text-sm text-gray-500">No teams yet.</div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Candidates</th>
                  <th className="px-4 py-3">Plan until</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((t) => (
                  <tr key={t.id} className="border-b border-gray-50 last:border-0 align-top">
                    <td className="px-4 py-3">
                      <a href={`/admin/teams/${t.id}`} className="font-semibold text-purple-700 hover:underline">
                        {t.name}
                      </a>
                      {t.note && <div className="text-xs text-gray-500 max-w-[220px]">{t.note}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-gray-900">{t.owner.name}</div>
                      <div className="text-xs text-gray-500">{t.owner.email}</div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <div className="flex items-center gap-1">
                        {t.candidates} /
                        <input
                          id={`limit-${t.id}`}
                          aria-label="Candidates allowed"
                          type="number"
                          min={1}
                          defaultValue={t.candidateLimit}
                          onBlur={(e) => changeLimit(t, e.target.value)}
                          className="w-20 rounded border border-gray-300 px-2 py-1"
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{fmt(t.planExpiresAt)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          t.active ? 'bg-emerald-100 text-emerald-800' : t.status === 'paused' ? 'bg-gray-100 text-gray-600' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {t.active ? 'Active' : t.status === 'paused' ? 'Paused' : 'Ended'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          disabled={busyId === t.id}
                          onClick={() => void patch(t.id, { extendDays: 30 }, 'Extended by 30 days')}
                          className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-semibold hover:bg-gray-50 disabled:opacity-50"
                        >
                          +30 days
                        </button>
                        <button
                          disabled={busyId === t.id}
                          onClick={() =>
                            void patch(t.id, { status: t.status === 'active' ? 'paused' : 'active' }, t.status === 'active' ? 'Team paused' : 'Team resumed')
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-semibold hover:bg-gray-50 disabled:opacity-50"
                        >
                          {t.status === 'active' ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          {t.status === 'active' ? 'Pause' : 'Resume'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
