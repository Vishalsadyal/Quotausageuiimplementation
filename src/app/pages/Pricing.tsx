import { underPerDay } from "src/lib/per-day";
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Check, X, Zap, Crown, Users, ArrowRight, Sparkles, Shield, Clock, Contact, Building2, FileSpreadsheet, KeyRound, LayoutDashboard, Palette, BellRing, BarChart3, UserRound } from 'lucide-react';
import { MediaSlot } from '../components/marketing/MediaSlot';
import { FaqList } from '../components/marketing/FaqList';
import { PRICING_FAQS } from '../seo/featureFaqs';
import { useAuth } from '../context/AuthContext';
import { startTeamPurchase } from 'src/lib/plan-checkout';
import { toast } from 'sonner';

type Plan = {
  name: string;
  icon: typeof Zap;
  monthlyPrice: number;
  yearlyPrice: number;
  description: string;
  features: string[];
  cta: string;
  popular: boolean;
  gradient: string;
  badge?: string;
  customPriceLabel?: string;
  /** Days one purchase lasts when it is not a month (no yearly price then). */
  days?: number;
};

/**
 * Regular monthly prices shown struck through next to the price paid. Each must be a REAL regular price (Indian
 * consumer rules on misleading discounts): only fill in prices you actually charge or charged.
 * The three job seeker plans have none: they were never sold at a higher price.
 */
const REGULAR_PRICE: Record<string, number> = {
  'Team 50': 12500,
  'Team 150': 30000,
  'Team 300': 54000,
};

