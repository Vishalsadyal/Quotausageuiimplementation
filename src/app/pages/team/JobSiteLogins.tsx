import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Lock, Trash2 } from 'lucide-react';
import { fmtDate, teamApi } from './teamApi';

// Team > Candidate > Job site logins: a separate username + password for Naukri, LinkedIn and Indeed.
// Saved encrypted on the candidate's account; the password is never sent back unless "Show" is clicked.

type Site = 'naukri' | 'linkedin' | 'indeed';
type Login = { site: Site; label: string; username: string; hasPassword: boolean; updatedAt: string | null };

const SITE_STYLE: Record<Site, { mark: string; bg: string }> = {
  naukri: { mark: 'N', bg: 'bg-[#2D6CDF]' },
  linkedin: { mark: 'in', bg: 'bg-[#0A66C2]' },
  indeed: { mark: 'i', bg: 'bg-[#003A9B]' },
};
const USER_HINT: Record<Site, string> = {
  naukri: 'Email or mobile used on Naukri',
  linkedin: 'Email or phone used on LinkedIn',
  indeed: 'Email used on Indeed',
};

function SiteCard({ candidateId, login, onSaved }: { candidateId: string; login: Login; onSaved: (logins: Login[]) => void }) {
  const [username, setUsername] = useState(login.username);
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState<'' | 'save' | 'remove' | 'reveal'>('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const style = SITE_STYLE[login.site];
  const url = `/api/team/candidates/${encodeURIComponent(candidateId)}/logins`;
  const dirty = username.trim() !== login.username || password.length > 0;

  useEffect(() => setUsername(login.username), [login.username]);

  const call = async <T,>(body: Record<string, unknown>) => teamApi<T>(url, { method: 'POST', body: JSON.stringify({ site: login.site, ...body }) });

  const save = async () => {
    if (username.trim().length < 3) {
      toast.error(`Enter the ${login.label} email or username`);
      return;
    }
    if (!login.hasPassword && !password) {
      toast.error(`Enter the ${login.label} password`);
      return;
    }
    setBusy('save');
    try {
      const res = await call<{ logins: Login[] }>({ action: 'save', username: username.trim(), password: password || undefined });
      setPassword('');
      setShowPw(false);
      onSaved(res.logins);
      toast.success(`${login.label} login saved`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy('');
    }
  };

  const reveal = async () => {
    setBusy('reveal');
    try {
      const res = await call<{ password: string }>({ action: 'reveal' });
      setPassword(res.password);
      setShowPw(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not show the password');
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    setBusy('remove');
    try {
      const res = await call<{ logins: Login[] }>({ action: 'remove' });
      setPassword('');
      setConfirmRemove(false);
      onSaved(res.logins);
      toast.success(`${login.label} login removed`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not remove');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3 transition-shadow focus-within:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <img src={`/brand/${login.site}.png`} alt="" width={32} height={32} className="h-8 w-8 rounded-lg object-contain" />
          <span className="font-semibold text-gray-900">{login.label}</span>
        </div>
        {login.hasPassword ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
            <CheckCircle2 className="h-3 w-3" /> Saved {fmtDate(login.updatedAt)}
          </span>
        ) : (
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-500">Not added</span>
        )}
      </div>

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-gray-600">Email / username</span>
        <input
          id={`login-${login.site}-user`}
          value={username}
          autoComplete="off"
          placeholder={USER_HINT[login.site]}
          onChange={(e) => setUsername(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />
      </label>

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-gray-600">Password</span>
        <div className="relative">
          <input
            id={`login-${login.site}-password`}
            type={showPw ? 'text' : 'password'}
            value={password}
            autoComplete="new-password"
            placeholder={login.hasPassword ? '•••••••• saved (type to change)' : `${login.label} password`}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-gray-300 py-2 pl-3 pr-10 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-700"
            aria-label={showPw ? 'Hide password' : 'Show password'}
          >
            {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </label>

      {confirmRemove ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
          Remove the saved {login.label} login?
          <button onClick={() => void remove()} disabled={busy !== ''} className="rounded-md bg-rose-600 px-2 py-1 font-semibold text-white disabled:opacity-50">
            {busy === 'remove' ? 'Removing…' : 'Remove'}
          </button>
          <button onClick={() => setConfirmRemove(false)} className="rounded-md px-2 py-1 font-semibold">
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void save()}
            disabled={busy !== '' || !dirty}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
          >
            {busy === 'save' && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
          </button>
          {login.hasPassword && (
            <>
              <button
                onClick={() => void reveal()}
                disabled={busy !== ''}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {busy === 'reveal' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />} Show saved password
              </button>
              <button
                onClick={() => setConfirmRemove(true)}
                className="ml-auto rounded-lg p-1.5 text-gray-400 hover:text-rose-600"
                aria-label={`Remove ${login.label} login`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function JobSiteLogins({ candidateId, candidateName }: { candidateId: string; candidateName: string }) {
  const [logins, setLogins] = useState<Login[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLogins((await teamApi<{ logins: Login[] }>(`/api/team/candidates/${encodeURIComponent(candidateId)}/logins`)).logins);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the logins');
    }
  }, [candidateId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Job site logins</h2>
          <p className="text-sm text-gray-600">{candidateName}'s own login for each site. Each site has its own password.</p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-gray-500">
          <Lock className="h-3.5 w-3.5" /> Stored encrypted. Only your team can see them.
        </span>
      </div>
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      ) : !logins ? (
        <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {logins.map((l) => (
            <SiteCard key={l.site} candidateId={candidateId} login={l} onSaved={setLogins} />
          ))}
        </div>
      )}
    </div>
  );
}
