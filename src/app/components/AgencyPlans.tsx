import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRight, Building2, Check, Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { startTeamPurchase, startTeamSubscription } from 'src/lib/plan-checkout';

// Team plans for agencies (same sizes and prices as Admin > Users > Agency team plan and src/lib/team-plans.ts).
export const AGENCY_PLANS = [
  {
    key: 'team50' as const,
    name: 'Team 50',
    candidates: 50,
    price: 5000,
    regular: 12500,
    perCandidate: 100,
    popular: false,
    description: 'For small agencies and placement consultants getting started.',
    features: ['Up to 50 candidates', 'Team dashboard with daily progress', 'Bulk CV and spreadsheet import', 'Team Pro for every candidate', '3 staff logins (owner included)'],
  },
  {
    key: 'team150' as const,
    name: 'Team 150',
    candidates: 150,
    price: 13500,
    regular: 30000,
    perCandidate: 90,
    popular: true,
    description: 'For growing agencies that run job searches every day.',
    features: ['Up to 150 candidates', 'Everything in Team 50', 'White label: your name, colour and logo', 'Priority WhatsApp support'],
  },
  {
    key: 'team300' as const,
    name: 'Team 300',
    candidates: 300,
    price: 24000,
    regular: 54000,
    perCandidate: 80,
    popular: false,
    description: 'For large agencies and training institutes.',
    features: ['Up to 300 candidates', 'Everything in Team 150', 'Lowest price per candidate', 'Help importing your candidates', '10 staff logins (owner included)'],
  },
];

/**
 * Compact agency plan cards for the dashboard Billing page (Agencies tab).
 * Buying opens Razorpay and then the team dashboard; "Start free" opens the free agency sign-up.
 */
export function AgencyPlanCards({ cycle }: { cycle: 'monthly' | 'yearly' }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [buying, setBuying] = useState<string | null>(null);
  // Team 50 / 150 on monthly billing can renew by themselves (Razorpay subscription).
  const [autoRenew, setAutoRenew] = useState(true);
  const buy = async (key: (typeof AGENCY_PLANS)[number]['key']) => {
    setBuying(key);
    try {
      const prefill = { name: user?.name, email: user?.email, phone: user?.phone };
      const subscribe = cycle === 'monthly' && autoRenew && key !== 'team300';
      const result = subscribe ? await startTeamSubscription(key, prefill) : await startTeamPurchase(key, prefill, cycle);
      if (result.status === 'paid') {
        toast.success('Payment received. Opening your team dashboard.');
        navigate('/team');
      } else if (result.status === 'failed') {
        toast.error(result.message);
      }
    } finally {
      setBuying(null);
    }
  };
  // Yearly: paid once, 10 months' price for 12 months (2 months free).
  const months = cycle === 'yearly' ? 10 : 1;
  const regularMonths = cycle === 'yearly' ? 12 : 1;

  return (
    <div className="space-y-3">
      <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 sm:flex-row sm:items-center">
        <div>
          <div className="text-sm font-bold text-gray-900">Run job searches for your candidates</div>
          <p className="text-xs text-gray-600">Start free with 3 candidates, no card needed. Upgrade any time.</p>
        </div>
        <button
          onClick={() => navigate('/agency-signup')}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
        >
          Start free agency <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
      {cycle === 'monthly' && (
        <label className="flex items-center gap-2 text-xs text-gray-700">
          <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} className="h-4 w-4 accent-emerald-700" />
          <span>
            <b>Renew Team 50 and Team 150 automatically every month</b> (UPI AutoPay or card, turn off any time)
          </span>
        </label>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {AGENCY_PLANS.map((plan) => (
          <div
            key={plan.key}
            className={`relative flex flex-col rounded-2xl p-4 ${
              plan.popular ? 'border-2 border-emerald-600 bg-gradient-to-b from-emerald-50/70 to-white shadow-md' : 'border border-gray-200 bg-white hover:border-emerald-300'
            }`}
          >
            {plan.popular && (
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                Most popular
              </span>
            )}
            <div className="mb-2 flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-600 text-white">
                <Users className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-bold text-gray-900">{plan.name}</h3>
            </div>
            <p className="text-xs text-gray-500">{plan.description}</p>
            <div className="my-3">
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-black text-gray-900">₹{(plan.price * months).toLocaleString('en-IN')}</span>
                <span className="text-xs font-medium text-gray-500">{cycle === 'yearly' ? '/year' : '/month'}</span>
                <span className="ml-1 text-xs text-gray-400 line-through">₹{(plan.regular * regularMonths).toLocaleString('en-IN')}</span>
              </div>
              <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                ₹{plan.perCandidate} per candidate{cycle === 'yearly' ? ' · 2 months free' : ''}
              </div>
            </div>
            <ul className="mb-4 flex-1 space-y-1.5 text-xs text-gray-700">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => void buy(plan.key)}
              disabled={buying !== null}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {buying === plan.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {buying === plan.key ? 'Opening payment…' : `Get ${plan.name}`}
            </button>
            <p className="mt-1 text-center text-[10px] text-gray-500">
              {cycle === 'yearly' ? 'One payment for 365 days.' : autoRenew && plan.key !== 'team300' ? 'Renews every month, cancel anytime.' : 'Paid for 30 days at a time.'}
            </p>
          </div>
        ))}
        <div className="flex flex-col rounded-2xl border border-dashed border-gray-300 bg-white p-4">
          <div className="mb-2 flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gray-900 text-white">
              <Building2 className="h-4 w-4" />
            </span>
            <h3 className="text-sm font-bold text-gray-900">500+ candidates</h3>
          </div>
          <p className="text-xs text-gray-500">For institutes and large agencies with several branches.</p>
          <div className="my-3 text-2xl font-black text-gray-900">Custom</div>
          <ul className="mb-4 flex-1 space-y-1.5 text-xs text-gray-700">
            {['Any number of candidates', 'Everything in Team 300', 'Volume pricing', 'Onboarding for your team', 'Dedicated account manager'].map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <a
            href="mailto:partners@autoapplycv.in?subject=Custom%20team%20plan%20(500%2B%20candidates)"
            className="flex w-full items-center justify-center rounded-xl border border-gray-900 py-2 text-xs font-bold text-gray-900 hover:bg-gray-900 hover:text-white"
          >
            Talk to us
          </a>
        </div>
      </div>
    </div>
  );
}
