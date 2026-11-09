import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Cpu, Loader2 } from 'lucide-react';
import { teamApi, useTeam } from './teamApi';

// Team > Daily planner: how many browser windows this laptop can run, and how long today's target takes.
// Browsers only report memory roughly (navigator.deviceMemory is capped at 8 GB), so the agency can correct it.

const RAM_OPTIONS = [4, 8, 16, 32];
// Windows per laptop by memory; never more than 6 so many accounts don't run from one connection at once.
const WINDOWS_BY_RAM: Record<number, number> = { 4: 1, 8: 2, 16: 4, 32: 6 };

function detectRam(): number | null {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (!mem) return null;
  // deviceMemory never reports above 8, so 8 means "8 GB or more".
  return RAM_OPTIONS.reduce((best, opt) => (opt <= mem ? opt : best), 4);
}

/** embedded: shown inside Team > Settings (no page title). */
export default function TeamPlanner({ embedded = false }: { embedded?: boolean }) {
  const { data, reload } = useTeam();
  const [detected, setDetected] = useState<{ ram: number | null; cores: number | null }>({ ram: null, cores: null });
  const [ram, setRam] = useState(8);
  const [windows, setWindows] = useState(2);
  const [perCandidate, setPerCandidate] = useState(data.team.dailyApplyCap);
  const [candidates, setCandidates] = useState(Math.max(1, data.totals.active || data.totals.candidates || 1));
  const [seconds, setSeconds] = useState(45);
  const [hours, setHours] = useState(8);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const r = detectRam();
    const cores = navigator.hardwareConcurrency || null;
    setDetected({ ram: r, cores });
    if (r) {
      setRam(r);
      setWindows(WINDOWS_BY_RAM[r]);
    }
  }, []);

  const recommended = WINDOWS_BY_RAM[ram];
  const plan = useMemo(() => {
    const total = candidates * perCandidate;
    const hoursNeeded = (total * seconds) / 3600 / Math.max(1, windows);
    const capacity = Math.floor((hours * 3600 * windows) / seconds);
    return { total, hoursNeeded, capacity, fits: hoursNeeded <= hours, perCandidateFit: Math.floor(capacity / Math.max(1, candidates)) };
  }, [candidates, perCandidate, seconds, windows, hours]);

  const saveDefault = async () => {
    setSaving(true);
    try {
      await teamApi('/api/team', { method: 'PATCH', body: JSON.stringify({ dailyApplyCap: perCandidate }) });
      await reload();
      toast.success(`Team default set to ${perCandidate} applications per candidate per day`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  // Number control: label, big value with - / +, and one-tap presets ("chips"). Values stay within min..max.
  const control = (
    id: string,
    label: string,
    value: number,
    set: (n: number) => void,
    min: number,
    max: number,
    presets: number[],
    opts: { step?: number; suffix?: string } = {},
  ) => {
    const step = opts.step ?? 1;
    const clamp = (n: number) => Math.min(max, Math.max(min, n));
    return (
      <div className="space-y-2 rounded-xl border border-gray-100 bg-gray-50/60 p-3">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={id} className="text-sm font-semibold text-gray-800">
            {label}
          </label>
          <div className="flex items-center overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => set(clamp(value - step))}
              disabled={value <= min}
              className="px-3 py-1.5 text-lg font-bold leading-none text-gray-600 hover:bg-gray-50 disabled:opacity-30"
              aria-label={`Less ${label.toLowerCase()}`}
            >
              −
            </button>
            <input
              id={id}
              type="number"
              inputMode="numeric"
              min={min}
              max={max}
              step={step}
              value={value}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) set(clamp(Math.round(n)));
              }}
              className="w-16 border-x border-gray-200 py-1.5 text-center text-base font-extrabold tabular-nums text-gray-900 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button
              type="button"
              onClick={() => set(clamp(value + step))}
              disabled={value >= max}
              className="px-3 py-1.5 text-lg font-bold leading-none text-gray-600 hover:bg-gray-50 disabled:opacity-30"
              aria-label={`More ${label.toLowerCase()}`}
            >
              +
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {presets
            .filter((n) => n >= min && n <= max)
            .map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => set(n)}
                aria-pressed={value === n}
                className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition-colors ${
                  value === n ? 'bg-emerald-700 text-white shadow-sm' : 'border border-gray-200 bg-white text-gray-700 hover:border-emerald-300'
                }`}
              >
                {n}
                {opts.suffix}
              </button>
            ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <div className="space-y-1">
        <h1 className="text-2xl font-extrabold text-gray-900">Daily planner</h1>
        <p className="text-sm text-gray-600">Check what this laptop can handle and how long today's applications will take.</p>
      </div>
      )}

      <div className="rounded-xl border border-emerald-900/10 bg-white p-5 space-y-4">
        <div className="flex items-start gap-3">
          <Cpu className="w-6 h-6 text-emerald-700 shrink-0" />
          <div className="text-sm text-gray-700">
            <div className="font-semibold text-gray-900">This laptop</div>
            {detected.ram ? (
              <>
                Your browser reports about <b>{detected.ram === 8 ? '8 GB or more' : `${detected.ram} GB`}</b> of memory
                {detected.cores ? (
                  <>
                    {' '}
                    and <b>{detected.cores}</b> processor cores
                  </>
                ) : null}
                . Browsers report memory roughly, so pick the real size below if you know it.
              </>
            ) : (
              <>Your browser doesn't report memory. Pick the laptop's memory below.</>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {RAM_OPTIONS.map((opt) => (
            <button
              key={opt}
              onClick={() => {
                setRam(opt);
                setWindows(WINDOWS_BY_RAM[opt]);
              }}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold ${
                ram === opt ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
              }`}
            >
              {opt === 32 ? '32 GB+' : `${opt} GB`}
            </button>
          ))}
        </div>
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Recommended: <b>{recommended} window{recommended === 1 ? '' : 's'}</b> at the same time (separate Chrome profiles). We cap it at 6 per
          laptop so many accounts don't run from one internet connection.
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="rounded-xl border border-emerald-900/10 bg-white p-4 space-y-3">
          {control('plan-candidates', 'Candidates today', candidates, setCandidates, 1, Math.max(10, data.team.candidateLimit), [...new Set([Math.max(1, data.totals.active), 10, 50, 150, data.team.candidateLimit])].sort((a, b) => a - b))}
          {control('plan-per', 'Applications per candidate', perCandidate, setPerCandidate, 1, 30, [3, 5, 10, 15, 20])}
          {control('plan-windows', 'Windows / operators working', windows, setWindows, 1, 6, [1, 2, 3, 4, 5, 6])}
          {control('plan-seconds', 'Seconds per application', seconds, setSeconds, 20, 180, [30, 45, 60, 90], { step: 5, suffix: 's' })}
          {control('plan-hours', 'Working hours', hours, setHours, 1, 12, [4, 6, 8, 10], { suffix: ' h' })}
        </div>

        <div className="rounded-xl bg-[#13201B] text-white p-6 space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">Your day</div>
          <div className="text-5xl font-extrabold tabular-nums">
            {plan.hoursNeeded.toFixed(1)}
            <span className="text-lg font-semibold text-gray-400"> hours</span>
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="font-mono text-xl tabular-nums">{plan.total.toLocaleString('en-IN')}</div>
              <div className="text-gray-400">applications today</div>
            </div>
            <div>
              <div className="font-mono text-xl tabular-nums">{plan.capacity.toLocaleString('en-IN')}</div>
              <div className="text-gray-400">possible in {hours} h</div>
            </div>
          </div>
          <p className={`text-sm font-semibold ${plan.fits ? 'text-emerald-300' : 'text-amber-300'}`}>
            {plan.fits
              ? `Fits in ${hours} working hours.`
              : `Doesn't fit. With ${windows} window${windows === 1 ? '' : 's'} you can do about ${plan.perCandidateFit} per candidate, or add windows.`}
          </p>
          {windows > recommended && <p className="text-sm text-amber-300">That's more windows than we recommend for this laptop.</p>}
          <p className="text-xs text-gray-400">Planning estimate. Real speed depends on the job forms and your internet.</p>
          <button
            onClick={() => void saveDefault()}
            disabled={saving || perCandidate === data.team.dailyApplyCap}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-[#13201B] disabled:opacity-40"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {perCandidate === data.team.dailyApplyCap
              ? `Team default is ${data.team.dailyApplyCap} per candidate`
              : `Make ${perCandidate} per candidate the team default`}
          </button>
        </div>
      </div>
    </div>
  );
}
