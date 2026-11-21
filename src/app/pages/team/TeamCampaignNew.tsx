import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, ArrowRight, Bot, Check, CheckCircle2, Hand, Info, Loader2, Minus, Plus, RefreshCw, Rocket, Search, XCircle } from 'lucide-react';
import { teamApi, useTeam } from './teamApi';
import { Checkbox } from './CandidateTable';
import { PLATFORM_NAME, PlatformLogo } from './campaignUi';
import { extensionProblem, ExtensionCheckRow, useSharedExtensionStatus } from './teamExtension';

// Team > Campaigns > New: 1 candidates, 2 platforms, 3 checklist (from real records), 4 targets & settings, 5 review.
// The server checks everything again at launch; nothing ticked here can override missing data.

const PLATFORMS = ['linkedin', 'naukri', 'indeed'] as const;
type Platform = (typeof PLATFORMS)[number];
type Check = { key: string; ok: boolean; hint: string };
type Pre = { candidateId: string; name: string; platform: Platform; checks: Check[]; ready: boolean };
const STEPS = ['Candidates', 'Platforms', 'Checklist', 'Targets & settings', 'Review'];

const RUN_MODES = [
  { key: 'manual' as const, icon: Hand, title: 'Manual start', text: 'You open each candidate with Login and press Start in the extension. Progress counts here by itself.' },
  { key: 'auto' as const, icon: Bot, title: 'Automatic', text: 'The extension opens each candidate, logs in to Naukri by itself and applies until every target is met. Naukri for now; LinkedIn and Indeed tasks stay manual.' },
];

