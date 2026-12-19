import { useEffect, useMemo, useRef, useState } from 'react';
import { CV_ACCEPT } from './cvBulk';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { createPortal } from 'react-dom';
import { FileSpreadsheet, FileText, FileUp, Loader2, Pause, Play, Search, ShieldCheck, UserCheck, UserMinus, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { ReportButton } from './ReportButton';
import { CandidateTable } from './CandidateTable';
import { needsSetup, teamApi, useTeam, type TeamCandidateRow } from './teamApi';
import { Pager } from './ui';

const PAGE_SIZE = 25;

// Team > Candidates: every candidate, with search and quick filters.

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'setup', label: 'Need setup' },
  { key: 'behind', label: 'Behind today' },
  { key: 'paused', label: 'Paused' },
] as const;
type FilterKey = (typeof FILTERS)[number]['key'];

export default function TeamCandidates() {
  const { data, reload } = useTeam();
  const canAssign = data.viewer?.role !== 'recruiter';
  const staff = data.members ?? [];
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [assignTo, setAssignTo] = useState('');
  const [assigning, setAssigning] = useState(false);
  // "Remove from team": only the team link goes, the person's account stays.
  const [removing, setRemoving] = useState<TeamCandidateRow[] | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const removeCandidate = async () => {
    if (!removing?.length) return;
    setRemoveBusy(true);
    try {
      await teamApi('/api/team/candidates/bulk', { method: 'POST', body: JSON.stringify({ candidateIds: removing.map((r) => r.id), action: 'remove' }) });
      toast.success(
        removing.length === 1
          ? `${removing[0].name} removed from your team. Their account was not deleted.`
          : `${removing.length} candidates removed from your team. Their accounts were not deleted.`,
      );
      setSelected((s) => {
        const n = new Set(s);
        removing.forEach((r) => n.delete(r.id));
        return n;
      });
      setRemoving(null);
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not remove');
    } finally {
      setRemoveBusy(false);
    }
  };
  // CVs: one row's "Upload CV", or many CVs at once matched to candidates by the email / phone in them.
  // Each CV fills the profile and finishes the candidate's onboarding (server: src/lib/team-resume.ts).
  const singleCvRef = useRef<HTMLInputElement>(null);
  const bulkCvRef = useRef<HTMLInputElement>(null);
  const csvRef = useRef<HTMLInputElement>(null);
  const [cvFor, setCvFor] = useState<TeamCandidateRow | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [bulkCv, setBulkCv] = useState<{ done: number; total: number; results: Array<{ file: string; ok: boolean; text: string }> } | null>(null);
  const postCv = async (url: string, file: File) => {
    const fd = new FormData();
    fd.append('resume', file);
    fd.append('finishOnboarding', 'true');
    return teamApi<{ matched?: boolean; name?: string; onboarded: boolean; missing?: string[]; emails?: string[]; phones?: string[] }>(url, { method: 'POST', body: fd });
  };
  const uploadOne = async (file: File) => {
    const row = cvFor;
    if (!row) return;
    setUploadingId(row.id);
    try {
      const r = await postCv(`/api/team/candidates/${row.id}/resume`, file);
      toast.success(r.onboarded ? `${row.name}: CV saved and onboarding done` : `${row.name}: CV saved${r.missing?.length ? ` (still missing ${r.missing.join(', ')})` : ''}`);
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read this CV');
    } finally {
      setUploadingId(null);
      setCvFor(null);
    }
  };
  const uploadMany = async (files: File[]) => {
    // A spreadsheet here means "add these people": hand it to Add candidates (column matching, rows to check).
    const sheet = files.find((f) => /\.csv$/i.test(f.name));
    if (sheet) {
      try {
        sessionStorage.setItem('cpPendingCsv', JSON.stringify({ name: sheet.name, text: await sheet.text() }));
      } catch {
        toast.error('This file is too big to pass on. Open Add candidates and import it there.');
        return;
      }
      navigate('/team/add');
      return;
    }
    files = files.filter((f) => /\.(pdf|docx)$/i.test(f.name));
    if (!files.length) return toast.error('Pick CVs (PDF or DOCX) or a CSV spreadsheet');
    setBulkCv({ done: 0, total: files.length, results: [] });
    for (const file of files) {
      let res: { file: string; ok: boolean; text: string };
      try {
        const r = await postCv('/api/team/candidates/resume-match', file);
        res = r.matched
          ? { file: file.name, ok: true, text: `${r.name}${r.onboarded ? ': onboarding done' : r.missing?.length ? `: missing ${r.missing.join(', ')}` : ''}` }
          : { file: file.name, ok: false, text: `No candidate with ${[...(r.emails || []), ...(r.phones || [])].slice(0, 2).join(' / ') || 'the email or phone in this CV'}` };
      } catch (e) {
        res = { file: file.name, ok: false, text: e instanceof Error ? e.message : 'Could not read this CV' };
      }
      setBulkCv((b) => (b ? { ...b, done: b.done + 1, results: [...b.results, res] } : b));
    }
    await reload();
  };

  // Bulk pause / resume / consent for the ticked rows.
  const [bulkBusy, setBulkBusy] = useState<string | null>(null);
  const bulk = async (action: 'pause' | 'resume' | 'consent') => {
    if (!selected.size) return;
    setBulkBusy(action);
    try {
      const r = await teamApi<{ count: number }>('/api/team/candidates/bulk', { method: 'POST', body: JSON.stringify({ candidateIds: [...selected], action }) });
      const n = r.count;
      const plural = n === 1 ? 'candidate' : 'candidates';
      toast.success(
        action === 'pause' ? `${n} ${plural} paused` : action === 'resume' ? `${n} ${plural} resumed` : n ? `Consent recorded for ${n} ${plural}` : 'Consent was already recorded',
      );
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update');
    } finally {
      setBulkBusy(null);
    }
  };
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  // Old ?add=1 links (pop-up era) now go to the Add candidates page.
  const navigate = useNavigate();
  useEffect(() => {
    if (params.get('add') === '1') navigate('/team/add', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const filter = (FILTERS.some((f) => f.key === params.get('filter')) ? params.get('filter') : 'all') as FilterKey;
  // ?member=<id> | none : candidates of one staff member (owner / manager view).
  const member = canAssign ? params.get('member') || '' : '';
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const assign = async () => {
    if (!selected.size || !assignTo) return;
    setAssigning(true);
    try {
      await teamApi('/api/team/candidates/assign', {
        method: 'POST',
        body: JSON.stringify({ candidateIds: [...selected], memberId: assignTo === 'none' ? null : assignTo }),
      });
      const who = assignTo === 'none' ? 'unassigned' : `assigned to ${staff.find((s) => s.id === assignTo)?.name || 'them'}`;
      toast.success(`${selected.size} candidate${selected.size === 1 ? '' : 's'} ${who}`);
      setSelected(new Set());
      setAssignTo('');
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not assign');
    } finally {
      setAssigning(false);
    }
  };

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.candidates.filter((c) => {
      if (filter === 'setup' && !needsSetup(c)) return false;
      if (filter === 'behind' && (c.status !== 'active' || c.applied.today >= c.dailyCap)) return false;
      if (filter === 'paused' && c.status !== 'paused') return false;
      if (member === 'none' && c.assignedTo) return false;
      if (member && member !== 'none' && c.assignedTo?.id !== member) return false;
      if (!needle) return true;
      return [c.name, c.email, c.phone || '', c.targetRoles, c.city].some((v) => v.toLowerCase().includes(needle));
    });
  }, [data.candidates, filter, q, member]);

  // Back to page 1 when the search or filter changes; pages of 25 so 150+ candidates stay quick to scan.
  useEffect(() => setPage(1), [q, filter, member]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageRows = rows.slice((Math.min(page, totalPages) - 1) * PAGE_SIZE, Math.min(page, totalPages) * PAGE_SIZE);

  const count = (key: FilterKey) =>
    key === 'all'
      ? data.candidates.length
      : key === 'setup'
        ? data.candidates.filter(needsSetup).length
        : key === 'behind'
          ? data.candidates.filter((c) => c.status === 'active' && c.applied.today < c.dailyCap).length
          : data.candidates.filter((c) => c.status === 'paused').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-gray-900">Candidates</h1>
        <div className="flex flex-wrap items-center gap-2">
        <ReportButton memberId={member} />
        <button
          onClick={() => navigate('/team/cvs')}
          title="Upload a folder of CVs: each is matched to its candidate and attached (runs in the background)"
          className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 shadow-sm hover:bg-gray-50"
        >
          <FileText className="h-4 w-4" /> Upload CVs
        </button>
        <button
          onClick={() => csvRef.current?.click()}
          title="Add many candidates from a spreadsheet (you match the columns next)"
          className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 shadow-sm hover:bg-gray-50"
        >
          <FileSpreadsheet className="h-4 w-4" /> Import CSV
        </button>
        <input
          ref={csvRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            void uploadMany(files);
          }}
        />
        <input
          ref={singleCvRef}
          type="file"
          accept={CV_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void uploadOne(f);
            else setCvFor(null);
          }}
        />
        <Link
          to="/team/add"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800"
        >
          <UserPlus className="h-4 w-4" /> Add candidates
        </Link>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setParam('filter', f.key === 'all' ? '' : f.key)}
              className={`rounded-full border px-3 py-1 text-sm font-medium ${
                filter === f.key ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
              }`}
            >
              {f.label} <span className="tabular-nums opacity-70">{count(f.key)}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
        {canAssign && staff.length > 0 && (
          <select
            id="team-candidate-member"
            aria-label="Filter by staff member"
            value={member}
            onChange={(e) => setParam('member', e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Everyone's candidates</option>
            <option value="none">Unassigned</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        <label className="relative block sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            id="team-candidate-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, role, city"
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </label>
      </div>
        </div>
      {canAssign && selected.size > 0 && (
        <div className="sticky top-16 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-lg shadow-gray-900/5">
          <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900">
            <span className="grid h-5 min-w-5 place-items-center rounded-md bg-emerald-600 px-1 text-[11px] font-bold tabular-nums text-white">{selected.size}</span>
            selected
          </span>
          <span className="mx-1 hidden h-5 w-px bg-gray-200 sm:block" />
          {staff.length > 0 && (
            <div className="flex items-center gap-1.5">
              <select
                id="team-bulk-assign"
                aria-label="Assign selected candidates to"
                value={assignTo}
                onChange={(e) => setAssignTo(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="">Assign to...</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
                <option value="none">Nobody (unassign)</option>
              </select>
              <button
                onClick={() => void assign()}
                disabled={!assignTo || assigning}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {assigning ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCheck className="h-4 w-4" />} Assign
              </button>
            </div>
          )}
          {(
            [
              { key: 'resume', label: 'Resume', icon: Play },
              { key: 'pause', label: 'Pause', icon: Pause },
              { key: 'consent', label: 'Mark consent', icon: ShieldCheck },
            ] as const
          ).map((a) => (
            <button
              key={a.key}
              onClick={() => void bulk(a.key)}
              disabled={bulkBusy !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 font-semibold text-gray-700 hover:border-gray-300 hover:bg-gray-50 disabled:opacity-50"
            >
              {bulkBusy === a.key ? <Loader2 className="h-4 w-4 animate-spin" /> : <a.icon className="h-4 w-4" />} {a.label}
            </button>
          ))}
          <button
            onClick={() => setRemoving(data.candidates.filter((c) => selected.has(c.id)))}
            disabled={bulkBusy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
          >
            <UserMinus className="h-4 w-4" /> Remove
          </button>
          <button
            onClick={() => setSelected(new Set())}
            aria-label="Clear selection"
            className="ml-auto rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {bulkCv && (
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-gray-900">
              {bulkCv.done < bulkCv.total ? `Reading CVs: ${bulkCv.done} of ${bulkCv.total}` : `CVs done: ${bulkCv.results.filter((r) => r.ok).length} matched, ${bulkCv.results.filter((r) => !r.ok).length} not matched`}
            </div>
            {bulkCv.done >= bulkCv.total && (
              <button onClick={() => setBulkCv(null)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${Math.round((bulkCv.done / Math.max(1, bulkCv.total)) * 100)}%` }} />
          </div>
          <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto text-xs">
            {bulkCv.results.map((r, i) => (
              <li key={i} className={`flex items-start gap-2 rounded-lg px-2 py-1 ${r.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
                <span className="w-44 shrink-0 truncate font-semibold" title={r.file}>
                  {r.file}
                </span>
                <span>{r.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {removing &&
        createPortal(
          <div className="dashboard-compact fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={() => !removeBusy && setRemoving(null)}>
            <div role="dialog" aria-modal="true" aria-label="Remove from team" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-rose-50 p-2 text-rose-700">
                  <UserMinus className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    {removing.length === 1 ? `Remove ${removing[0].name} from your team?` : `Remove ${removing.length} candidates from your team?`}
                  </h2>
                  <p className="mt-1 text-sm text-gray-600">
                    {removing.length === 1 ? 'Their AutoApply CV account is ' : 'Their AutoApply CV accounts are '}
                    <span className="font-semibold">not deleted</span>. They keep their login, CV, profile and past applications.
                  </p>
                </div>
              </div>
              <ul className="mt-4 space-y-1.5 rounded-xl bg-gray-50 p-3 text-sm text-gray-700">
                <li>• They leave your candidate list and free up {removing.length === 1 ? '1 place' : `${removing.length} places`} in your plan</li>
                <li>• Your staff can no longer see them or apply for them</li>
                <li>• Team Pro from your team ends now; they go back to their own plan</li>
              </ul>
              <div className="mt-5 flex justify-end gap-2">
                <button onClick={() => setRemoving(null)} disabled={removeBusy} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                  Cancel
                </button>
                <button
                  onClick={() => void removeCandidate()}
                  disabled={removeBusy}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {removeBusy && <Loader2 className="h-4 w-4 animate-spin" />} {removing.length === 1 ? 'Remove from team' : `Remove ${removing.length}`}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      <CandidateTable
        rows={pageRows}
        emptyText={q || filter !== 'all' || member ? 'No candidates match.' : 'No candidates yet.'}
        showAssigned={canAssign && staff.length > 0}
        onRemove={canAssign ? (row) => setRemoving([row]) : undefined}
        uploadingId={uploadingId}
        onUploadCv={(row) => {
          setCvFor(row);
          singleCvRef.current?.click();
        }}
        selection={
          canAssign
            ? {
                selected,
                onToggle: (id) =>
                  setSelected((s) => {
                    const n = new Set(s);
                    if (n.has(id)) n.delete(id);
                    else n.add(id);
                    return n;
                  }),
                onToggleAll: (ids, on) =>
                  setSelected((s) => {
                    const n = new Set(s);
                    ids.forEach((id) => (on ? n.add(id) : n.delete(id)));
                    return n;
                  }),
              }
            : undefined
        }
      />
      {totalPages > 1 && <Pager page={Math.min(page, totalPages)} totalPages={totalPages} onPage={setPage} />}
    </div>
  );
}
