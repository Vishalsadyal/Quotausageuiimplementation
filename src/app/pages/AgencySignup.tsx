import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Building2, Check, Eye, EyeOff, Loader2, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { startTeamPurchase } from 'src/lib/plan-checkout';

// Agency signup (/agency-signup): a separate sign-up for placement agencies and consultants. Creates the account
// (or uses the signed-in one) and opens the team dashboard on the free agency plan: 3 candidates, each with their
// own free 3 applications a day. ?plan=team50|team150|team300 (from the pricing page) opens the payment next.

type TeamPlan = 'team50' | 'team150' | 'team300';
const PLAN_LABEL: Record<TeamPlan, string> = { team50: 'Team 50 (₹5,000/month)', team150: 'Team 150 (₹13,500/month)', team300: 'Team 300 (₹24,000/month)' };

const FREE_FEATURES = [
  'Team dashboard for all your candidates',
  'Add up to 3 candidates free',
  '3 free applications a day for each candidate',
  'CV and spreadsheet import',
  'Saved Naukri, LinkedIn and Indeed logins',
  'Upgrade any time to Team 50, 150 or 300',
];

type FormKey = 'name' | 'agencyName' | 'email' | 'phone' | 'password';

/** Field errors (empty object = valid). Signed-in owners only fill the agency name. */
function validate(form: Record<FormKey, string>, signedIn: boolean): Partial<Record<FormKey, string>> {
  const errors: Partial<Record<FormKey, string>> = {};
  const agency = form.agencyName.trim();
  if (agency.length < 2) errors.agencyName = 'Enter your agency name (at least 2 characters).';
  else if (agency.length > 80) errors.agencyName = 'Keep the agency name under 80 characters.';
  else if (!/[a-z]/i.test(agency)) errors.agencyName = 'The agency name needs some letters.';
  if (signedIn) return errors;

  const name = form.name.trim();
  if (name.length < 2) errors.name = 'Enter your full name.';
  else if (!/^[\p{L} .'-]+$/u.test(name)) errors.name = 'Use letters only in your name.';

  const email = form.email.trim();
  if (!email) errors.email = 'Enter your email.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email, like you@agency.com.';

  const digits = form.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
  if (!form.phone.trim()) errors.phone = 'Enter your WhatsApp number.';
  else if (!/^[6-9]\d{9}$/.test(digits)) errors.phone = 'Enter a 10-digit Indian mobile number (starts with 6–9).';

  const pw = form.password;
  if (pw.length < 8) errors.password = 'Use at least 8 characters.';
  else if (!/[a-z]/i.test(pw) || !/\d/.test(pw)) errors.password = 'Use at least one letter and one number.';
  return errors;
}

async function startFreeTeam(agencyName: string) {
  const res = await fetch('/api/team/start', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ agencyName }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(body?.message || 'Could not create your agency');
}

export default function AgencySignup() {
  const { user, isAuthenticated, signup } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const planParam = params.get('plan');
  const plan = (['team50', 'team150', 'team300'].includes(String(planParam)) ? planParam : null) as TeamPlan | null;
  const signedIn = isAuthenticated && user?.role === 'user';

  const [form, setForm] = useState({ name: '', agencyName: '', email: '', phone: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [touched, setTouched] = useState<Partial<Record<FormKey, boolean>>>({});
  const errors = validate(form, signedIn);
  const showError = (key: FormKey) => (touched[key] ? errors[key] : undefined);

  const finish = async (agencyName: string, prefill: { name?: string; email?: string; phone?: string }) => {
    await startFreeTeam(agencyName);
    if (plan) {
      const result = await startTeamPurchase(plan, { ...prefill, agencyName });
      if (result.status === 'paid') toast.success('Payment received. Your team plan is active.');
      else if (result.status === 'failed') toast.error(`${result.message} You are on the free agency plan for now.`);
    }
    navigate('/team');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    // Show every field's problem at once on submit.
    setTouched({ name: true, agencyName: true, email: true, phone: true, password: true });
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      if (signedIn) {
        await finish(form.agencyName.trim(), { name: user?.name, email: user?.email, phone: user?.phone });
      } else {
        await signup(form.name.trim(), form.email.trim(), form.password, form.phone.trim());
        await finish(form.agencyName.trim(), { name: form.name, email: form.email, phone: form.phone });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const field = (key: FormKey, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => {
    const err = showError(key);
    return (
      <label htmlFor={`ag-${key}`} className="block space-y-1">
        <span className="text-sm font-semibold text-gray-700">{label}</span>
        <input
          id={`ag-${key}`}
          value={form[key]}
          aria-invalid={Boolean(err)}
          aria-describedby={err ? `ag-${key}-err` : undefined}
          onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
          onBlur={() => setTouched((t) => ({ ...t, [key]: true }))}
          className={`w-full rounded-xl border bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-4 ${
            err ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : 'border-gray-300 focus:border-emerald-600 focus:ring-emerald-600/10'
          }`}
          {...props}
        />
        {err && (
          <span id={`ag-${key}-err`} className="block text-xs font-medium text-rose-700">
            {err}
          </span>
        )}
      </label>
    );
  };

  return (
    <div className="dashboard-compact min-h-screen bg-gradient-to-br from-emerald-50 via-white to-teal-50 px-4 py-10 sm:px-6">
      <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <div className="space-y-5 lg:pt-6">
          <Link to="/" className="flex w-fit items-center gap-2">
            <img src="/logos/android-chrome-192x192.png" alt="AutoApply CV" className="h-9 w-9 rounded-xl" />
            <span className="text-lg font-bold text-gray-900">AutoApply CV</span>
          </Link>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
              <Building2 className="h-3.5 w-3.5" /> For agencies and placement consultants
            </span>
          </div>
          <h1 className="text-3xl font-extrabold leading-tight text-gray-900">Run all your candidates' job searches from one dashboard</h1>
          <p className="text-gray-600">Start free with 3 candidates. No card needed. Upgrade when you need more candidates.</p>
          <ul className="space-y-2.5">
            {FREE_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm text-gray-700">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100">
                  <Check className="h-3 w-3 text-emerald-700" />
                </span>
                {f}
              </li>
            ))}
          </ul>
          <Link to="/pricing?for=agency" className="inline-block text-sm font-semibold text-emerald-800 hover:underline">
            See team plans and prices
          </Link>
        </div>

        <form onSubmit={submit} noValidate className="space-y-4 rounded-3xl border border-gray-200 bg-white p-6 shadow-xl sm:p-8">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{signedIn ? 'Create your agency' : 'Create your agency account'}</h2>
            <p className="text-sm text-gray-500">
              {plan ? `After this you'll pay for ${PLAN_LABEL[plan]}.` : 'Free agency plan: 3 candidates, 3 applications a day each.'}
            </p>
          </div>

          {signedIn && (
            <div className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-700">
              <Users className="h-4 w-4 text-gray-500" /> Signed in as <b className="truncate">{user?.email}</b>
            </div>
          )}

          {field('agencyName', 'Agency name', { placeholder: 'Sharma Career Consultants', required: true, maxLength: 80 })}
          {!signedIn && (
            <>
              {field('name', 'Your name', { required: true, autoComplete: 'name' })}
              <div className="grid gap-4 sm:grid-cols-2">
                {field('email', 'Email', { type: 'email', required: true, autoComplete: 'email' })}
                {field('phone', 'WhatsApp number', { required: true, autoComplete: 'tel', placeholder: '98765 43210' })}
              </div>
              <label htmlFor="ag-password" className="block space-y-1">
                <span className="text-sm font-semibold text-gray-700">Password</span>
                <div className="relative">
                  <input
                    id="ag-password"
                    type={showPw ? 'text' : 'password'}
                    value={form.password}
                    minLength={8}
                    required
                    autoComplete="new-password"
                    aria-invalid={Boolean(showError('password'))}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                    className={`w-full rounded-xl border bg-white px-4 py-2.5 pr-11 text-sm focus:outline-none focus:ring-4 ${
                      showError('password') ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : 'border-gray-300 focus:border-emerald-600 focus:ring-emerald-600/10'
                    }`}
                  />
                  <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" aria-label={showPw ? 'Hide password' : 'Show password'}>
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {showError('password') ? (
                  <span className="block text-xs font-medium text-rose-700">{showError('password')}</span>
                ) : (
                  <span className="text-xs text-gray-500">At least 8 characters, with a letter and a number.</span>
                )}
              </label>
            </>
          )}

          {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200">{error}</div>}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white shadow-lg hover:bg-emerald-800 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {plan ? 'Create agency and pay' : 'Create free agency account'}
          </button>

          {!signedIn ? (
            <p className="text-center text-sm text-gray-600">
              Already have an account?{' '}
              <Link to={`/login?next=${encodeURIComponent(`/agency-signup${plan ? `?plan=${plan}` : ''}`)}`} className="font-semibold text-emerald-800 hover:underline">
                Log in
              </Link>{' '}
              and we'll add the agency to it.
            </p>
          ) : null}
          <p className="text-center text-xs text-gray-400">
            Looking for a job yourself?{' '}
            <Link to="/signup" className="font-semibold text-gray-600 hover:underline">
              Job seeker sign up
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
