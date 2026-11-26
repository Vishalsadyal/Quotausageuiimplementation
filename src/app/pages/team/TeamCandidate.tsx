import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ArrowLeft, Copy, ExternalLink, KeyRound, Loader2, MessageCircle, Pause, Play } from 'lucide-react';
import { fmtDate, teamApi, useTeam } from './teamApi';
import { JobSiteLogins } from './JobSiteLogins';
import { NaukriProfileCard } from './NaukriProfileCard';
import { CandidateCvFile } from './CandidateCvFile';
import { CandidateLoginButton } from './teamExtension';
import { Avatar, Pager } from './ui';
import { AppLoader } from '../../components/AppLoader';

// Team > Candidate: details the agency can edit, consent, pause / resume, daily limit, login details for the
// candidate, and their applications.

type Candidate = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  targetRoles: string;
  city: string;
  experienceYears: string;
  status: 'active' | 'paused';
  consent: boolean;
  consentAt: string | null;
  note: string;
  hasResume: boolean;
  resumeFileName: string | null;
  dailyApplyCap: number | null;
  teamDailyApplyCap: number;
  /** Free agency plan: the candidate's own 3 applications a day (no Team Pro, limit not editable). */
  freePlan?: boolean;
  assignedMemberId?: string | null;
  createdAt: string;
  applied: { today: number; week: number; total: number; lastAppliedAt: string | null };
};
type Application = {
  id: string;
  title: string | null;
  company: string | null;
  status: 'submitted' | 'skipped' | 'failed';
  submittedAt: string;
  provider: string | null;
  jobUrl: string | null;
};
type AppFilter = 'submitted' | 'skipped' | 'failed' | 'all';
type AppCounts = Record<AppFilter, number>;
const APP_TABS: Array<{ key: AppFilter; label: string }> = [
  { key: 'submitted', label: 'Applied' },
  { key: 'skipped', label: 'Skipped' },
  { key: 'failed', label: 'Failed' },
  { key: 'all', label: 'All' },
];
type LoginDetails = { email: string; password: string; loginUrl: string; message: string; whatsappUrl: string | null };

const STATUS_STYLE: Record<Application['status'], string> = {
  submitted: 'bg-emerald-100 text-emerald-800',
  skipped: 'bg-gray-100 text-gray-600',
  failed: 'bg-rose-100 text-rose-700',
};
const STATUS_LABEL: Record<Application['status'], string> = { submitted: 'Applied', skipped: 'Skipped', failed: 'Failed' };
const PROVIDER_LABEL: Record<string, string> = { linkedin: 'LinkedIn', naukri: 'Naukri', indeed: 'Indeed', upwork: 'Upwork' };

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied');
  } catch {
    toast.error('Could not copy. Select the text and copy it.');
  }
}

