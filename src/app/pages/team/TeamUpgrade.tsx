import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, Loader2, RefreshCw } from 'lucide-react';
import { startTeamPurchase, startTeamSubscription } from 'src/lib/plan-checkout';
import { useAuth } from '../../context/AuthContext';
import { Checkbox } from './CandidateTable';
import { fmtDate, useTeam } from './teamApi';

// Team plan buttons (Team > Settings, Add candidates when full). Team 50 / Team 150 can renew by themselves every
// month (Razorpay subscription); otherwise it is a one-time payment for 30 days. Larger amounts need the payer's
// approval on every automatic debit, so Team 300 stays one-time.

const PLANS = [
  { key: 'team50' as const, label: 'Team 50', candidates: 50, price: '₹5,000', autoRenew: true },
  { key: 'team150' as const, label: 'Team 150', candidates: 150, price: '₹13,500', autoRenew: true },
  { key: 'team300' as const, label: 'Team 300', candidates: 300, price: '₹24,000', autoRenew: false },
];

/** Free agency plan = a team with no end date (see src/lib/team-core.ts isFreeTeam). */
export function isFreePlan(team: { planExpiresAt: string | null }) {
  return !team.planExpiresAt;
}

export function planName(team: { planExpiresAt: string | null; candidateLimit: number }) {
  if (isFreePlan(team)) return 'Free agency plan';
  return PLANS.find((p) => p.candidates === team.candidateLimit)?.label || `Team ${team.candidateLimit}`;
}

export function TeamUpgrade({ compact = false }: { compact?: boolean }) {
  const { data, reload } = useTeam();
  const { user } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [autoRenew, setAutoRenew] = useState(true);
  const [sub, setSub] = useState<{ autoRenew: boolean; teamPlan: string | null } | null>(null);
  const [turningOff, setTurningOff] = useState(false);
  const free = isFreePlan(data.team);
  const isOwner = (data.viewer?.role ?? 'owner') === 'owner';

  const loadSub = useCallback(async () => {
    try {
      const r = await fetch('/api/billing/team-subscription', { credentials: 'include' });
      const b = await r.json();
      if (r.ok && b?.success) setSub(b.data);
    } catch {
      // the buttons work without it
    }
  }, []);
  useEffect(() => {
    if (isOwner) void loadSub();
  }, [isOwner, loadSub]);

  const buy = async (plan: (typeof PLANS)[number]) => {
    setBusy(plan.key);
    try {
      const monthly = plan.autoRenew && autoRenew && !sub?.autoRenew;
      const prefill = { name: user?.name, email: user?.email, phone: user?.phone };
      const result = monthly && plan.key !== 'team300' ? await startTeamSubscription(plan.key, prefill) : await startTeamPurchase(plan.key, prefill);
      if (result.status === 'paid') {
        await Promise.all([reload(), loadSub()]);
        toast.success(monthly ? `${plan.label} is active and renews every month.` : `${plan.label} is active for 30 days.`);
      } else if (result.status === 'failed') {
        toast.error(result.message);
      }
    } finally {
      setBusy(null);
    }
  };

  const turnOff = async () => {
    if (!window.confirm('Turn off auto-renew? Your team keeps the days already paid for; it just won\'t be charged again.')) return;
    setTurningOff(true);
    try {
      const r = await fetch('/api/billing/team-subscription', { method: 'DELETE', credentials: 'include' });
      const b = await r.json().catch(() => null);
      if (!r.ok || !b?.success) throw new Error(b?.message || 'Could not turn it off');
      toast.success('Auto-renew is off. Your plan runs until the end of the paid month.');
      await loadSub();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not turn it off');
    } finally {
      setTurningOff(false);
    }
  };

  return (
    <div className="space-y-3">
      {sub?.autoRenew ? (
        <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-center gap-2">
            <RefreshCw className="h-4 w-4 shrink-0" />
            <span>
              <b>Auto-renew is on.</b> Your plan renews every month{data.team.planExpiresAt ? `; next charge around ${fmtDate(data.team.planExpiresAt)}` : ''}.
            </span>
          </span>
          {isOwner && (
            <button
              onClick={() => void turnOff()}
              disabled={turningOff}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
            >
              {turningOff && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Turn off auto-renew
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 text-xs text-gray-700">
          <Checkbox label="Renew Team 50 and Team 150 automatically every month" checked={autoRenew} onChange={setAutoRenew} />
          <span aria-hidden="true">
            <b>Renew automatically every month</b> (Team 50 and Team 150, UPI AutoPay or card; turn off any time)
          </span>
        </div>
      )}
      <div className={`grid gap-3 ${compact ? 'sm:grid-cols-3' : 'sm:grid-cols-3'}`}>
        {PLANS.map((p) => {
          const current = !free && data.team.candidateLimit === p.candidates;
          const willSubscribe = p.autoRenew && autoRenew && !sub?.autoRenew;
          return (
            <div key={p.key} className={`flex flex-col rounded-xl border p-3 ${current ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200 bg-white'}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-gray-900">{p.label}</span>
                {current && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <Check className="h-3 w-3" /> Current
                  </span>
                )}
              </div>
              <div className="text-xs text-gray-500">{p.candidates} candidates</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-gray-900">
                {p.price}
                <span className="text-xs font-semibold text-gray-500">/month</span>
              </div>
              <div className="text-[11px] text-gray-500">{willSubscribe ? 'Renews every month' : p.autoRenew ? '30 days, pay again to renew' : '30 days (no auto-renew above ₹15,000)'}</div>
              <button
                onClick={() => void buy(p)}
                // While auto-renew runs, switching size would fight the monthly charge: turn it off first.
                disabled={busy !== null || Boolean(sub?.autoRenew)}
                className={`mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${
                  current ? 'border border-emerald-600 bg-white text-emerald-800 hover:bg-emerald-50' : 'bg-emerald-700 text-white hover:bg-emerald-800'
                }`}
              >
                {busy === p.key && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {current && sub?.autoRenew ? 'Renews automatically' : sub?.autoRenew ? 'Turn off auto-renew to switch' : willSubscribe ? (current ? 'Turn on auto-renew' : 'Subscribe monthly') : current ? 'Renew 30 days' : free ? 'Upgrade' : 'Switch'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
