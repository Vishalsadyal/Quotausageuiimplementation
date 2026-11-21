import { Link, useLocation } from 'react-router';
import { CheckCircle2, FileText, Loader2, X } from 'lucide-react';
import { clearCvUpload, cvCounts, timeLeft, useCvUpload } from './cvBulk';

/** Floating progress card for the background CV upload, shown on every team page (hidden on the review page). */
export function CvUploadBar() {
  const { items, running, startedAt } = useCvUpload();
  const { pathname } = useLocation();
  if (!items.length || pathname === '/team/cvs') return null;
  const c = cvCounts(items);
  const pct = Math.round((c.done / Math.max(1, c.total)) * 100);
  return (
    <div className="fixed bottom-4 right-4 z-[55] w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-emerald-200 bg-white p-4 shadow-2xl shadow-emerald-900/10">
      <div className="flex items-start gap-3">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${running ? 'bg-emerald-50 text-emerald-700' : 'bg-emerald-600 text-white'}`}>
          {running ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-gray-900">{running ? `Reading CVs: ${c.done} of ${c.total}` : `CVs done: ${c.total}`}</span>
            {!running && (
              <button onClick={clearCvUpload} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-semibold">
            <span className="text-emerald-700">{c.attached} attached</span>
            {c.unmatched ? <span className="text-amber-700">{c.unmatched} need a person</span> : null}
            {c.error ? <span className="text-rose-700">{c.error} failed</span> : null}
            {running && <span className="font-normal text-gray-500">{timeLeft(startedAt, c.done, c.total)}</span>}
          </div>
          <Link
            to="/team/cvs"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
          >
            <FileText className="h-3.5 w-3.5" /> {running ? 'See progress' : c.unmatched || c.error ? 'Review and fix' : 'Review'}
          </Link>
        </div>
      </div>
    </div>
  );
}
