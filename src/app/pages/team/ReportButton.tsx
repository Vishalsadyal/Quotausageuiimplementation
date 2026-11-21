import { useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { Download, Loader2, X } from 'lucide-react';
import { useTeam } from './teamApi';

// "Download report": a CSV made on the fly by /api/team/report (nothing is saved). Summary = one row per candidate;
// Applications = one row per job. Recruiters get only their own candidates (the server enforces it).

const istToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() + 5.5 * 3600_000 - n * 86_400_000).toISOString().slice(0, 10);
const RANGES = [
  { label: 'Today', days: 0 },
  { label: '7 days', days: 6 },
  { label: '30 days', days: 29 },
  { label: '90 days', days: 89 },
];

export function ReportButton({ memberId = '' }: { memberId?: string }) {
  const { data } = useTeam();
  const canPickMember = data.viewer?.role !== 'recruiter' && (data.members?.length ?? 0) > 0;
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<'summary' | 'applications'>('summary');
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(istToday());
  const [member, setMember] = useState(memberId);
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const qs = new URLSearchParams({ type, from, to });
      if (member) qs.set('memberId', member);
      const res = await fetch(`/api/team/report?${qs}`, { credentials: 'include' });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message || 'Could not make the report');
      }
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || `team-${type}.csv`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('Report downloaded');
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not make the report');
    } finally {
      setBusy(false);
    }
  };

  const activeRange = RANGES.find((r) => to === istToday() && from === daysAgo(r.days));

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
      >
        <Download className="h-4 w-4" /> Download report
      </button>
      {open &&
        createPortal(
          <div className="dashboard-compact fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={() => setOpen(false)}>
            <div role="dialog" aria-modal="true" aria-label="Download report" className="w-full max-w-md rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
                <h2 className="text-lg font-bold text-gray-900">Download report</h2>
                <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-4 p-5">
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['summary', 'Summary', 'One row per candidate: applied, skipped, failed'],
                      ['applications', 'Applications', 'One row per job: date, company, site, link'],
                    ] as const
                  ).map(([key, label, text]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setType(key)}
                      className={`rounded-xl border p-3 text-left ${type === key ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-600/20' : 'border-gray-200 hover:border-gray-300'}`}
                    >
                      <div className="text-sm font-bold text-gray-900">{label}</div>
                      <div className="text-xs text-gray-600">{text}</div>
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {RANGES.map((r) => (
                      <button
                        key={r.label}
                        type="button"
                        aria-pressed={activeRange?.label === r.label}
                        onClick={() => {
                          setFrom(daysAgo(r.days));
                          setTo(istToday());
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          activeRange?.label === r.label ? 'bg-emerald-700 text-white' : 'border border-gray-200 bg-white text-gray-700 hover:border-emerald-300'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label htmlFor="report-from" className="space-y-1">
                      <span className="text-xs font-semibold text-gray-700">From</span>
                      <input id="report-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" />
                    </label>
                    <label htmlFor="report-to" className="space-y-1">
                      <span className="text-xs font-semibold text-gray-700">To</span>
                      <input id="report-to" type="date" value={to} min={from} max={istToday()} onChange={(e) => setTo(e.target.value)} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" />
                    </label>
                  </div>
                </div>
                {canPickMember && (
                  <label htmlFor="report-member" className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-700">Candidates of</span>
                    <select id="report-member" value={member} onChange={(e) => setMember(e.target.value)} className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm">
                      <option value="">Everyone</option>
                      <option value="none">Unassigned</option>
                      {data.members!.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <p className="text-xs text-gray-500">A CSV file that opens in Excel or Google Sheets. Up to 92 days at a time. Made fresh each time, not stored.</p>
                <button
                  onClick={() => void download()}
                  disabled={busy || !from || !to}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download CSV
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
