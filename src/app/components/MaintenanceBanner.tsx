import { useEffect, useState } from 'react';
import { ShieldCheck, Wrench } from 'lucide-react';

// Database maintenance notice: a full card with a live countdown on the login page (sign-in options are
// hidden meanwhile) and a slim bar on the dashboard. It needs no server call (the database is what is
// down) and disappears by itself when the countdown reaches zero.
// NEXT_PUBLIC_MAINTENANCE_UNTIL (ISO time) changes the end time without a code change; "off" hides it;
// "on" shows it with no end time ("we'll be back soon", no countdown) until it is switched off.
// 2026-12-09: was 'on' while Neon was over quota; off again after the move to the new database.
// 2026-12-18: on again, Neon quota exceeded; off after the move to ep-muddy-sky (Singapore).
const DEFAULT_UNTIL = 'off';

function maintenanceUntil(): number {
  const raw = String(process.env.NEXT_PUBLIC_MAINTENANCE_UNTIL || DEFAULT_UNTIL).trim();
  if (raw === 'off') return 0;
  if (raw === 'on') return Number.POSITIVE_INFINITY;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

/** { active, msLeft, until } — re-renders every second while maintenance is on. */
export function useMaintenance() {
  const until = maintenanceUntil();
  const [now, setNow] = useState(() => Date.now());
  const active = Boolean(until) && now < until;

  useEffect(() => {
    if (!active) return undefined;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);

  const openEnded = until === Number.POSITIVE_INFINITY;
  return { active, msLeft: active && !openEnded ? until - now : 0, until, openEnded };
}

function parts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

function backAtIst(until: number) {
  return new Date(until).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** Login page: replaces the sign-in options until the site is back. */
export function MaintenanceCard() {
  const { active, msLeft, until, openEnded } = useMaintenance();
  if (!active) return null;
  if (openEnded) {
    return (
      <div role="status" className="text-center">
        <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-2xl bg-purple-400/30" />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl gradient-primary shadow-premium">
            <Wrench className="h-8 w-8 text-white" />
          </span>
        </div>
        <h2 className="text-2xl font-bold text-gray-900">We're under maintenance</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-gray-600">
          AutoApply CV is down for maintenance right now. Sign in and sign up are paused. We'll be back soon, please
          check again in a little while.
        </p>
        <div className="mt-5 flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-left text-sm text-green-800">
          <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>Your account, plan, saved answers and applications are safe. Nothing is lost.</span>
        </div>
      </div>
    );
  }
  const { hours, minutes, seconds } = parts(msLeft);
  const tiles = [
    { value: pad(hours), label: 'Hours' },
    { value: pad(minutes), label: 'Minutes' },
    { value: pad(seconds), label: 'Seconds' },
  ];

  return (
    <div role="status" aria-live="off" className="text-center">
      <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-2xl bg-purple-400/30" />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl gradient-primary shadow-premium">
          <Wrench className="h-8 w-8 text-white" />
        </span>
      </div>

      <h2 className="text-2xl font-bold text-gray-900">We'll be right back</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-gray-600">
        AutoApply CV is under scheduled maintenance. Sign in is paused for a short while. Please come back when the
        timer ends.
      </p>

      <div className="mt-6 grid grid-cols-3 gap-3" aria-label="Time left">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl border-2 border-purple-100 bg-white px-2 py-4 shadow-sm">
            <div className="font-mono text-3xl font-bold tabular-nums text-gradient sm:text-4xl">{t.value}</div>
            <div className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">{t.label}</div>
          </div>
        ))}
      </div>

      <p className="mt-5 text-sm text-gray-700">
        Back by <b className="text-purple-700">{backAtIst(until)} IST</b>
      </p>

      <div className="mt-5 flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-left text-sm text-green-800">
        <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
        <span>Your account, plan, saved answers and applications are safe. Nothing is lost.</span>
      </div>
    </div>
  );
}

/** Dashboard: slim bar with the same live countdown. */
export default function MaintenanceBanner({ className = '' }: { className?: string }) {
  const { active, msLeft, until, openEnded } = useMaintenance();
  if (!active) return null;
  const { hours, minutes, seconds } = parts(msLeft);
  if (openEnded) {
    return (
      <div role="status" className={`flex items-center gap-3 rounded-2xl border border-purple-200 bg-gradient-to-r from-purple-50 via-white to-blue-50 px-4 py-3 text-sm text-gray-800 shadow-sm ${className}`}>
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl gradient-primary">
          <Wrench className="h-4 w-4 text-white" />
        </span>
        <div className="min-w-0 flex-1">
          <b>We're under maintenance.</b> Applying and syncing may not work right now. We'll be back soon. Your data is safe.
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-purple-200 bg-gradient-to-r from-purple-50 via-white to-blue-50 px-4 py-3 text-sm text-gray-800 shadow-sm ${className}`}
    >
      <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl gradient-primary">
        <Wrench className="h-4 w-4 text-white" />
      </span>
      <div className="min-w-0 flex-1">
        <b>Under maintenance.</b> Applying and syncing may not work right now. Back by{' '}
        <b className="text-purple-700">{backAtIst(until)} IST</b>. Your data is safe.
      </div>
      <div className="font-mono text-lg font-bold tabular-nums text-gradient" aria-label="Time left">
        {pad(hours)}:{pad(minutes)}:{pad(seconds)}
      </div>
    </div>
  );
}