// months: regular price period; paidMonths: what is paid for it (yearly = 10 months for 12).
function CutPrice({ plan, price, dark, months = 1, paidMonths = months }: { plan: string; price: number; dark: boolean; months?: number; paidMonths?: number }) {
  const regular = REGULAR_PRICE[plan] ? REGULAR_PRICE[plan] * months : 0;
  price = price * paidMonths;
  if (!regular || regular <= price) return null;
  const off = Math.round((1 - price / regular) * 100);
  return (
    <div className="mb-1 flex items-center gap-2">
      <span className={`text-base font-semibold line-through decoration-2 ${dark ? 'text-white/60 decoration-white/60' : 'text-gray-400 decoration-rose-400'}`}>
        ₹{regular.toLocaleString('en-IN')}
      </span>
      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${dark ? 'bg-yellow-300 text-gray-900' : 'bg-rose-100 text-rose-700'}`}>{off}% off</span>
    </div>
  );
}

// Team plans for agencies (Admin > Users > Edit User > Agency team plan uses the same sizes and prices).
const AGENCY_PLANS = [
  {
    key: 'team50' as const,
    name: 'Team 50',
    candidates: 50,
    price: 5000,
    perCandidate: 100,
    description: 'For small agencies and placement consultants getting started.',
    features: ['Up to 50 candidates', 'Team dashboard with daily progress', 'Bulk CV and spreadsheet import', 'Team Pro for every candidate'],
  },
  {
    key: 'team150' as const,
    name: 'Team 150',
    candidates: 150,
    price: 13500,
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
    perCandidate: 80,
    description: 'For large agencies and training institutes.',
    features: ['Up to 300 candidates', 'Everything in Team 150', 'Lowest price per candidate', 'Help importing your candidates'],
  },
];

// Agency plans are set up by us (Admin > Users > Agency team plan): the button writes to partners@.
function agencyMailto(plan: string) {
  const subject = `${plan} plan for my agency`;
  const body = [
    `Hi AutoApply CV team,`,
    ``,
    `I'd like the ${plan} plan for my agency. Please set up our team dashboard.`,
    ``,
    `Agency name:`,
    `Number of candidates:`,
    `WhatsApp number:`,
    `My AutoApply CV login email (owner):`,
  ].join('\n');
  return `mailto:partners@autoapplycv.in?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

const AGENCY_INCLUDES = [
  { icon: LayoutDashboard, title: 'One team dashboard', text: "Every candidate's applications today, this week and in total, with who needs attention." },
  { icon: FileSpreadsheet, title: 'Bulk import', text: 'Upload up to 200 CVs at once or import a spreadsheet; name, email, phone, roles and city are read for you.' },
  { icon: Crown, title: 'Team Pro for candidates', text: 'Every active candidate gets Team Pro while your plan runs: no daily limits, no upgrade prompts.' },
  { icon: KeyRound, title: 'Saved job site logins', text: 'Each candidate\'s Naukri, LinkedIn and Indeed login, stored encrypted. The extension logs in for you.' },
  { icon: BellRing, title: 'OTP alerts', text: 'A Chrome notification the moment a job site asks for a code, so nothing gets stuck.' },
  { icon: UserRound, title: 'One-click candidate login', text: 'Open any candidate in a private window with their job site ready, without logging out.' },
  { icon: Palette, title: 'White label', text: 'Candidates see your agency name, colour and logo instead of AutoApply CV.' },
  { icon: BarChart3, title: 'Daily planner', text: 'See what each laptop can handle and how long today\'s target will take.' },
];

export default function Pricing() {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  // Individual job seekers or agencies (/pricing?for=agency opens the agency plans).
  const [searchParams, setSearchParams] = useSearchParams();
  const [audience, setAudience] = useState<'individual' | 'agency'>(searchParams.get('for') === 'agency' ? 'agency' : 'individual');
  useEffect(() => {
    setAudience(searchParams.get('for') === 'agency' ? 'agency' : 'individual');
  }, [searchParams]);
  const chooseAudience = (next: 'individual' | 'agency') => {
    setAudience(next);
    setSearchParams(next === 'agency' ? { for: 'agency' } : {}, { replace: true });
  };
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [buying, setBuying] = useState<string | null>(null);
  // Agency plan button: signed in -> Razorpay now (opens the team dashboard after payment);
  // otherwise the agency sign-up first, which then opens the payment.
  const buyAgencyPlan = async (key: 'team50' | 'team150' | 'team300') => {
    if (!isAuthenticated || user?.role !== 'user') {
      navigate(`/agency-signup?plan=${key}`);
      return;
    }
    setBuying(key);
    try {
      const result = await startTeamPurchase(key, { name: user?.name, email: user?.email, phone: user?.phone }, billingCycle);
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
  const mediaAssets = {
    billingEvidenceImageSrc: '/marketing/billing-evidence.webp',
    billingEvidenceVideoSrc: '',
  };

  const plans: Plan[] = [
    {
      name: 'Free',
      icon: Zap,
      monthlyPrice: 0,
      yearlyPrice: 0,
      description: 'Try auto apply at no cost',
      features: [
        '3 auto applies a day',
        '30 free recruiter messages',
        'LinkedIn, Naukri and Indeed',
        'Saved screening answers',
        'Application tracker',
        'Resume builder'
      ],
      cta: 'Start Free (₹0)',
      popular: false,
      gradient: 'from-gray-600 to-gray-700'
    },
    {
      name: 'Starter',
      icon: Crown,
      monthlyPrice: 99,
      yearlyPrice: 0,
      days: 7,
      customPriceLabel: '₹99 / 7 days',
      description: 'Unlimited auto apply for a week',
      features: [
        'Unlimited auto applies',
        'Unlimited recruiter messages',
        'AI answers for new questions',
        'AI assistant and resume tools',
        'Cover letter generator',
        'Priority WhatsApp support'
      ],
      cta: 'Get Starter (₹99)',
      popular: false,
      gradient: 'from-[#6047f5] via-[#6047f5] to-[#4932cf]'
    },
    {
      name: 'Pro',
      icon: Contact,
      monthlyPrice: 499,
      yearlyPrice: 0,
      customPriceLabel: '₹499 / month',
      description: 'Starter plus recruiter contacts',
      features: [
        'Everything in Starter',
        'Full list of HR contacts for your roles',
        'Verified WhatsApp numbers and emails',
        'Daily contacts email',
        'Interview Call AI',
        'Upwork Proposal Copilot'
      ],
      cta: 'Get Pro (₹499/mo)',
      popular: true,
      gradient: 'from-emerald-600 to-teal-600',
      badge: 'RECOMMENDED'
    },
    {
      name: 'Max',
      icon: UserRound,
      monthlyPrice: 999,
      yearlyPrice: 0,
      customPriceLabel: '₹999 / month',
      description: 'Pro plus 1-on-1 help',
      features: [
        'Everything in Pro',
        '1 resume & LinkedIn review a month',
        '1 mock interview a month',
        'WhatsApp help from a mentor',
        'Personal job search plan'
      ],
      cta: 'Get Max (₹999/mo)',
      popular: false,
      gradient: 'from-gray-800 to-gray-900'
    },
    {
      name: 'Custom Hires',
      icon: Users,
      monthlyPrice: 0,
      yearlyPrice: 0,
      customPriceLabel: '₹1 / Hire',
      description: 'Pay as you go, no plan',
      features: [
        '₹1 = 1 Hire, from ₹49',
        '1 Hire per application sent',
        'Skipped or failed are free',
        '1 Hire per recruiter message',
        'Used after 3 free daily applies',
        'Not needed on paid plans'
      ],
      cta: 'Top up Hires',
      popular: false,
      gradient: 'from-purple-600 to-pink-600'
    }
  ];

  const billingRules = [
    { event: 'Application submitted successfully (LinkedIn, Naukri or Indeed)', charged: true, note: 'Counts as 1 free daily apply or 1 Hire credit. Unlimited on Starter and Pro.' },
    { event: 'Skipped: External Apply only', charged: false, note: 'Not counted when easy-apply-only is enabled.' },
    { event: 'Skipped: Already applied / cache hit', charged: false, note: 'Duplicate prevention avoids repeat charging.' },
    { event: 'Skipped: Validation error (form blocked)', charged: false, note: 'Run pauses and asks for corrected answer.' },
    { event: 'Paused/stopped by operator before submit', charged: false, note: 'No submit means no charge event.' },
  ];

  const handleSelectPlan = (planName: string) => {
    if (billingCycle === 'yearly' && (planName === 'Pro' || planName === 'Max') && isAuthenticated) {
      navigate('/dashboard/billing?cycle=yearly');
      return;
    }
    if (planName === 'Custom Hires') {
      navigate('/dashboard/billing');
      return;
    }
    // Plan codes are older than the names shown (src/lib/plans.ts).
    const code = { 'Pro': 'connect', 'Max': 'coach', Starter: 'pro' }[planName] || 'free';
    navigate(`/signup?plan=${code}`);
  };

  return (
    <div className="bg-white">
      {/* Short header so the plans are on the first screen. */}
      <section className="bg-gradient-to-br from-purple-50 via-white to-blue-50 pt-8 pb-4">
        <div className="mx-auto max-w-7xl px-6 text-center lg:px-8">
          <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">
            {audience === 'agency' ? 'Team plans for agencies' : 'Auto apply tool price in India'}
          </h1>
          <p className="mx-auto mt-1 max-w-2xl text-sm text-gray-600">
            {audience === 'agency' ? 'One monthly plan for all your candidates, from ₹80 per candidate.' : 'Start free. Starter is ₹99 for 7 days, paid in INR. Upgrade when you need more.'}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <div role="tablist" aria-label="Who is it for" className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
              <button
                role="tab"
                aria-selected={audience === 'individual'}
                onClick={() => chooseAudience('individual')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                  audience === 'individual' ? 'bg-[#6047f5] text-white shadow' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <UserRound className="h-4 w-4" /> Job seekers
              </button>
              <button
                role="tab"
                aria-selected={audience === 'agency'}
                onClick={() => chooseAudience('agency')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                  audience === 'agency' ? 'bg-emerald-700 text-white shadow' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Building2 className="h-4 w-4" /> Agencies
              </button>
            </div>

            {(
              <div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
                <button
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                    billingCycle === 'monthly' ? 'bg-gray-900 text-white shadow' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Monthly
                </button>
                <button
                  onClick={() => setBillingCycle('yearly')}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                    billingCycle === 'yearly' ? 'bg-gray-900 text-white shadow' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Yearly
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {audience === 'agency' && (
        <>
          <section className="bg-white pt-10 pb-16">
            <div className="max-w-7xl mx-auto px-6 lg:px-8">
              <div className="mb-10 flex flex-col items-start justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-6 py-5 sm:flex-row sm:items-center">
                <div>
                  <div className="text-lg font-bold text-gray-900">Start free: 3 candidates, no card needed</div>
                  <p className="text-sm text-gray-600">Team dashboard for up to 3 candidates, each with their own 3 free applications a day. Upgrade any time.</p>
                </div>
                <button
                  onClick={() => navigate('/agency-signup')}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800"
                >
                  Create free agency account
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
                {AGENCY_PLANS.map((plan) => (
                  <div
                    key={plan.name}
                    className={`relative flex flex-col rounded-3xl p-6 transition-all duration-300 ${
                      plan.popular
                        ? 'bg-gradient-to-br from-[#0F2A22] to-[#0E6B57] text-white shadow-2xl lg:scale-[1.03] border-4 border-emerald-300'
                        : 'bg-gradient-to-br from-white to-gray-50 border-2 border-gray-200 hover:border-emerald-300 hover:shadow-xl'
                    }`}
                  >
                    {plan.popular && (
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-yellow-400 to-orange-400 px-3.5 py-1 text-xs font-bold text-gray-900 shadow-lg">
                        Most popular
                      </div>
                    )}
                    <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl shadow-lg ${plan.popular ? 'bg-white/15' : 'bg-gradient-to-br from-emerald-500 to-teal-700'}`}>
                      <Users className="h-6 w-6 text-white" />
                    </div>
                    <h3 className={`mb-1 text-xl font-bold ${plan.popular ? 'text-white' : 'text-gray-900'}`}>{plan.name}</h3>
                    <p className={`mb-4 text-sm ${plan.popular ? 'text-emerald-50/90' : 'text-gray-600'}`}>{plan.description}</p>
                    <CutPrice plan={plan.name} price={plan.price} dark={Boolean(plan.popular)} months={billingCycle === 'yearly' ? 12 : 1} paidMonths={billingCycle === 'yearly' ? 10 : 1} />
                    <div className="mb-1 flex items-baseline gap-2">
                      <span className={`text-4xl font-bold ${plan.popular ? 'text-white' : 'text-gray-900'}`}>
                        ₹{(billingCycle === 'yearly' ? plan.price * 10 : plan.price).toLocaleString('en-IN')}
                      </span>
                      <span className={plan.popular ? 'text-emerald-100' : 'text-gray-600'}>{billingCycle === 'yearly' ? '/year' : '/mo'}</span>
                    </div>
                    {billingCycle === 'yearly' && (
                      <div className={`mb-1 text-xs font-semibold ${plan.popular ? 'text-yellow-200' : 'text-emerald-700'}`}>2 months free · paid once for 12 months</div>
                    )}
                    <div className={`mb-5 text-sm font-semibold ${plan.popular ? 'text-emerald-200' : 'text-emerald-700'}`}>
                      ₹{plan.perCandidate} per candidate · {plan.candidates} candidates
                    </div>
                    <ul className="mb-6 flex-1 space-y-2.5 text-sm">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-3">
                          <div className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${plan.popular ? 'bg-white/20' : 'bg-green-100'}`}>
                            <Check className={`h-3 w-3 ${plan.popular ? 'text-white' : 'text-green-600'}`} />
                          </div>
                          <span className={plan.popular ? 'text-emerald-50' : 'text-gray-700'}>{feature}</span>
                        </li>
                      ))}
                    </ul>
                    <button
                      onClick={() => void buyAgencyPlan(plan.key)}
                      disabled={buying !== null}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition-all duration-200 ${
                        plan.popular ? 'bg-white text-emerald-800 shadow-lg hover:bg-gray-100' : 'bg-emerald-700 text-white hover:scale-105 hover:shadow-xl'
                      }`}
                    >
                      {buying === plan.key ? 'Opening payment…' : `Get ${plan.name}`}
                      <ArrowRight className="h-5 w-5" />
                    </button>
                  </div>
                ))}

                <div className="flex flex-col rounded-3xl border-2 border-dashed border-gray-300 bg-white p-6">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gray-900 shadow-lg">
                    <Building2 className="h-6 w-6 text-white" />
                  </div>
                  <h3 className="mb-1 text-xl font-bold text-gray-900">500+ candidates</h3>
                  <p className="mb-4 text-sm text-gray-600">For institutes and large agencies with several branches.</p>
                  <div className="mb-5 text-3xl font-bold text-gray-900">Custom</div>
                  <ul className="mb-6 flex-1 space-y-2.5 text-sm">
                    {['Any number of candidates', 'Everything in Team 300', 'Volume pricing', 'Onboarding for your team'].map((feature) => (
                      <li key={feature} className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-green-100">
                          <Check className="h-3 w-3 text-green-600" />
                        </div>
                        <span className="text-gray-700">{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <a
                    href={agencyMailto('Custom (500+ candidates)')}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-gray-900 py-3 text-sm font-bold text-gray-900 transition-all hover:bg-gray-900 hover:text-white"
                  >
                    Talk to us
                    <ArrowRight className="h-5 w-5" />
                  </a>
                </div>
              </div>
              <p className="mt-8 text-center text-sm text-gray-500">
                {billingCycle === 'yearly' ? 'Yearly plans are paid once for 12 months and cost 10 months (2 months free).' : 'Prices are per month, paid for 30 days at a time.'} Candidates added by your team get Team Pro for as long as your plan runs. Questions? Write to{' '}
                <span className="select-all font-semibold text-gray-700">partners@autoapplycv.in</span>.
              </p>
            </div>
          </section>

          <section className="border-y border-gray-200 bg-gradient-to-br from-emerald-50/60 to-white py-16">
            <div className="mx-auto max-w-7xl px-6 lg:px-8">
              <div className="mb-10 text-center">
                <h2 className="text-2xl font-bold text-gray-900">Every team plan includes</h2>
                <p className="mt-2 text-gray-600">Built for agencies that apply for many candidates every day.</p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {AGENCY_INCLUDES.map((item) => (
                  <div key={item.title} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                    <span className="mb-3 grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                      <item.icon className="h-5 w-5" />
                    </span>
                    <h3 className="mb-1 font-bold text-gray-900">{item.title}</h3>
                    <p className="text-sm text-gray-600">{item.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      <section className={`bg-white pt-10 pb-16 ${audience === 'agency' ? 'hidden' : ''}`}>
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid items-stretch gap-4 md:grid-cols-2 lg:grid-cols-5">
            {plans.map((plan, index) => (
              <div
                key={index}
                className={`relative flex h-full flex-col rounded-3xl p-5 transition-all duration-300 ${
                  plan.popular
                    ? 'bg-[#6047f5] text-white shadow-2xl lg:scale-[1.03] border-4 border-purple-300'
                    : 'bg-gradient-to-br from-white to-gray-50 border-2 border-gray-200 hover:border-purple-300 hover:shadow-xl'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-yellow-400 to-orange-400 px-3.5 py-1 text-xs font-bold text-gray-900 shadow-lg">
                    {plan.badge}
                  </div>
                )}

                <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${plan.gradient} flex items-center justify-center mb-4 shadow-lg`}>
                  <plan.icon className="w-6 h-6 text-white" />
                </div>

                <h3 className={`text-xl font-bold mb-1 ${plan.popular ? 'text-white' : 'text-gray-900'}`}>{plan.name}</h3>
                <p className={`mb-4 text-sm ${plan.popular ? 'text-purple-100' : 'text-gray-600'}`}>{plan.description}</p>

                <div className="mb-5 min-h-[76px]">
                  <CutPrice plan={plan.name} price={plan.monthlyPrice} dark={plan.popular} months={billingCycle === 'yearly' ? 12 : 1} paidMonths={billingCycle === 'yearly' ? 10 : 1} />
                  {billingCycle === 'yearly' && plan.monthlyPrice > 0 && !plan.days ? (
                    // Yearly view: the total for 12 months of the monthly price.
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className={`text-4xl font-bold ${plan.popular ? 'text-white' : 'text-gray-900'}`}>
                          ₹{(plan.monthlyPrice * 10).toLocaleString('en-IN')}
                        </span>
                        <span className={plan.popular ? 'text-purple-100' : 'text-gray-600'}>/year</span>
                      </div>
                      <div className={`mt-1 text-xs font-semibold ${plan.popular ? 'text-yellow-200' : 'text-emerald-700'}`}>
                        2 months free · billed yearly
                      </div>
                    </>
                  ) : (
                  <div className="flex items-baseline gap-2">
                    {plan.customPriceLabel ? (
                      <span className={`text-2xl font-bold ${plan.popular ? 'text-white' : 'text-gray-900'}`}>{plan.customPriceLabel}</span>
                    ) : (
                      <>
                        <span className={`text-4xl font-bold ${plan.popular ? 'text-white' : 'text-gray-900'}`}>
                          ₹{billingCycle === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice}
                        </span>
                        <span className={plan.popular ? 'text-purple-100' : 'text-gray-600'}>
                          /{billingCycle === 'monthly' ? 'mo' : 'yr'}
                        </span>
                      </>
                    )}
                  </div>
                  )}
                  {plan.monthlyPrice > 0 && (
                    <div className={`mt-2 w-fit rounded-full px-2.5 py-0.5 text-xs font-bold ${plan.popular ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                      {plan.days ? underPerDay(plan.monthlyPrice, plan.days) : billingCycle === 'yearly' ? underPerDay(plan.monthlyPrice * 10, 365) : underPerDay(plan.monthlyPrice)}
                    </div>
                  )}
                </div>

                <ul className="mb-6 flex-1 space-y-2.5 text-sm">
                  {plan.features.map((feature, fIndex) => (
                    <li key={fIndex} className="flex items-start gap-3">
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                        plan.popular ? 'bg-white/20' : 'bg-green-100'
                      }`}>
                        <Check className={`w-3 h-3 ${plan.popular ? 'text-white' : 'text-green-600'}`} />
                      </div>
                      <span className={plan.popular ? 'text-purple-50' : 'text-gray-700'}>{feature}</span>
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => handleSelectPlan(plan.name)}
                  className={`w-full py-3 rounded-xl text-sm font-bold transition-all duration-200 flex items-center justify-center gap-2 ${
                    plan.popular
                      ? 'bg-white text-purple-700 hover:bg-gray-100 shadow-lg'
                      : 'bg-[#6047f5] text-white hover:shadow-xl hover:scale-105'
                  }`}
                >
                  {billingCycle === 'yearly' && plan.monthlyPrice > 0 && !plan.days
                    ? `Get ${plan.name} (₹${(plan.monthlyPrice * 10).toLocaleString('en-IN')}/yr)`
                    : plan.cta}
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 bg-gradient-to-br from-slate-50 to-white border-y border-gray-200">
        <div className="max-w-5xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-8">
            <div className="inline-block px-4 py-2 bg-green-100 rounded-full text-green-700 text-sm font-semibold mb-4">
              Billing Transparency
            </div>
            <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-3">Exactly what is charged and what is not</h2>
            <p className="text-lg text-gray-600">
              Compare tools on billing clarity. AutoApply CV records charge intent only on successful submit outcomes.
            </p>
          </div>

          <div className="rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-sm">
            {billingRules.map((rule, index) => (
              <div
                key={rule.event}
                className={`grid md:grid-cols-[1.2fr_0.45fr_1.35fr] gap-3 px-5 py-4 ${index === billingRules.length - 1 ? '' : 'border-b border-gray-100'}`}
              >
                <div className="font-semibold text-gray-900">{rule.event}</div>
                <div>
                  {rule.charged ? (
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-green-700 bg-green-100 px-2.5 py-1 rounded-full">
                      <Check className="w-3.5 h-3.5" />
                      Charged
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-700 bg-gray-100 px-2.5 py-1 rounded-full">
                      <X className="w-3.5 h-3.5" />
                      Not Charged
                    </span>
                  )}
                </div>
                <div className="text-gray-600">{rule.note}</div>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-2xl overflow-hidden border border-gray-200 bg-white">
            <MediaSlot
              imageSrc={mediaAssets.billingEvidenceImageSrc}
              width={1280}
              height={507}
              videoSrc={mediaAssets.billingEvidenceVideoSrc}
              className="w-full h-[260px] object-cover"
              placeholderTitle="Billing evidence media"
              placeholderHint="Add log screenshot or 15-20s clip showing charged vs skipped outcomes in real runs."
              videoControls
            />
          </div>
        </div>
      </section>

      {/* What each plan unlocks, with links to the feature pages */}
      <section className="py-16 bg-white">
        <div className="max-w-4xl mx-auto px-6 lg:px-8">
          <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-6 text-center">What does each plan unlock?</h2>
          <div className="space-y-4 text-lg text-gray-600 leading-relaxed">
            <p>
              Every plan uses the same{' '}
              <Link to="/auto-apply-chrome-extension" className="font-semibold text-purple-700 hover:underline">auto apply Chrome extension</Link>.
              It runs the{' '}
              <Link to="/auto-apply-linkedin" className="font-semibold text-purple-700 hover:underline">LinkedIn auto apply bot</Link>{' '}
              for Easy Apply jobs,{' '}
              <Link to="/naukri-auto-apply" className="font-semibold text-purple-700 hover:underline">Naukri auto apply</Link>{' '}
              with recruiter chatbot answers, and{' '}
              <Link to="/indeed-auto-apply" className="font-semibold text-purple-700 hover:underline">Indeed auto apply</Link>{' '}
              for "Easily apply" jobs. Free gives you 3 applies a day, and Starter makes it unlimited.
            </p>
            <p>
              Pro adds{' '}
              <Link to="/hr-whatsapp-contacts" className="font-semibold text-purple-700 hover:underline">HR WhatsApp contacts</Link>{' '}
              (every recruiter contact matching your roles) and{' '}
              <Link to="/interview-call-ai" className="font-semibold text-purple-700 hover:underline">Interview Call AI</Link>{' '}
              for live answers in interview calls. Placement agencies can manage many candidates with{' '}
              <Link to="/recruitment-agency" className="font-semibold text-purple-700 hover:underline">team plans for recruitment agencies</Link>.
            </p>
            <p>
              Not sure yet? Read the{' '}
              <Link to="/features" className="font-semibold text-purple-700 hover:underline">full feature list</Link>, the{' '}
              <Link to="/faq" className="font-semibold text-purple-700 hover:underline">auto apply FAQ</Link> or the{' '}
              <Link to="/help-center" className="font-semibold text-purple-700 hover:underline">help center</Link>.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ (same list as the FAQPage JSON-LD in seoConfig) */}
      <section className="py-16 bg-white">
        <div className="max-w-4xl mx-auto px-6 lg:px-8">
          <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-8 text-center">Pricing questions</h2>
          <FaqList faqs={PRICING_FAQS} />
        </div>
      </section>

      <section className="py-24 bg-[#6047f5] text-white">
        <div className="max-w-4xl mx-auto px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/20 backdrop-blur-sm rounded-full text-sm font-semibold mb-8">
            <Sparkles className="w-4 h-4" />
            Join 50,000+ Engineers
          </div>

          <h2 className="text-4xl lg:text-5xl font-bold mb-6">Start your journey today</h2>

          <p className="text-xl text-purple-100 mb-12">Free starts at ₹0 with 3/day. Starter is ₹99 for 7 unlimited days. Pro is ₹499/month.</p>

          <button
            onClick={() => handleSelectPlan('Free')}
            className="px-10 py-5 bg-white text-purple-700 rounded-xl font-bold text-lg hover:bg-gray-100 shadow-2xl hover:-translate-y-px transition-all duration-200 inline-flex items-center gap-2"
          >
            Start Free (₹0)
            <ArrowRight className="w-5 h-5" />
          </button>

          <div className="flex flex-wrap justify-center items-center gap-8 mt-12 pt-12 border-t border-white/20">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5" />
              <span className="text-sm">Secure Payments</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5" />
              <span className="text-sm">Yearly Plans: 2 Months Free</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-5 h-5" />
              <span className="text-sm">Cancel Anytime</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
