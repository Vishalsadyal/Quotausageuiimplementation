import { useNavigate } from 'react-router';
import { Check, Cloud, FileText, FileUp, Loader2, Minus, ShieldCheck, Sparkles, Tags, UserMinus, Users } from 'lucide-react';
import { fmtRelative, setupMissing, type TeamCandidateRow } from './teamApi';
import { CandidateLoginButton } from './teamExtension';
import { Avatar } from './ui';

// Candidate list used on Team > Overview and Team > Candidates. A row opens the candidate's page.

function SetupChip({ ok, label, icon: Icon }: { ok: boolean; label: string; icon: typeof Check }) {
  return (
    <span
      title={ok ? `${label}: done` : `${label}: missing`}
      aria-label={ok ? `${label}: done` : `${label}: missing`}
      className={`grid h-6 w-6 place-items-center rounded-md ${
        ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200'
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
    </span>
  );
}

/** Rounded square checkbox: emerald when on, a dash when only some rows are picked. Real <input> for keyboard + screen readers. */
export function Checkbox({ checked, indeterminate = false, onChange, label }: { checked: boolean; indeterminate?: boolean; onChange: (on: boolean) => void; label: string }) {
  const on = checked || indeterminate;
  return (
    <label className="relative inline-flex h-5 w-5 cursor-pointer items-center justify-center">
      <input type="checkbox" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border-[1.5px] transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-1 ${
          on ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm' : 'border-gray-300 bg-white hover:border-emerald-500'
        }`}
      >
        {indeterminate && !checked ? <Minus className="h-3 w-3" strokeWidth={3.5} /> : checked ? <Check className="h-3 w-3" strokeWidth={3.5} /> : null}
      </span>
    </label>
  );
}

type Selection = { selected: Set<string>; onToggle: (id: string) => void; onToggleAll: (ids: string[], on: boolean) => void };

