import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { isUserActive } from 'src/lib/user-activity';
import { toast } from 'sonner';
import { ArrowLeft, Bot, CheckCircle2, Download, Loader2, Pause, Play, Printer, RotateCcw, Rocket, Square, XCircle, MinusCircle } from 'lucide-react';
import { teamApi } from './teamApi';
import { AppLoader } from '../../components/AppLoader';
import { CampaignWorkerCard, CandidateLoginButton, extensionProblem, ExtensionCheckRow, useSharedExtensionStatus } from './teamExtension';
import { Checkbox } from './CandidateTable';
import { CampaignStatusBadge, PLATFORM_NAME, PlatformLogo } from './campaignUi';

// Team > Campaigns > one campaign: live numbers (confirmed results only), per candidate x platform tasks, activity feed,
// Launch / Pause / Resume / Stop, per-task Stop / Restart, reports. Polls every 5 s while it runs.

type Task = { id: string; candidateId: string; name: string; platform: string; target: number; submitted: number; skipped: number; failed: number; status: string; startedAt: string | null; completedAt: string | null; lastError: string; worker?: boolean; heartbeatAt?: string | null; retryAt?: string | null };
type Activity = { id: string; name: string; status: string; title: string; company: string; at: string; platform: string; reason: string };
type Pre = { candidateId: string; name: string; platform: string; checks: Array<{ key: string; ok: boolean; hint: string }>; ready: boolean };
type Data = {
  campaign: { id: string; name: string; status: string; maxConcurrent: number; runMode?: string; createdAt: string; startedAt: string | null; pausedAt: string | null; completedAt: string | null };
  tasks: Task[];
  activity: Activity[];
  preflight: Pre[] | null;
};

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dur = (from: string | null, to: string | null) => {
  if (!from) return '-';
  const mins = Math.max(0, Math.round(((to ? new Date(to).getTime() : Date.now()) - new Date(from).getTime()) / 60000));
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
};