export default function TeamCandidate() {
  const { id = '' } = useParams();
  const { data: team, reload } = useTeam();
  const staff = team.viewer?.role !== 'recruiter' ? team.members ?? [] : [];
  const [c, setC] = useState<Candidate | null>(null);
  const [apps, setApps] = useState<Application[]>([]);
  // Applications are shown 20 at a time, one result type at a time (Applied by default).
  const [appStatus, setAppStatus] = useState<AppFilter>('submitted');
  const [appPage, setAppPage] = useState(1);
  const [appInfo, setAppInfo] = useState<{ counts: AppCounts; totalPages: number }>({ counts: { submitted: 0, skipped: 0, failed: 0, all: 0 }, totalPages: 1 });
  const [appsLoading, setAppsLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ targetRoles: '', city: '', experienceYears: '', note: '', dailyApplyCap: '' });
  const [saving, setSaving] = useState(false);
  const [login, setLogin] = useState<LoginDetails | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [confirmLogin, setConfirmLogin] = useState(false);

  const load = useCallback(async () => {
    setAppsLoading(true);
    try {
      const res = await teamApi<{
        candidate: Candidate;
        applications: Application[];
        appCounts: AppCounts;
        appPage: { totalPages: number };
      }>(`/api/team/candidates/${encodeURIComponent(id)}?status=${appStatus}&page=${appPage}`);
      setC(res.candidate);
      setApps(res.applications);
      setAppInfo({ counts: res.appCounts, totalPages: res.appPage.totalPages });
      setForm({
        targetRoles: res.candidate.targetRoles,
        city: res.candidate.city,
        experienceYears: res.candidate.experienceYears,
        note: res.candidate.note,
        dailyApplyCap: res.candidate.dailyApplyCap ? String(res.candidate.dailyApplyCap) : '',
      });
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load this candidate');
    } finally {
      setAppsLoading(false);
    }
  }, [id, appStatus, appPage]);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (body: Record<string, unknown>, done: string) => {
    setSaving(true);
    try {
      await teamApi(`/api/team/candidates/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) });
      toast.success(done);
      await Promise.all([load(), reload()]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const saveDetails = () => {
    const cap = form.dailyApplyCap.trim();
    if (cap && !(Number(cap) >= 1 && Number(cap) <= 50)) {
      toast.error('Daily limit must be between 1 and 50, or empty for the team default.');
      return;
    }
    void update(
      {
        targetRoles: form.targetRoles,
        city: form.city,
        experienceYears: form.experienceYears,
        note: form.note,
        dailyApplyCap: cap ? Math.round(Number(cap)) : null,
      },
      'Details saved',
    );
  };

  const makeLogin = async () => {
    setLoginBusy(true);
    try {
      setLogin(await teamApi<LoginDetails>(`/api/team/candidates/${encodeURIComponent(id)}/login`, { method: 'POST' }));
      setConfirmLogin(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not create login details');
    } finally {
      setLoginBusy(false);
    }
  };

  if (error) {
    return (
      <div className="space-y-4">
        <Link to="/team/candidates" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft className="w-4 h-4" /> Candidates
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">{error}</div>
      </div>
    );
  }
  if (!c) return <AppLoader />;

  const cap = c.freePlan ? c.teamDailyApplyCap : c.dailyApplyCap ?? c.teamDailyApplyCap;
  const field = (key: keyof typeof form, label: string, placeholder = '') => (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-gray-600">{label}</span>
      <input
        id={`cand-${key}`}
        value={form[key]}
        placeholder={placeholder}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
      />
    </label>
  );

  return (
    <div className="space-y-6">
      <Link to="/team/candidates" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
        <ArrowLeft className="w-4 h-4" /> Candidates
      </Link>

      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-gray-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] md:flex-row md:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={c.name} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold text-gray-900">{c.name}</h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  c.status === 'active' ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-600'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${c.status === 'active' ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                {c.status === 'active' ? 'Active' : 'Paused'}
              </span>
            </div>
            <div className="break-all text-sm text-gray-600">
              {c.email}
              {c.phone ? ` · ${c.phone}` : ''}
            </div>
            <div className="mt-1 text-xs text-gray-500">
              {[c.targetRoles, c.city, c.experienceYears ? `${c.experienceYears} yrs` : ''].filter(Boolean).join(' · ') || 'No target roles yet'} · Added {fmtDate(c.createdAt)}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={saving}
            onClick={() => void update({ status: c.status === 'active' ? 'paused' : 'active' }, c.status === 'active' ? 'Candidate paused' : 'Candidate resumed')}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {c.status === 'active' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {c.status === 'active' ? 'Pause' : 'Resume'}
          </button>
          {staff.length > 0 && (
            <select
              id="candidate-assigned"
              aria-label="Assigned to"
              title="Staff member who works on this candidate"
              disabled={saving}
              value={c.assignedMemberId || ''}
              onChange={(e) => {
                const v = e.target.value || null;
                void update({ assignedMemberId: v }, v ? `Assigned to ${staff.find((s) => s.id === v)?.name || 'them'}` : 'Unassigned');
              }}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700"
            >
              <option value="">Unassigned</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.role})
                </option>
              ))}
            </select>
          )}
          <CandidateLoginButton
            candidateId={c.id}
            name={c.name}
            notReady={[!c.hasResume && 'CV', !c.targetRoles && 'Target roles', !c.consent && 'Consent'].filter(Boolean) as string[]}
          />
          <button
            onClick={() => setConfirmLogin(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <KeyRound className="w-4 h-4" /> Send login details
          </button>
        </div>
      </div>

      {confirmLogin && !login && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 space-y-3 text-sm text-amber-900">
          <p>
            This sets a new temporary password for {c.name}'s AutoApply CV account and gives you a WhatsApp message with the login details. Any
            older password stops working.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => void makeLogin()}
              disabled={loginBusy}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
            >
              {loginBusy && <Loader2 className="w-4 h-4 animate-spin" />} Create login details
            </button>
            <button onClick={() => setConfirmLogin(false)} className="rounded-lg border border-amber-300 px-3 py-1.5 font-semibold">
              Cancel
            </button>
          </div>
        </div>
      )}

      {login && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 space-y-3 text-sm">
          <div className="font-semibold text-emerald-900">Login details for {c.name}</div>
          <div className="grid sm:grid-cols-3 gap-2 font-mono text-[13px]">
            <div className="break-all">
              <span className="text-gray-500">Website </span>
              {login.loginUrl}
            </div>
            <div className="break-all">
              <span className="text-gray-500">Email </span>
              {login.email}
            </div>
            <div>
              <span className="text-gray-500">Password </span>
              <span className="select-all font-semibold">{login.password}</span>
            </div>
          </div>
          <p className="text-xs text-emerald-900/70">The password is shown only now. Send it to the candidate, then close this box.</p>
          <div className="flex flex-wrap gap-2">
            {login.whatsappUrl && (
              <a
                href={login.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1F8F4E] px-3 py-1.5 font-semibold text-white"
              >
                <MessageCircle className="w-4 h-4" /> Send on WhatsApp
              </a>
            )}
            <button onClick={() => void copy(login.message)} className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 font-semibold">
              <Copy className="w-4 h-4" /> Copy message
            </button>
            <button onClick={() => setLogin(null)} className="rounded-lg px-3 py-1.5 font-semibold text-gray-600">
              Close
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Today', `${c.applied.today} / ${cap}`],
          ['Last 7 days', String(c.applied.week)],
          ['All time', String(c.applied.total)],
          ['Status', c.status === 'active' ? 'Active' : 'Paused'],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-emerald-900/10 bg-white px-5 py-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</div>
            <div className="mt-1 text-2xl font-extrabold text-gray-900 tabular-nums">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
        <div className="rounded-xl border border-emerald-900/10 bg-white p-5 space-y-4 min-w-0">
          <h2 className="font-bold text-gray-900">Job search details</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {field('targetRoles', 'Target roles', 'Sales Executive, Business Development')}
            {field('city', 'City')}
            {field('experienceYears', 'Years of experience')}
            {c.freePlan ? (
              <div className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
                <span className="font-semibold text-gray-800">Daily limit: 3 applications.</span> On the free agency plan each candidate uses their own 3 free applications a day.{' '}
                <Link to="/team/settings#plan" className="font-semibold text-emerald-700 hover:underline">Upgrade for unlimited</Link>
              </div>
            ) : (
              field('dailyApplyCap', `Daily limit (empty = team default ${c.teamDailyApplyCap})`)
            )}
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-600">Note (only your team sees this)</span>
            <textarea
              id="cand-note"
              rows={3}
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </label>
          <button
            onClick={saveDetails}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save details
          </button>
        </div>

        <div className="rounded-xl border border-emerald-900/10 bg-white p-5 space-y-4">
          <h2 className="font-bold text-gray-900">Ready to apply?</h2>
          <ul className="space-y-2 text-sm">
            <li className={c.hasResume ? 'text-emerald-800' : 'text-amber-800'}>
              {c.hasResume ? '✓' : '•'} CV {c.hasResume ? `uploaded (${c.resumeFileName})` : 'missing: upload it on the Candidates page'}
            </li>
            <li className={c.targetRoles ? 'text-emerald-800' : 'text-amber-800'}>
              {c.targetRoles ? '✓' : '•'} Target roles {c.targetRoles ? 'set' : 'missing'}
            </li>
            <li className={c.consent ? 'text-emerald-800' : 'text-amber-800'}>
              {c.consent ? '✓' : '•'} Consent {c.consent ? `recorded ${fmtDate(c.consentAt)}` : 'not recorded'}
            </li>
          </ul>
          <label className="flex items-start gap-2 text-sm text-gray-700 border-t border-gray-100 pt-4">
            <input
              id="cand-consent"
              type="checkbox"
              checked={c.consent}
              disabled={saving}
              onChange={(e) => void update({ consent: e.target.checked }, e.target.checked ? 'Consent recorded' : 'Consent removed')}
              className="mt-0.5 h-4 w-4 accent-emerald-700"
            />
            <span>{c.name} has agreed that my agency applies for jobs on their behalf.</span>
          </label>
        </div>
      </div>

      <JobSiteLogins candidateId={c.id} candidateName={c.name} />
      <CandidateCvFile candidateId={c.id} />
      <NaukriProfileCard candidateId={c.id} hasResume={c.hasResume} />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900">Applications</h2>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Application result">
            {APP_TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={appStatus === t.key}
                onClick={() => {
                  setAppStatus(t.key);
                  setAppPage(1);
                }}
                className={`rounded-full border px-3 py-1 text-sm font-medium ${
                  appStatus === t.key ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
                }`}
              >
                {t.label} <span className="tabular-nums opacity-70">{appInfo.counts[t.key]}</span>
              </button>
            ))}
          </div>
        </div>
        {apps.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-8 text-center text-sm text-gray-500">
            {appInfo.counts.all === 0
              ? "No applications yet. They appear here as soon as jobs are applied for on this candidate's account."
              : `No ${APP_TABS.find((t) => t.key === appStatus)?.label.toLowerCase()} applications.`}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-emerald-900/10 bg-white">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3 font-semibold">Job</th>
                  <th className="px-4 py-3 font-semibold">Site</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Result</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((a) => (
                  <tr key={a.id} className="border-b border-gray-50 last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">
                        {a.jobUrl ? (
                          <a href={a.jobUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                            {a.title || 'Untitled job'} <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          a.title || 'Untitled job'
                        )}
                      </div>
                      <div className="text-xs text-gray-500">{a.company || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{a.provider ? PROVIDER_LABEL[a.provider] || a.provider : ''}</td>
                    <td className="px-4 py-3 text-gray-700 tabular-nums">{fmtDate(a.submittedAt)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[a.status]}`}>{STATUS_LABEL[a.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {appInfo.totalPages > 1 && (
          <Pager page={appPage} totalPages={appInfo.totalPages} loading={appsLoading} onPage={setAppPage} />
        )}
      </div>
    </div>
  );
}