/** selection: tick boxes for bulk actions (owner / manager). showAssigned: the "Assigned to" column. onRemove: "Remove from team" button (owner / manager). */
export function CandidateTable({
  rows,
  emptyText,
  selection,
  showAssigned = false,
  onRemove,
  onUploadCv,
  uploadingId,
}: {
  rows: TeamCandidateRow[];
  emptyText: string;
  selection?: Selection;
  showAssigned?: boolean;
  onRemove?: (row: TeamCandidateRow) => void;
  /** "Upload CV" in the Setup column for candidates without one. */
  onUploadCv?: (row: TeamCandidateRow) => void;
  uploadingId?: string | null;
}) {
  const navigate = useNavigate();
  if (!rows.length) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
        <Users className="mx-auto h-8 w-8 text-gray-300" />
        <p className="mt-2 text-sm text-gray-500">{emptyText}</p>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <table className="w-full min-w-[880px] text-sm">
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50/60 text-left text-[11px] uppercase tracking-wider text-gray-500">
            {selection && (
              <th className="w-10 pl-4 py-3">
                <Checkbox
                  label="Select all on this page"
                  checked={rows.length > 0 && rows.every((r) => selection.selected.has(r.id))}
                  indeterminate={rows.some((r) => selection.selected.has(r.id)) && !rows.every((r) => selection.selected.has(r.id))}
                  onChange={(on) => selection.onToggleAll(rows.map((r) => r.id), on)}
                />
              </th>
            )}
            <th className="px-4 py-3 font-semibold">Candidate</th>
            {showAssigned && <th className="px-4 py-3 font-semibold">Assigned to</th>}
            <th className="px-4 py-3 font-semibold">Setup</th>
            <th className="px-4 py-3 text-right font-semibold">Today</th>
            <th className="px-4 py-3 text-right font-semibold">7 days</th>
            <th className="px-4 py-3 text-right font-semibold">Total</th>
            <th className="px-4 py-3 font-semibold">Last applied</th>
            <th className="px-4 py-3 font-semibold">Status</th>
            <th className="px-4 py-3 font-semibold">
              <span className="sr-only">Login</span>
            </th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((c) => {
            const pct = Math.min(100, Math.round((c.applied.today / Math.max(1, c.dailyCap)) * 100));
            const done = c.applied.today >= c.dailyCap;
            return (
              <tr
                key={c.id}
                onClick={() => navigate(`/team/candidates/${c.id}`)}
                onKeyDown={(e) => e.key === 'Enter' && navigate(`/team/candidates/${c.id}`)}
                tabIndex={0}
                className="group cursor-pointer border-b border-gray-100 last:border-0 transition-colors hover:bg-emerald-50/40 focus:outline-none focus-visible:bg-emerald-50"
              >
                {selection && (
                  <td className="w-10 pl-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      label={`Select ${c.name}`}
                      checked={selection.selected.has(c.id)}
                      onChange={() => selection.onToggle(c.id)}
                    />
                  </td>
                )}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={c.name} />
                    <div className="min-w-0">
                      <div className="font-semibold text-gray-900 group-hover:text-emerald-900">{c.name}</div>
                      <div className="max-w-[260px] truncate text-xs text-gray-500">
                        {[c.targetRoles, c.city, c.experienceYears ? `${c.experienceYears} yrs` : ''].filter(Boolean).join(' · ') || (c.onboarded ? c.email : 'Onboarding not done yet')}
                      </div>
                    </div>
                  </div>
                </td>
                {showAssigned && (
                  <td className="px-4 py-3">
                    {c.assignedTo ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                        <Avatar name={c.assignedTo.name} size="sm" /> {c.assignedTo.name}
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400">Unassigned</span>
                    )}
                  </td>
                )}
                <td className="px-4 py-3">
                  <div className="flex gap-1 whitespace-nowrap">
                    {!c.hasResume && onUploadCv ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUploadCv(c);
                        }}
                        disabled={uploadingId === c.id}
                        title={uploadingId === c.id ? 'Reading CV…' : "Upload CV (fills their profile and finishes onboarding)"}
                        aria-label="Upload CV"
                        className="grid h-6 w-6 place-items-center rounded-md bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-300 hover:bg-amber-200 disabled:opacity-60"
                      >
                        {uploadingId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
                      </button>
                    ) : (
                      <SetupChip ok={c.hasResume} label="CV" icon={FileText} />
                    )}
                    <SetupChip ok={c.onboarded} label="Onboarding" icon={Tags} />
                    <SetupChip ok={c.consent} label="Consent" icon={ShieldCheck} />
                    <SetupChip ok={Boolean(c.naukriOptimizedAt)} label="Naukri profile optimized" icon={Sparkles} />
                    {c.hasResume && <SetupChip ok={Boolean(c.cvInDrive)} label="CV file in Google Drive" icon={Cloud} />}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="font-semibold text-gray-900">
                    {c.applied.today}
                    <span className="font-normal text-gray-400">/{c.dailyCap}</span>
                  </div>
                  <div className="ml-auto mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-gray-100">
                    <div className={`h-full rounded-full ${done ? 'bg-emerald-600' : 'bg-emerald-400'}`} style={{ width: `${pct}%` }} />
                  </div>
                </td>
                <td className="px-4 py-3 text-right text-gray-700">{c.applied.week}</td>
                <td className="px-4 py-3 text-right text-gray-700">{c.applied.total}</td>
                <td className="px-4 py-3 text-gray-600">{fmtRelative(c.applied.lastAppliedAt)}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      c.status === 'active' ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${c.status === 'active' ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                    {c.status === 'active' ? 'Active' : 'Paused'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-end gap-1">
                    <CandidateLoginButton candidateId={c.id} name={c.name} compact notReady={setupMissing(c)} />
                    {onRemove && (
                      <button
                        onClick={() => onRemove(c)}
                        title="Remove from team (their account is kept)"
                        aria-label={`Remove ${c.name} from team`}
                        className="rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <UserMinus className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