export default function TeamCampaignNew() {
  const { data } = useTeam();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [platforms, setPlatforms] = useState<Record<string, Platform[]>>({});
  const [pre, setPre] = useState<{ checks: Pre[]; labels: Record<string, string> } | null>(null);
  const [checking, setChecking] = useState(false);
  const [targets, setTargets] = useState<Record<string, number>>({});
  const [name, setName] = useState('');
  const [maxConcurrent, setMaxConcurrent] = useState(3);
  const [runMode, setRunMode] = useState<'manual' | 'auto'>('manual');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<'' | 'draft' | 'launch'>('');
  // Starting needs the extension in this Chrome (it opens the candidates); saving a draft does not.
  const extProblem = extensionProblem(useSharedExtensionStatus().status);

  const candidates = data.candidates.filter((c) => c.status === 'active');
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? candidates.filter((c) => [c.name, c.email].some((v) => v.toLowerCase().includes(n))) : candidates;
  }, [candidates, q]);
  const chosen = candidates.filter((c) => picked.has(c.id));
  const pairs = chosen.flatMap((c) => (platforms[c.id] || []).map((p) => ({ candidateId: c.id, name: c.name, platform: p })));
  const key = (cid: string, p: string) => `${cid}|${p}`;
  const targetOf = (cid: string, p: string) => targets[key(cid, p)] ?? 10;
  const total = pairs.reduce((n, x) => n + targetOf(x.candidateId, x.platform), 0);
  const notReady = pre?.checks.filter((c) => !c.ready) || [];

  const togglePlatform = (cid: string, p: Platform) =>
    setPlatforms((m) => {
      const cur = m[cid] || [];
      return { ...m, [cid]: cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p] };
    });
  const setAllPlatform = (p: Platform, on: boolean) =>
    setPlatforms((m) => Object.fromEntries(chosen.map((c) => [c.id, on ? Array.from(new Set([...(m[c.id] || []), p])) : (m[c.id] || []).filter((x) => x !== p)])));

  const runPreflight = async () => {
    setChecking(true);
    try {
      const items = chosen.filter((c) => (platforms[c.id] || []).length).map((c) => ({ candidateId: c.id, platforms: platforms[c.id] }));
      setPre(await teamApi('/api/team/campaigns/preflight', { method: 'POST', body: JSON.stringify({ items }) }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not check the candidates');
    } finally {
      setChecking(false);
    }
  };

  const next = async () => {
    if (step === 0 && !chosen.length) return toast.error('Pick at least one candidate');
    if (step === 1 && !pairs.length) return toast.error('Pick at least one platform');
    if (step === 1) await runPreflight();
    setStep((s) => s + 1);
  };

  const create = async (launch: boolean) => {
    setBusy(launch ? 'launch' : 'draft');
    try {
      const r = await teamApi<{ id: string; status: string }>('/api/team/campaigns', {
        method: 'POST',
        body: JSON.stringify({ name, maxConcurrent, runMode, tasks: pairs.map((x) => ({ candidateId: x.candidateId, platform: x.platform, target: targetOf(x.candidateId, x.platform) })) }),
      });
      if (launch) {
        try {
          await teamApi(`/api/team/campaigns/${r.id}`, { method: 'POST', body: JSON.stringify({ action: 'launch', confirm: true }) });
          toast.success('Campaign started');
        } catch (e) {
          toast.error(e instanceof Error ? e.message : 'Saved, but it could not start');
        }
      } else toast.success('Saved as a draft');
      navigate(`/team/campaigns/${r.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not create the campaign');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex items-center gap-3">
        <Link to="/team/campaigns" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Back to campaigns">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-2xl font-extrabold text-gray-900">New campaign</h1>
      </div>

      {/* stepper */}
      <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className={`grid h-6 w-6 place-items-center rounded-full ${i < step ? 'bg-emerald-600 text-white' : i === step ? 'bg-emerald-700 text-white ring-4 ring-emerald-100' : 'bg-gray-200 text-gray-600'}`}>
              {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={i === step ? 'text-gray-900' : 'text-gray-500'}>{s}</span>
            {i < STEPS.length - 1 && <span className="hidden h-px w-6 bg-gray-300 sm:block" />}
          </li>
        ))}
      </ol>

      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
        {step === 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-gray-900">Which candidates?</h2>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input id="cmp-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="rounded-lg border border-gray-300 py-1.5 pl-8 pr-3 text-sm" />
              </div>
            </div>
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2 text-sm">
              <Checkbox label="Select all" checked={shown.length > 0 && shown.every((c) => picked.has(c.id))} onChange={(on) => setPicked(new Set(on ? shown.map((c) => c.id) : []))} />
              <span className="text-gray-600">{picked.size} selected</span>
            </div>
            <div className="max-h-[50vh] space-y-1 overflow-y-auto">
              {shown.map((c) => (
                <div key={c.id} className={`flex items-center gap-3 rounded-lg px-2 py-2 ${picked.has(c.id) ? 'bg-emerald-50' : 'hover:bg-gray-50'}`}>
                  <Checkbox label={`Select ${c.name}`} checked={picked.has(c.id)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-gray-900">{c.name}</div>
                    <div className="truncate text-xs text-gray-500">{c.targetRoles || c.email}</div>
                  </div>
                  <div className="flex gap-1 text-[10px] font-semibold">
                    {[
                      ['CV', c.hasResume],
                      ['Onboarding', c.onboarded],
                      ['Consent', c.consent],
                    ].map(([l, ok]) => (
                      <span key={String(l)} className={`rounded px-1.5 py-0.5 ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                        {ok ? '✓' : '•'} {l}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {!shown.length && <p className="py-6 text-center text-sm text-gray-500">No active candidates.</p>}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <h2 className="font-bold text-gray-900">Which platforms for each candidate?</h2>
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700">
              For everyone:
              {PLATFORMS.map((p) => (
                <span key={p} className="inline-flex items-center gap-1">
                  <button onClick={() => setAllPlatform(p, true)} className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 font-semibold ring-1 ring-gray-200 hover:bg-emerald-50">
                    <PlatformLogo platform={p} size={14} /> + {PLATFORM_NAME[p]}
                  </button>
                  <button onClick={() => setAllPlatform(p, false)} className="rounded-md px-1.5 py-1 text-gray-500 hover:bg-white" aria-label={`Remove ${PLATFORM_NAME[p]} for everyone`}>
                    −
                  </button>
                </span>
              ))}
            </div>
            <div className="max-h-[50vh] divide-y divide-gray-100 overflow-y-auto">
              {chosen.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-sm font-semibold text-gray-900">{c.name}</span>
                  <div className="flex gap-1.5">
                    {PLATFORMS.map((p) => {
                      const on = (platforms[c.id] || []).includes(p);
                      return (
                        <button
                          key={p}
                          onClick={() => togglePlatform(c.id, p)}
                          aria-pressed={on}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${on ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}
                        >
                          <PlatformLogo platform={p} size={16} /> {PLATFORM_NAME[p]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-gray-900">Pre-application checklist</h2>
                <p className="text-xs text-gray-500">Checked against each candidate's real records. Launch stays blocked until every check passes.</p>
              </div>
              <button onClick={() => void runPreflight()} disabled={checking} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} /> Check again
              </button>
            </div>
            {!pre ? (
              <div className="py-8 text-center">
                <Loader2 className="mx-auto h-6 w-6 animate-spin text-emerald-700" />
              </div>
            ) : (
              <>
                <div className={`rounded-xl px-3 py-2 text-sm font-semibold ${notReady.length ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'}`}>
                  {notReady.length ? `${pre.checks.length - notReady.length} of ${pre.checks.length} ready. Fix the rest, or continue and save as a draft.` : `All ${pre.checks.length} ready to launch.`}
                </div>
                <div className="max-h-[50vh] space-y-2 overflow-y-auto">
                  {pre.checks.map((p) => {
                    const passed = p.checks.filter((c) => c.ok).length;
                    return (
                      <div key={key(p.candidateId, p.platform)} className={`rounded-xl border p-3 ${p.ready ? 'border-emerald-200' : 'border-amber-200'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-sm font-semibold text-gray-900">
                            <PlatformLogo platform={p.platform} size={18} /> {p.name} · {PLATFORM_NAME[p.platform]}
                          </span>
                          <span className={`text-xs font-bold ${p.ready ? 'text-emerald-700' : 'text-amber-800'}`}>
                            {passed}/{p.checks.length} complete
                          </span>
                        </div>
                        <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                          {p.checks.map((c) => (
                            <li key={c.key} className="flex items-start gap-1.5">
                              {c.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />}
                              <span className={c.ok ? 'text-gray-700' : 'text-gray-900'}>
                                {pre.labels[c.key]}
                                {!c.ok && (
                                  <>
                                    {' '}
                                    <span className="text-gray-500">({c.hint})</span>{' '}
                                    <Link to={`/team/candidates/${p.candidateId}`} target="_blank" className="font-semibold text-emerald-700 hover:underline">
                                      Fix
                                    </Link>
                                  </>
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Targets and settings</h2>
              <p className="text-sm text-gray-500">Name the campaign, set how many confirmed applications each candidate needs, then choose how it runs.</p>
            </div>

            {/* Name */}
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <label htmlFor="cmp-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-gray-500">
                Campaign name
              </label>
              <input
                id="cmp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. DevOps batch, week 1"
                className="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            {/* Targets */}
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-gray-500">Target per candidate</div>
                  <div className="text-xs text-gray-500">Confirmed applications for each candidate on each platform</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-500">Set all</span>
                  <div className="inline-flex rounded-lg bg-gray-100 p-0.5">
                    {[5, 10, 20, 30].map((n) => {
                      const on = pairs.length > 0 && pairs.every((x) => targetOf(x.candidateId, x.platform) === n);
                      return (
                        <button
                          key={n}
                          onClick={() => setTargets(Object.fromEntries(pairs.map((x) => [key(x.candidateId, x.platform), n])))}
                          className={`min-w-[2.25rem] rounded-md px-2.5 py-1 text-xs font-bold tabular-nums transition ${on ? 'bg-white text-emerald-800 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="max-h-[40vh] divide-y divide-gray-100 overflow-y-auto">
                {pairs.map((x) => {
                  const k = key(x.candidateId, x.platform);
                  const v = targetOf(x.candidateId, x.platform);
                  const setV = (n: number) => setTargets((t) => ({ ...t, [k]: Math.max(1, Math.min(500, n || 1)) }));
                  return (
                    <div key={k} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-800">
                        {x.name
                          .split(/\s+/)
                          .map((w) => w[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900">{x.name}</span>
                      <span className="hidden items-center gap-1.5 rounded-full bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-700 ring-1 ring-inset ring-gray-200 sm:inline-flex">
                        <PlatformLogo platform={x.platform} size={14} /> {PLATFORM_NAME[x.platform]}
                      </span>
                      <div className="inline-flex items-center rounded-lg border border-gray-300 bg-white">
                        <button onClick={() => setV(v - 1)} aria-label="Less" className="grid h-8 w-8 place-items-center text-gray-500 hover:text-gray-900">
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          id={`t-${k}`}
                          aria-label={`Target for ${x.name} on ${PLATFORM_NAME[x.platform]}`}
                          type="number"
                          min={1}
                          max={500}
                          value={v}
                          onChange={(e) => setV(Number(e.target.value))}
                          className="h-8 w-12 border-x border-gray-200 text-center text-sm font-bold tabular-nums [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button onClick={() => setV(v + 1)} aria-label="More" className="grid h-8 w-8 place-items-center text-gray-500 hover:text-gray-900">
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/70 px-4 py-2 text-xs text-gray-600">
                <span>
                  {pairs.length} task{pairs.length === 1 ? '' : 's'}
                </span>
                <span>
                  Total target <b className="tabular-nums text-gray-900">{pairs.reduce((s, x) => s + targetOf(x.candidateId, x.platform), 0)}</b> applications
                </span>
              </div>
            </div>

            {/* How it runs */}
            <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
              <div className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="text-xs font-bold uppercase tracking-wide text-gray-500">Running at the same time</div>
                <div className="mt-2 inline-flex items-center rounded-lg border border-gray-300 bg-white">
                  <button onClick={() => setMaxConcurrent((n) => Math.max(1, n - 1))} aria-label="Fewer" className="grid h-10 w-10 place-items-center text-gray-500 hover:text-gray-900">
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    id="cmp-concurrency"
                    type="number"
                    min={1}
                    max={20}
                    value={maxConcurrent}
                    onChange={(e) => setMaxConcurrent(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                    className="h-10 w-14 border-x border-gray-200 text-center text-lg font-extrabold tabular-nums [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button onClick={() => setMaxConcurrent((n) => Math.min(20, n + 1))} aria-label="More" className="grid h-10 w-10 place-items-center text-gray-500 hover:text-gray-900">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-2 text-xs text-gray-500">Candidates applying at once. Each needs its own private window; 2 to 3 is right for most computers.</p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="text-xs font-bold uppercase tracking-wide text-gray-500">Run mode</div>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {RUN_MODES.map((m) => {
                    const on = runMode === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setRunMode(m.key)}
                        aria-pressed={on}
                        className={`relative rounded-xl border-2 p-3.5 text-left transition ${on ? 'border-emerald-500 bg-emerald-50/70' : 'border-gray-200 hover:border-gray-300'}`}
                      >
                        <span className={`absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full border-2 ${on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-gray-300'}`}>
                          {on && <Check className="h-3 w-3" />}
                        </span>
                        <span className="flex items-center gap-2 text-sm font-bold text-gray-900">
                          <m.icon className="h-4 w-4 text-emerald-700" /> {m.title}
                        </span>
                        <span className="mt-1 block pr-6 text-xs text-gray-600">{m.text}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="flex items-start gap-2 rounded-lg bg-sky-50 px-3 py-2.5 text-xs text-sky-900">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Only confirmed submissions count. A task finishes by itself when its target is reached; the others keep going. Daily platform limits and each
              site&apos;s rules still apply.
            </p>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="font-bold text-gray-900">Review</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                ['Candidates', chosen.filter((c) => (platforms[c.id] || []).length).length],
                ['Tasks', pairs.length],
                ['Total target', total],
                ['Ready', `${(pre?.checks.length || 0) - notReady.length}/${pre?.checks.length || 0}`],
              ].map(([l, v]) => (
                <div key={String(l)} className="rounded-xl border border-gray-200 p-3">
                  <div className="text-[11px] font-semibold text-gray-500">{l}</div>
                  <div className="text-xl font-extrabold tabular-nums text-gray-900">{v}</div>
                </div>
              ))}
            </div>
            <div className="text-sm text-gray-700">
              <b>{name || 'Untitled campaign'}</b> · up to {maxConcurrent} at once · {runMode === 'auto' ? 'automatic' : 'manual start'}
            </div>
            {notReady.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {notReady.length} candidate/platform pair{notReady.length === 1 ? ' is' : 's are'} not ready ({notReady.slice(0, 3).map((n) => `${n.name} · ${PLATFORM_NAME[n.platform]}`).join(', ')}
                  {notReady.length > 3 ? '…' : ''}). You can save a draft now and launch once they're fixed.
                </span>
              </div>
            )}
            <ExtensionCheckRow />
            {!notReady.length && (
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <Checkbox label="Confirm the launch" checked={confirm} onChange={setConfirm} />
                <span aria-hidden="true">I confirm these candidates agreed and I want to start applying for them.</span>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => void create(false)} disabled={busy !== ''} className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50">
                {busy === 'draft' && <Loader2 className="h-4 w-4 animate-spin" />} Save as draft
              </button>
              <button
                onClick={() => void create(true)}
                disabled={busy !== '' || notReady.length > 0 || !confirm || extProblem !== null}
                title={extProblem && extProblem !== 'checking' ? 'Fix the extension first (see above), or save as a draft' : ''}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
              >
                {busy === 'launch' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} Create and start
              </button>
            </div>
          </div>
        )}
      </div>

      {step < 4 && (
        <div className="flex justify-between">
          <button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-40">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <button onClick={() => void next()} disabled={checking} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
            {checking && <Loader2 className="h-4 w-4 animate-spin" />} Next <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
      {step === 4 && (
        <button onClick={() => setStep(3)} className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
      )}
    </div>
  );
}
