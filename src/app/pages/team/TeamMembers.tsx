import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Copy, KeyRound, Link2, Loader2, Mail, MessageCircle, Pencil, RefreshCw, ShieldCheck, Trash2, UserPlus, Users, X } from 'lucide-react';
import { Checkbox } from './CandidateTable';
import { fmtDate, fmtRelative, teamApi, useTeam } from './teamApi';
import { Avatar } from './ui';
import { ReportButton } from './ReportButton';
import { AppLoader } from '../../components/AppLoader';

// Team > Members: agency staff. Owner adds people (invite link, or a login they create), changes roles, resends
// invites, sends new login details and removes people. Managers can view. Seats include the owner.

type Member = {
  id: string;
  name: string;
  email: string;
  role: 'manager' | 'recruiter';
  status: 'invited' | 'active';
  joinedAt: string | null;
  invitedAt: string;
  inviteExpiresAt: string | null;
  lastActiveAt?: string | null;
  assigned: number;
  createdLogin: boolean;
};
type MembersData = { seats: { total: number; used: number }; owner: { name: string; email: string } | null; unassigned: number; members: Member[] };
type Result =
  | { mode: 'invite'; inviteUrl: string; emailed: boolean; message: string; mailSubject: string; email: string }
  | { mode: 'create'; email: string; password: string; loginUrl: string; emailed: boolean; message: string; mailSubject: string; whatsappUrl: string | null };

