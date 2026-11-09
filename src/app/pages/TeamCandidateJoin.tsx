import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CheckCircle2, Loader2, LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// /team/candidate-join?t=... : an agency asked someone who already has an AutoApply CV account to join as a
// candidate. Public page: shows who is asking, then the person logs in to their own account and taps Allow.

type Info = { teamName: string; email: string; maskedEmail: string; brandColor: string };

export default function TeamCandidateJoin() {
  const [params] = useSearchParams();
  const token = params.get('t') || '';
  const navigate = useNavigate();
  const { user, isBootstrapping, logout, refreshUser } = useAuth();
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('This link is incomplete. Open the full link from your email or message.');
      return;
    }
    fetch(`/api/team/candidate-join?t=${encodeURIComponent(token)}`, { credentials: 'include' })
      .then((r) => r.json())
      .then((b) => (b?.success ? setInfo(b.data) : setError(b?.message || 'This link does not work any more.')))
      .catch(() => setError('Could not load the request. Check your internet and try again.'));
  }, [token]);

  const here = `/team/candidate-join?t=${encodeURIComponent(token)}`;
  const sameEmail = !!user && !!info && user.email.toLowerCase() === info.email.toLowerCase();
  const color = info?.brandColor && /^#[0-9a-fA-F]{6}$/.test(info.brandColor) ? info.brandColor : '#0E6B57';

  const allow = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/team/candidate-join', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const b = await r.json().catch(() => null);
      if (!r.ok || !b?.success) throw new Error(b?.message || 'Could not accept');
      setDone(true);
      await refreshUser().catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not accept');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dashboard-compact flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-sky-50 px-4 py-12">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
        <div className="px-6 py-4 text-lg font-bold text-white" style={{ background: color }}>
          {info?.teamName || 'Agency request'}
        </div>
        <div className="space-y-4 p-6">
          {!info && !error && <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />}
          {info && done && (
            <div className="space-y-3 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h1 className="text-xl font-extrabold text-gray-900">You're with {info.teamName}</h1>
              <p className="text-sm text-gray-600">They can now run your job search. Finish your profile so applications match you well.</p>
              <button onClick={() => navigate('/dashboard', { replace: true })} className="w-full rounded-xl py-2.5 text-sm font-bold text-white" style={{ background: color }}>
                Open my dashboard
              </button>
            </div>
          )}
          {info && !done && (
            <>
              <div>
                <h1 className="text-xl font-extrabold text-gray-900">{info.teamName} wants to help with your job search</h1>
                <p className="mt-1 text-sm text-gray-600">
                  For your account <span className="font-semibold text-gray-900">{info.maskedEmail}</span>.
                </p>
              </div>
              <ul className="space-y-1.5 text-sm text-gray-700">
                {[
                  'They apply to jobs for you on LinkedIn, Naukri and Indeed',
                  'Your password stays private and is never shared',
                  'Your CV, profile and past applications stay as they are',
                  'You can leave the agency any time',
                ].map((t) => (
                  <li key={t} className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {t}
                  </li>
                ))}
              </ul>

              {isBootstrapping ? (
                <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
              ) : !user ? (
                <div className="space-y-2">
                  <p className="text-sm text-gray-600">Log in to your AutoApply CV account to allow it.</p>
                  <Link
                    to={`/login?next=${encodeURIComponent(here)}&email=${encodeURIComponent(info.email)}`}
                    className="block rounded-xl py-2.5 text-center text-sm font-bold text-white"
                    style={{ background: color }}
                  >
                    Log in
                  </Link>
                  <Link to="/forgot-password" className="block text-center text-xs font-semibold text-gray-500 hover:underline">
                    Forgot your password?
                  </Link>
                </div>
              ) : sameEmail ? (
                <div className="space-y-2">
                  <button
                    onClick={() => void allow()}
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50"
                    style={{ background: color }}
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCheck className="h-4 w-4" />} Allow {info.teamName}
                  </button>
                  <Link to="/dashboard" className="block text-center text-xs font-semibold text-gray-500 hover:underline">
                    Not now
                  </Link>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                  <p>
                    You are logged in as <span className="font-semibold">{user.email}</span>. This request is for <span className="font-semibold">{info.maskedEmail}</span>.
                  </p>
                  <button
                    onClick={() => {
                      logout();
                      navigate(`/login?next=${encodeURIComponent(here)}&email=${encodeURIComponent(info.email)}`);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
                  >
                    <LogOut className="h-4 w-4" /> Log out and switch account
                  </button>
                </div>
              )}
            </>
          )}
          {error && (
            <div className="space-y-3">
              {!info && <h1 className="text-xl font-extrabold text-gray-900">Request not available</h1>}
              <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200">{error}</div>
              {!info && (
                <Link to="/" className="inline-block text-sm font-semibold text-emerald-800 hover:underline">
                  Go to the home page
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
