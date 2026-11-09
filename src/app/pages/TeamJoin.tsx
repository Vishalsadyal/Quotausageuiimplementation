import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CheckCircle2, Loader2, LogOut, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// /team/join?t=... : someone invited to an agency team accepts here. Public page: it shows the invite, then asks the
// person to log in or sign up with the invited email, then joins with one click.

type Invite = { email: string; role: 'manager' | 'recruiter'; teamName: string; inviterName: string };

export default function TeamJoin() {
  const [params] = useSearchParams();
  const token = params.get('t') || '';
  const navigate = useNavigate();
  const { user, isBootstrapping, logout, refreshUser } = useAuth();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('This invite link is incomplete. Open the full link from your email or message.');
      return;
    }
    fetch(`/api/team/join?t=${encodeURIComponent(token)}`, { credentials: 'include' })
      .then((r) => r.json())
      .then((b) => (b?.success ? setInvite(b.data) : setError(b?.message || 'This invite does not work any more.')))
      .catch(() => setError('Could not load the invite. Check your internet and try again.'));
  }, [token]);

  const here = `/team/join?t=${encodeURIComponent(token)}`;
  const sameEmail = !!user && !!invite && user.email.toLowerCase() === invite.email.toLowerCase();

  const join = async () => {
    setJoining(true);
    setError('');
    try {
      const r = await fetch('/api/team/join', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const b = await r.json().catch(() => null);
      if (!r.ok || !b?.success) throw new Error(b?.message || 'Could not join');
      await refreshUser().catch(() => undefined);
      navigate('/team', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not join');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="dashboard-compact flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-sky-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
          <Users className="h-6 w-6" />
        </div>
        {!invite && !error && <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />}
        {invite && (
          <div className="space-y-4">
            <div>
              <h1 className="text-xl font-extrabold text-gray-900">Join {invite.teamName}</h1>
              <p className="mt-1 text-sm text-gray-600">
                {invite.inviterName} invited <span className="font-semibold text-gray-900">{invite.email}</span> as a{' '}
                <span className="font-semibold">{invite.role === 'manager' ? 'manager' : 'recruiter'}</span>.
              </p>
            </div>
            <ul className="space-y-1.5 text-sm text-gray-700">
              {(invite.role === 'manager'
                ? ['See and manage all candidates', 'Assign candidates to recruiters', 'Team numbers and reports']
                : ['Work on the candidates assigned to you', 'Run applications with the extension', 'Track your numbers']
              ).map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> {t}
                </li>
              ))}
            </ul>

            {isBootstrapping ? (
              <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
            ) : !user ? (
              <div className="space-y-2">
                <p className="text-sm text-gray-600">Log in or create an account with {invite.email} to accept.</p>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to={`/login?next=${encodeURIComponent(here)}&email=${encodeURIComponent(invite.email)}`}
                    className="rounded-xl bg-emerald-700 py-2.5 text-center text-sm font-bold text-white hover:bg-emerald-800"
                  >
                    Log in
                  </Link>
                  <Link
                    to={`/signup?next=${encodeURIComponent(here)}&email=${encodeURIComponent(invite.email)}`}
                    className="rounded-xl border border-gray-300 py-2.5 text-center text-sm font-bold text-gray-800 hover:bg-gray-50"
                  >
                    Create account
                  </Link>
                </div>
              </div>
            ) : sameEmail ? (
              <button
                onClick={() => void join()}
                disabled={joining}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {joining && <Loader2 className="h-4 w-4 animate-spin" />} Accept and open the team
              </button>
            ) : (
              <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                <p>
                  You are logged in as <span className="font-semibold">{user.email}</span>. This invite is for{' '}
                  <span className="font-semibold">{invite.email}</span>.
                </p>
                <button
                  onClick={() => {
                    logout();
                    navigate(`/login?next=${encodeURIComponent(here)}&email=${encodeURIComponent(invite.email)}`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
                >
                  <LogOut className="h-4 w-4" /> Log out and switch account
                </button>
              </div>
            )}
          </div>
        )}
        {error && (
          <div className="mt-3 space-y-3">
            {!invite && <h1 className="text-xl font-extrabold text-gray-900">Invite not available</h1>}
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200">{error}</div>
            {!invite && (
              <Link to="/" className="inline-block text-sm font-semibold text-emerald-800 hover:underline">
                Go to the home page
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