/** Invite sent / invite expired / joined, and for joined people: online now or last seen. */
function MemberStatus({ m }: { m: Member }) {
  if (m.status !== 'active') {
    const expired = m.inviteExpiresAt ? new Date(m.inviteExpiresAt).getTime() < Date.now() : false;
    return (
      <div className="space-y-0.5">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${expired ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${expired ? 'bg-rose-500' : 'bg-amber-500'}`} />
          {expired ? 'Invite expired' : 'Invite sent'}
        </span>
        <div className="text-[11px] text-gray-500">
          {expired ? 'Resend a new link' : `Sent ${fmtRelative(m.invitedAt)}${m.inviteExpiresAt ? ` · valid till ${fmtDate(m.inviteExpiresAt)}` : ''}`}
        </div>
      </div>
    );
  }
  const seenMs = m.lastActiveAt ? Date.now() - new Date(m.lastActiveAt).getTime() : null;
  const online = seenMs !== null && seenMs < 20 * 60 * 1000;
  return (
    <div className="space-y-0.5">
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${online ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-700'}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${online ? 'animate-pulse bg-emerald-500' : 'bg-gray-400'}`} />
        {online ? 'Online' : 'Joined'}
      </span>
      <div className="text-[11px] text-gray-500" title={m.joinedAt ? `Joined ${fmtDate(m.joinedAt)}` : ''}>
        {online ? 'Active now' : m.lastActiveAt ? `Last seen ${fmtRelative(m.lastActiveAt)}` : m.joinedAt ? `Joined ${fmtDate(m.joinedAt)} · not logged in yet` : 'Not logged in yet'}
      </div>
    </div>
  );
}

/** Edit a staff member: name and role; email only while the invite is not accepted (a joined person's email is their login). */
function EditMemberDialog({ member, onClose, onSaved }: { member: Member; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(member.name);
  const [email, setEmail] = useState(member.email);
  const [role, setRole] = useState<Member['role']>(member.role);
  const [resend, setResend] = useState(true);
  const [busy, setBusy] = useState(false);
  const invited = member.status !== 'active';
  const emailChanged = invited && email.trim().toLowerCase() !== member.email.toLowerCase();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await teamApi(`/api/team/members/${member.id}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'update', name: name.trim(), role, ...(emailChanged ? { email: email.trim() } : {}) }),
      });
      if (emailChanged && resend) {
        await teamApi(`/api/team/members/${member.id}`, { method: 'POST', body: JSON.stringify({ action: 'resend', sendEmail: true }) });
        toast.success('Saved. A new invite was sent to the new email.');
      } else toast.success('Saved');
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="dashboard-compact fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={() => !busy && onClose()}>
      <form onSubmit={save} role="dialog" aria-modal="true" aria-label="Edit staff member" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Edit staff member</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-gray-700">Name</span>
          <input id="edit-member-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-gray-700">Email</span>
          <input
            id="edit-member-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={!invited}
            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100 disabled:bg-gray-50 disabled:text-gray-500"
          />
          <span className="mt-1 block text-[11px] text-gray-500">
            {invited ? 'Changing it stops the old invite link.' : 'This is their login, so only they can change it from their own account.'}
          </span>
        </label>
        {emailChanged && (
          <div className="flex items-center gap-2 text-xs text-gray-700">
            <Checkbox label="Send a new invite to the new email" checked={resend} onChange={setResend} />
            <span aria-hidden="true">Send a new invite to the new email</span>
          </div>
        )}
        <div>
          <span className="mb-1 block text-xs font-semibold text-gray-700">Role</span>
          <div className="grid grid-cols-2 gap-2">
            {(['recruiter', 'manager'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`rounded-xl border p-2.5 text-left ${role === r ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-100' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <div className="text-sm font-bold text-gray-900">{ROLE_INFO[r].label}</div>
                <div className="text-[11px] text-gray-500">{ROLE_INFO[r].text}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100">
            Cancel
          </button>
          <button type="submit" disabled={busy || !name.trim()} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

const ROLE_INFO = {
  manager: { label: 'Manager', text: 'All candidates, assigning, team numbers. No billing.' },
  recruiter: { label: 'Recruiter', text: 'Only the candidates assigned to them.' },
} as const;

async function copy(text: string, done = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error('Could not copy. Select the text and copy it.');
  }
}
const mailto = (to: string, subject: string, body: string) => `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

function ResultPanel({ result, onDone }: { result: Result; onDone: () => void }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
        {result.mode === 'invite'
          ? result.emailed
            ? `Invite emailed to ${result.email}. You can also copy the link below.`
            : `Invite link ready for ${result.email}. Send it to them: it works for 7 days, once.`
          : result.emailed
            ? `Login created and emailed to ${result.email}. The password is shown only now.`
            : `Login created for ${result.email}. The password is shown only now: send it to them.`}
      </div>
      {result.mode === 'invite' ? (
        <div className="flex gap-2">
          <input readOnly value={result.inviteUrl} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 font-mono text-xs" aria-label="Invite link" />
          <button onClick={() => void copy(result.inviteUrl, 'Invite link copied')} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
            <Copy className="h-4 w-4" /> Copy
          </button>
        </div>
      ) : (
        <div className="grid gap-2 rounded-xl border border-gray-200 bg-white p-3 font-mono text-sm sm:grid-cols-3">
          <div className="break-all"><span className="block font-sans text-[11px] text-gray-500">Login</span>{result.loginUrl}</div>
          <div className="break-all"><span className="block font-sans text-[11px] text-gray-500">Email</span>{result.email}</div>
          <div><span className="block font-sans text-[11px] text-gray-500">Password</span><span className="select-all font-bold">{result.password}</span></div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => void copy(result.message, 'Message copied')} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-gray-50">
          <Copy className="h-4 w-4" /> Copy message
        </button>
        <a href={mailto(result.email, result.mailSubject, result.message)} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-gray-50">
          <Mail className="h-4 w-4" /> Open in my email
        </a>
        {result.mode === 'create' && result.whatsappUrl && (
          <a href={result.whatsappUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F8F4E] px-3 py-2 text-sm font-semibold text-white">
            <MessageCircle className="h-4 w-4" /> Send on WhatsApp
          </a>
        )}
        <button onClick={onDone} className="ml-auto rounded-xl px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100">
          Done
        </button>
      </div>
    </div>
  );
}

function AddMemberDialog({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [mode, setMode] = useState<'invite' | 'create'>('invite');
  const [form, setForm] = useState({ name: '', email: '', phone: '', role: 'recruiter' as 'manager' | 'recruiter', sendEmail: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const email = form.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return setError('Enter a valid email.');
    if (mode === 'create' && form.name.trim().length < 2) return setError("Enter the person's name.");
    if (mode === 'create' && form.phone.trim() && !/^[6-9]\d{9}$/.test(form.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))) {
      return setError('Enter a 10-digit mobile number, or leave it empty.');
    }
    setBusy(true);
    try {
      const res = await teamApi<Record<string, unknown>>('/api/team/members', {
        method: 'POST',
        body: JSON.stringify({ mode, email, name: form.name.trim(), role: form.role, phone: form.phone.trim(), sendEmail: form.sendEmail }),
      });
      setResult({ ...(res as object), email } as Result);
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add this person');
    } finally {
      setBusy(false);
    }
  };

  const input = (key: 'name' | 'email' | 'phone', label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label htmlFor={`mem-${key}`} className="block space-y-1">
      <span className="text-xs font-semibold text-gray-700">{label}</span>
      <input
        id={`mem-${key}`}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-4 focus:ring-emerald-600/10"
        {...props}
      />
    </label>
  );

  return createPortal(
    <div className="dashboard-compact fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Add a team member" className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
          <h2 className="text-lg font-bold text-gray-900">Add a team member</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5">
          {result ? (
            <ResultPanel result={result} onDone={onClose} />
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <div className="grid grid-cols-2 overflow-hidden rounded-xl border-2 border-gray-200 text-sm font-semibold">
                {(
                  [
                    ['invite', 'Invite by link', Link2],
                    ['create', 'Create login', KeyRound],
                  ] as const
                ).map(([key, label, Icon], i) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMode(key)}
                    className={`flex items-center justify-center gap-1.5 py-2 ${i ? 'border-l-2 border-gray-200' : ''} ${mode === key ? 'bg-emerald-700 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
                  >
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-500">
                {mode === 'invite'
                  ? 'They get a link (7 days) and join with their own account, new or existing. Their password stays theirs.'
                  : 'You make their account now and get a temporary password to send them. Use this when they have no account yet.'}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {input('name', mode === 'create' ? 'Name' : 'Name (optional)', { placeholder: 'Priya Sharma' })}
                {input('email', 'Email', { type: 'email', placeholder: 'priya@agency.com', required: true })}
                {mode === 'create' && input('phone', 'WhatsApp (optional)', { placeholder: '98765 43210', inputMode: 'tel' })}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(['recruiter', 'manager'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, role: r }))}
                    className={`rounded-xl border p-3 text-left ${form.role === r ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-600/20' : 'border-gray-200 hover:border-gray-300'}`}
                  >
                    <div className="text-sm font-bold text-gray-900">{ROLE_INFO[r].label}</div>
                    <div className="text-xs text-gray-600">{ROLE_INFO[r].text}</div>
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input id="mem-send-email" type="checkbox" checked={form.sendEmail} onChange={(e) => setForm((f) => ({ ...f, sendEmail: e.target.checked }))} className="h-4 w-4 accent-emerald-700" />
                Email it to them as well
              </label>
              {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200">{error}</div>}
              <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === 'invite' ? 'Create invite' : 'Create login'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function TeamMembers() {
  const { data, reload } = useTeam();
  const isOwner = (data.viewer?.role ?? 'owner') === 'owner';
  const [m, setM] = useState<MembersData | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  // Bulk actions (owner): tick people, then change role / resend invites / remove.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState<string | null>(null);
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false);
  const togglePick = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const runBulk = async (key: string, pick: (x: MembersData['members'][number]) => boolean, body: Record<string, unknown>, done: (n: number) => string) => {
    const targets = (m?.members ?? []).filter((x) => picked.has(x.id) && pick(x));
    if (!targets.length) {
      toast.info('Nothing to change for the people you picked');
      return;
    }
    setBulkBusy(key);
    const results = await Promise.allSettled(
      targets.map((x) => teamApi(`/api/team/members/${x.id}`, { method: 'POST', body: JSON.stringify(body) })),
    );
    const okCount = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.length - okCount;
    if (okCount) toast.success(done(okCount));
    if (failed) toast.error(`${failed} could not be updated`);
    setPicked(new Set());
    setConfirmBulkRemove(false);
    setBulkBusy(null);
    await Promise.all([load(), reload()]);
  };

  const load = useCallback(async () => {
    try {
      setM(await teamApi<MembersData>('/api/team/members'));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the team');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  // Performance per staff member from their assigned candidates (applications on those candidates' accounts).
  const perf = useMemo(() => {
    const map = new Map<string, { today: number; week: number; total: number }>();
    for (const c of data.candidates) {
      if (!c.assignedTo) continue;
      const p = map.get(c.assignedTo.id) || { today: 0, week: 0, total: 0 };
      p.today += c.applied.today;
      p.week += c.applied.week;
      p.total += c.applied.total;
      map.set(c.assignedTo.id, p);
    }
    return map;
  }, [data.candidates]);

  const act = async (id: string, body: Record<string, unknown>, done: string) => {
    setBusyId(id);
    try {
      const res = await teamApi<Record<string, unknown>>(`/api/team/members/${id}`, { method: 'POST', body: JSON.stringify(body) });
      toast.success(done);
      if (body.action === 'resend' && res.inviteUrl) setResult({ mode: 'invite', ...(res as object), email: m?.members.find((x) => x.id === id)?.email || '' } as Result);
      if (body.action === 'reset_password' && res.password) setResult({ mode: 'create', whatsappUrl: null, ...(res as object) } as Result);
      setConfirmRemove(null);
      await Promise.all([load(), reload()]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update');
    } finally {
      setBusyId(null);
    }
  };

  if (error) return <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>;
  if (!m)
    return (
      <AppLoader />
    );
  const seatsLeft = Math.max(0, m.seats.total - m.seats.used);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">Members</h1>
          <p className="text-sm text-gray-600">Your agency's staff. Recruiters see only the candidates you assign to them.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ReportButton />
          <div className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm">
            <span className="font-bold tabular-nums text-gray-900">{m.seats.used}</span>
            <span className="text-gray-500"> of {m.seats.total} seats used</span>
          </div>
          {isOwner &&
            (seatsLeft > 0 ? (
              <button onClick={() => setAdding(true)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800">
                <UserPlus className="h-4 w-4" /> Add member
              </button>
            ) : (
              <Link to="/team/settings#plan" className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600">
                Upgrade for more seats
              </Link>
            ))}
        </div>
      </div>

      {editing && <EditMemberDialog member={editing} onClose={() => setEditing(null)} onSaved={async () => void (await Promise.all([load(), reload()]))} />}
      {isOwner && picked.size > 0 && (
        <div className="sticky top-16 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-lg shadow-gray-900/5">
          <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900">
            <span className="grid h-5 min-w-5 place-items-center rounded-md bg-emerald-600 px-1 text-[11px] font-bold tabular-nums text-white">{picked.size}</span>
            selected
          </span>
          <span className="mx-1 hidden h-5 w-px bg-gray-200 sm:block" />
          {confirmBulkRemove ? (
            <>
              <span className="font-semibold text-gray-800">
                Remove {picked.size === 1 ? 'this person' : `these ${picked.size} people`}? Their candidates become unassigned.
              </span>
              <button
                onClick={() => void runBulk('remove', () => true, { action: 'remove' }, (n) => `${n} removed`)}
                disabled={bulkBusy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {bulkBusy === 'remove' && <Loader2 className="h-4 w-4 animate-spin" />} Yes, remove
              </button>
              <button onClick={() => setConfirmBulkRemove(false)} className="rounded-lg px-2.5 py-1.5 font-semibold text-gray-600 hover:bg-gray-100">
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => void runBulk('manager', (x) => x.role !== 'manager', { action: 'role', role: 'manager' }, (n) => `${n} made manager`)}
                disabled={bulkBusy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {bulkBusy === 'manager' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Make manager
              </button>
              <button
                onClick={() => void runBulk('recruiter', (x) => x.role !== 'recruiter', { action: 'role', role: 'recruiter' }, (n) => `${n} made recruiter`)}
                disabled={bulkBusy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {bulkBusy === 'recruiter' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />} Make recruiter
              </button>
              {m.members.some((x) => picked.has(x.id) && x.status === 'invited') && (
                <button
                  onClick={() => void runBulk('resend', (x) => x.status === 'invited', { action: 'resend', sendEmail: true }, (n) => `${n} invite${n === 1 ? '' : 's'} sent again`)}
                  disabled={bulkBusy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  {bulkBusy === 'resend' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Resend invites
                </button>
              )}
              <button
                onClick={() => setConfirmBulkRemove(true)}
                disabled={bulkBusy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" /> Remove
              </button>
            </>
          )}
          <button onClick={() => { setPicked(new Set()); setConfirmBulkRemove(false); }} aria-label="Clear selection" className="ml-auto rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-gray-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50/60 text-left text-[11px] uppercase tracking-wider text-gray-500">
              {isOwner && (
                <th className="w-10 pl-4 py-3">
                  {m.members.length > 0 && (
                    <Checkbox
                      label="Select all staff"
                      checked={m.members.every((x) => picked.has(x.id))}
                      indeterminate={m.members.some((x) => picked.has(x.id)) && !m.members.every((x) => picked.has(x.id))}
                      onChange={(on) => setPicked(on ? new Set(m.members.map((x) => x.id)) : new Set())}
                    />
                  )}
                </th>
              )}
              <th className="px-4 py-3 font-semibold">Person</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Candidates</th>
              <th className="px-4 py-3 text-right font-semibold">Today</th>
              <th className="px-4 py-3 text-right font-semibold">7 days</th>
              <th className="px-4 py-3 text-right font-semibold">Applied</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {m.owner && (
              <tr className="border-b border-gray-100">
                {isOwner && <td className="w-10 pl-4 py-3" />}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.owner.name} />
                    <div>
                      <div className="font-semibold text-gray-900">{m.owner.name}</div>
                      <div className="text-xs text-gray-500">{m.owner.email}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
                    <ShieldCheck className="h-3 w-3" /> Owner
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">Everything</td>
                <td className="px-4 py-3 text-right text-gray-500" title="Candidates not assigned to anyone">{m.unassigned} unassigned</td>
                <td colSpan={4} />
              </tr>
            )}
            {m.members.map((x) => {
              const p = perf.get(x.id) || { today: 0, week: 0, total: 0 };
              return (
                <tr key={x.id} className={`border-b border-gray-50 last:border-0 ${picked.has(x.id) ? 'bg-emerald-50/50' : ''}`}>
                  {isOwner && (
                    <td className="w-10 pl-4 py-3">
                      <Checkbox label={`Select ${x.name || x.email}`} checked={picked.has(x.id)} onChange={() => togglePick(x.id)} />
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={x.name || x.email} />
                      <div className="min-w-0">
                        <div className="font-semibold text-gray-900">{x.name || x.email.split('@')[0]}</div>
                        <div className="text-xs text-gray-500">{x.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {isOwner ? (
                      <select
                        id={`role-${x.id}`}
                        aria-label={`Role of ${x.email}`}
                        value={x.role}
                        disabled={busyId === x.id}
                        onChange={(e) => void act(x.id, { action: 'role', role: e.target.value }, 'Role changed')}
                        className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs font-semibold"
                      >
                        <option value="recruiter">Recruiter</option>
                        <option value="manager">Manager</option>
                      </select>
                    ) : (
                      <span className="text-xs font-semibold capitalize">{x.role}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <MemberStatus m={x} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/team/candidates?member=${x.id}`} className="font-semibold text-emerald-800 hover:underline">
                      {x.assigned}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right">{p.today}</td>
                  <td className="px-4 py-3 text-right">{p.week}</td>
                  <td className="px-4 py-3 text-right font-semibold">{p.total}</td>
                  <td className="px-4 py-3 text-right">
                    {isOwner &&
                      (confirmRemove === x.id ? (
                        <span className="inline-flex items-center gap-2 text-xs">
                          Remove?
                          <button onClick={() => void act(x.id, { action: 'remove' }, 'Removed')} className="rounded-md bg-rose-600 px-2 py-1 font-semibold text-white">
                            Yes
                          </button>
                          <button onClick={() => setConfirmRemove(null)} className="font-semibold text-gray-600">
                            No
                          </button>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          {x.status === 'invited' && (
                            <button onClick={() => void act(x.id, { action: 'resend', sendEmail: true }, 'Invite sent again')} disabled={busyId === x.id} title="New invite link (also emailed)" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                              <RefreshCw className="h-4 w-4" />
                            </button>
                          )}
                          {x.status === 'active' && x.createdLogin && (
                            <button onClick={() => void act(x.id, { action: 'reset_password' }, 'New login details ready')} disabled={busyId === x.id} title="New temporary password" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                              <KeyRound className="h-4 w-4" />
                            </button>
                          )}
                          <button onClick={() => setEditing(x)} title="Edit name, email or role" aria-label={`Edit ${x.name || x.email}`} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button onClick={() => setConfirmRemove(x.id)} title="Remove" className="rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </span>
                      ))}
                  </td>
                </tr>
              );
            })}
            {m.members.length === 0 && (
              <tr>
                <td colSpan={isOwner ? 9 : 8} className="px-4 py-10 text-center text-sm text-gray-500">
                  <Users className="mx-auto mb-2 h-7 w-7 text-gray-300" />
                  {m.seats.total > 1 ? 'No staff yet. Add a recruiter or manager to share the work.' : 'The free plan is for the owner only. Upgrade to add staff.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">Removing someone keeps their candidates: they go back to unassigned. Numbers are applications on the candidates assigned to each person.</p>

      {adding && <AddMemberDialog onClose={() => setAdding(false)} onAdded={() => void Promise.all([load(), reload()])} />}
      {result &&
        createPortal(
          <div className="dashboard-compact fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={() => setResult(null)}>
            <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <ResultPanel result={result} onDone={() => setResult(null)} />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