export default function TeamCampaign() {
  const { id = '' } = useParams();
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  // Start / resume need the extension in this Chrome (it opens the candidates).
  const extProblem = extensionProblem(useSharedExtensionStatus().status);
  const [confirm, setConfirm] = useState(false);

  const lastLoadAt = useRef(0);
  const load = useCallback(async () => {
    lastLoadAt.current = Date.now();
    try {
      setD(await teamApi<Data>(`/api/team/campaigns/${encodeURIComponent(id)}`));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the campaign');
    }
  }, [id]);
  const live = d && ['running', 'paused', 'pausing', 'stopping'].includes(d.campaign.status);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const intervalMs = live ? 15000 : 45000;
    // Only while someone is using the page: an agency PC left on overnight kept the database awake.
    const poll = () => {
      if (isUserActive()) {
        void load();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoadAt.current >= intervalMs) {
        void load();
      }
    };

    const t = window.setInterval(poll, intervalMs);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [load, live]);

  const act = async (action: string, taskId?: string) => {
    // One action at a time: a second click while one is running does nothing.
    if (busy) return;
    if (action === 'stop' && !window.confirm('Stop this campaign?\n\nEvery candidate stops now and the campaign ends. To continue later, press Pause instead. Confirmed applications are kept, and a stopped campaign can be restarted.')) return;
    setBusy(action + (taskId || ''));
    try {
      const r = await teamApi<Data>(`/api/team/campaigns/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ action, taskId, confirm: action === 'launch' ? confirm : undefined }) });
      setD((prev) => (prev ? { ...prev, ...r, preflight: action === 'launch' ? null : prev.preflight } : r));
      toast.success({ launch: 'Campaign started', pause: 'Paused', resume: 'Resumed', stop: 'Stopped', cancel: 'Cancelled', stop_task: 'Task stopped', restart_task: 'Task restarted', restart: 'Campaign restarted' }[action] || 'Done');
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not do that');
    } finally {
      setBusy('');
    }
  };

  if (error) return <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>;
  if (!d) return <AppLoader />;
  const { campaign: c, tasks } = d;
  const target = tasks.reduce((n, t) => n + t.target, 0);
  const applied = tasks.reduce((n, t) => n + Math.min(t.submitted, t.target), 0);
  const skipped = tasks.reduce((n, t) => n + t.skipped, 0);
  const failed = tasks.reduce((n, t) => n + t.failed, 0);
  const pct = target ? Math.round((applied / target) * 100) : 0;
  const running = tasks.filter((t) => t.status === 'running');
  const notReady = d.preflight?.filter((p) => !p.ready) || [];
  // Manual mode opens the candidates from this Chrome, so it needs the extension here. Automatic mode runs in the
  // worker Chrome profiles, so this browser's extension doesn't matter.
  const extBlocked = c.runMode !== 'auto' && extProblem !== null;

  return (
    <div className="space-y-5">
      {extBlocked && ['paused', 'cancelled', 'completed_with_errors'].includes(c.status) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">Resume / Restart needs the AutoApply CV extension in this Chrome (manual mode opens each candidate from here).</p>
          <div className="mt-2"><ExtensionCheckRow /></div>
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Link to="/team/campaigns" className="mt-1 rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Back to campaigns">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold text-gray-900">{c.name}</h1>
              <CampaignStatusBadge status={c.status} />
            </div>
            <p className="text-xs text-gray-500">
              {c.startedAt ? `Running time ${dur(c.startedAt, c.completedAt)}` : 'Not started'} · {running.length} of {tasks.length} tasks running · up to {c.maxConcurrent} at once
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.status === 'running' && (
            <button onClick={() => void act('pause')} disabled={busy !== ''} aria-busy={busy === 'pause'} className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:cursor-wait disabled:opacity-60">
              {busy === 'pause' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pause className="h-4 w-4" />} {busy === 'pause' ? 'Pausing…' : 'Pause'}
            </button>
          )}
          {c.status === 'paused' && (
            <button onClick={() => void act('resume')} disabled={busy !== '' || extBlocked} title={extBlocked && extProblem !== 'checking' ? 'Fix the AutoApply CV extension first (see the message below)' : ''} aria-busy={busy === 'resume'} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60">
              {busy === 'resume' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} {busy === 'resume' ? 'Resuming…' : 'Resume'}
            </button>
          )}
          {['running', 'paused'].includes(c.status) && (
            <button onClick={() => void act('stop')} disabled={busy !== ''} aria-busy={busy === 'stop'} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60">
              {busy === 'stop' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4" />} {busy === 'stop' ? 'Stopping…' : 'Stop'}
            </button>
          )}
          {['cancelled', 'completed_with_errors'].includes(c.status) && c.startedAt && tasks.some((t) => ['stopped', 'failed'].includes(t.status) && t.submitted < t.target) && (
            <button
              onClick={() => void act('restart')}
              disabled={busy !== '' || extBlocked}
              title={extBlocked && extProblem !== 'checking' ? 'Fix the AutoApply CV extension first (see the message below)' : 'Run the unfinished candidates again (applications already confirmed still count)'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy === 'restart' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} {busy === 'restart' ? 'Restarting…' : 'Restart'}
            </button>
          )}
          {['draft', 'ready'].includes(c.status) && (
            <button onClick={() => void act('cancel')} disabled={busy !== ''} className="rounded-xl px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100">
              Cancel campaign
            </button>
          )}
          <a href={`/api/team/campaigns/${c.id}/report?type=summary`} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <Download className="h-4 w-4" /> Report (CSV)
          </a>
          <a href={`/api/team/campaigns/${c.id}/report?type=applications`} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <Download className="h-4 w-4" /> All results
          </a>
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50" title="Print or save as PDF">
            <Printer className="h-4 w-4" /> PDF
          </button>
        </div>
      </div>

      {/* Launch panel for drafts: the live checklist from the server */}
      {['draft', 'ready'].includes(c.status) && d.preflight && (
        <div className={`rounded-2xl border p-4 ${notReady.length ? 'border-amber-200 bg-amber-50/60' : 'border-emerald-200 bg-emerald-50/60'}`}>
          {notReady.length ? (
            <>
              <div className="text-sm font-bold text-amber-900">
                Launch blocked: {notReady.length} candidate/platform pair{notReady.length === 1 ? '' : 's'} not ready
              </div>
              <ul className="mt-2 space-y-1 text-xs text-amber-900">
                {notReady.map((p) => (
                  <li key={p.candidateId + p.platform}>
                    <Link to={`/team/candidates/${p.candidateId}`} className="font-semibold underline">
                      {p.name}
                    </Link>{' '}
                    · {PLATFORM_NAME[p.platform]}: {p.checks.filter((x) => !x.ok).map((x) => x.hint).join(' ')}
                  </li>
                ))}
              </ul>
              <button onClick={() => void load()} className="mt-2 text-xs font-semibold text-amber-900 underline">
                Check again
              </button>
            </>
          ) : (
            <div className="space-y-3">
            <ExtensionCheckRow />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-emerald-900">
                <Checkbox label="Confirm the launch" checked={confirm} onChange={setConfirm} />
                <span aria-hidden="true">All checks passed. I confirm these candidates agreed and I want to start.</span>
              </div>
              <button onClick={() => void act('launch')} disabled={!confirm || busy !== '' || extBlocked} title={extBlocked && extProblem !== 'checking' ? 'Fix the extension first' : ''} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                {busy === 'launch' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} Start campaign
              </button>
            </div>
            </div>
          )}
        </div>
      )}

      {/* totals */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ['Target', target, 'text-gray-900'],
          ['Applied (confirmed)', applied, 'text-emerald-700'],
          ['Remaining', Math.max(0, target - applied), 'text-gray-900'],
          ['Skipped', skipped, 'text-amber-700'],
          ['Failed', failed, 'text-rose-700'],
        ].map(([l, v, cls]) => (
          <div key={String(l)} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-gray-500">{l}</div>
            <div className={`mt-1 text-2xl font-extrabold tabular-nums ${cls}`}>{v}</div>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
        <div className="mb-1.5 flex justify-between text-sm font-semibold text-gray-700">
          <span>Campaign progress</span>
          <span className="tabular-nums">{pct}%</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-gray-100">
          <div className="h-full rounded-full bg-emerald-500 transition-all duration-700" style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
        {c.status === 'running' && c.runMode === 'auto' && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
            <Bot className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <b>Automatic mode.</b> Press <b>Start worker in this Chrome</b> below. Each Chrome profile runs one candidate at a time: it opens a private
              window, logs in to Naukri by itself and moves to the next candidate when a target is met. To run more at once (up to {c.maxConcurrent}), open
              this page in another Chrome profile and start a worker there too. Working now: <b>{tasks.filter((t) => t.worker).length}</b>.
            </div>
          </div>
        )}
        {c.status === 'running' && c.runMode === 'auto' && (
          <div className="mt-3">
            <CampaignWorkerCard />
          </div>
        )}
        {c.status === 'running' && c.runMode !== 'auto' && (
          <p className="mt-2 text-xs text-gray-500">
            To run a task: click <b>Login</b> on it, then press <b>Start</b> in the extension on that job site. Each candidate needs their own Chrome profile to run at the same time.
          </p>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* tasks */}
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-xs">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-gray-100 bg-gray-50/70 text-left text-[11px] uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-4 py-3">Candidate · platform</th>
                <th className="px-3 py-3">Progress</th>
                <th className="px-3 py-3 text-right">Skipped</th>
                <th className="px-3 py-3 text-right">Failed</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => {
                const p = Math.min(100, Math.round((t.submitted / Math.max(1, t.target)) * 100));
                return (
                  <tr key={t.id} className={`border-b border-gray-50 last:border-0 ${t.status === 'running' ? 'bg-emerald-50/30' : ''}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <PlatformLogo platform={t.platform} size={22} />
                        <div>
                          <Link to={`/team/candidates/${t.candidateId}`} className="font-semibold text-gray-900 hover:underline">
                            {t.name}
                          </Link>
                          <div className="text-xs text-gray-500">{PLATFORM_NAME[t.platform]}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-xs font-semibold tabular-nums text-gray-700">
                        {Math.min(t.submitted, t.target)}/{t.target} applied
                      </div>
                      <div className="mt-1 h-1.5 w-32 overflow-hidden rounded-full bg-gray-100">
                        <div className={`h-full rounded-full ${t.status === 'completed' ? 'bg-emerald-600' : 'bg-emerald-400'}`} style={{ width: `${p}%` }} />
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-amber-700">{t.skipped}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-rose-700">{t.failed}</td>
                    <td className="px-3 py-3">
                      <CampaignStatusBadge status={t.status} />
                      {t.status === 'running' && c.runMode === 'auto' && (
                        <div className="mt-1 text-[11px] leading-snug">
                          {t.worker ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Worker applying
                            </span>
                          ) : t.retryAt ? (
                            <span className="text-amber-700" title={t.lastError}>
                              {t.lastError || 'Waiting'} · retry {new Date(t.retryAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                            </span>
                          ) : (
                            <span className="text-gray-500">In the queue</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {t.status === 'running' && <CandidateLoginButton candidateId={t.candidateId} name={t.name} compact />}
                        {['running', 'paused', 'pending'].includes(t.status) && ['running', 'paused'].includes(c.status) && (
                          <button onClick={() => void act('stop_task', t.id)} disabled={busy !== ''} title="Stop this task" className="rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-wait disabled:opacity-50" aria-label={`Stop ${t.name} on ${PLATFORM_NAME[t.platform]}`}>
                            {busy === 'stop_task' + t.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4" />}
                          </button>
                        )}
                        {['stopped', 'failed'].includes(t.status) && t.submitted < t.target && c.status === 'running' && (
                          <button onClick={() => void act('restart_task', t.id)} disabled={busy !== ''} title="Restart this task" className="rounded-lg p-1.5 text-gray-400 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-wait disabled:opacity-50" aria-label={`Restart ${t.name} on ${PLATFORM_NAME[t.platform]}`}>
                            {busy === 'restart_task' + t.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* activity */}
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-900">Live activity</h2>
            {live && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> live</span>}
          </div>
          {d.activity.length === 0 ? (
            <p className="py-6 text-center text-xs text-gray-500">{c.startedAt ? 'No results yet. They appear here as the extension applies.' : 'Starts when the campaign runs.'}</p>
          ) : (
            <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
              {d.activity.map((a) => (
                <li key={a.id} className="flex gap-2 text-xs">
                  {a.status === 'submitted' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : a.status === 'failed' ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" /> : <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />}
                  <div className="min-w-0">
                    <div className="text-gray-900">
                      <b>{a.status === 'submitted' ? 'Applied' : a.status === 'failed' ? 'Failed' : 'Skipped'}</b> · {a.name} · {PLATFORM_NAME[a.platform] || a.platform}
                    </div>
                    <div className="truncate text-gray-500">
                      {[a.title, a.company].filter(Boolean).join(' · ')}
                      {a.reason && a.status !== 'submitted' ? ` · ${a.reason}` : ''}
                    </div>
                    <div className="text-[10px] tabular-nums text-gray-400">{time(a.at)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
