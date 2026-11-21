import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CheckCircle2, Loader2, LogOut } from 'lucide-react';

// /team/leave?t=... : "Not you, or don't want this?" from the "agency added you" email. One click leaves that agency;
// the account itself, CV and applications stay. Needs a button (not on open) so link scanners can't trigger it.
export default function TeamLeave() {
  const [params] = useSearchParams();
  const token = params.get('t') || '';
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');

  const leave = async () => {
    setState('busy');
    try {
      const r = await fetch('/api/team/leave', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
      const b = await r.json().catch(() => null);
      if (!r.ok || !b?.success) throw new Error(b?.message || 'Could not leave');
      setMsg(b.data?.left ? `You left ${b.data.teamName}. Your account, CV and applications are unchanged.` : 'You are not in that agency any more.');
      setState('done');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not leave');
      setState('error');
    }
  };

  return (
    <div className="dashboard-compact flex min-h-screen items-center justify-center bg-gradient-to-br from-gray-50 via-white to-emerald-50 px-4 py-12">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        {state === 'done' ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <p className="text-sm text-gray-700">{msg}</p>
            <Link to="/dashboard" className="inline-block text-sm font-semibold text-emerald-800 hover:underline">
              Go to my dashboard
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-extrabold text-gray-900">Leave this agency?</h1>
            <p className="text-sm text-gray-600">An agency added your AutoApply CV account to their team. If you didn't ask for this, leave with one click. Your account, CV and past applications stay exactly as they are.</p>
            {state === 'error' && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200">{msg}</div>}
            <button onClick={() => void leave()} disabled={!token || state === 'busy'} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50">
              {state === 'busy' ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />} Leave the agency
            </button>
          </>
        )}
      </div>
    </div>
  );
}
