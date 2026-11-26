import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Download, ExternalLink, Eye, FileText, Link2 } from 'lucide-react';
import { teamApi } from './teamApi';

type CvInfo = { driveConnected: boolean; cv: { name: string; size: number; savedAt: string; driveUrl?: string } | null };

/**
 * Team > Candidate: the candidate's original CV file, kept in the company Google Drive (not on the site).
 * Each new upload replaces it. Download fetches it from Drive through /api/team/candidates/:id/cv.
 */
export function CandidateCvFile({ candidateId }: { candidateId: string }) {
  const [info, setInfo] = useState<CvInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    teamApi<CvInfo>(`/api/team/candidates/${encodeURIComponent(candidateId)}/cv`)
      .then((r) => !cancelled && setInfo(r))
      .catch(() => !cancelled && setInfo(null));
    return () => {
      cancelled = true;
    };
  }, [candidateId]);

  const copyLink = async () => {
    try {
      const r = await teamApi<{ url: string }>(`/api/team/candidates/${encodeURIComponent(candidateId)}/cv?link=1`);
      await navigator.clipboard.writeText(r.url);
      toast.success('CV link copied. It works for 7 days; anyone with it can open the CV.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not make the link');
    }
  };

  // Opens the CV in a new tab through its signed link (works without the company Google account). The tab opens
  // first, right on the click, so the browser doesn't block it as a pop-up; the link fills it in a moment later.
  const openInNewTab = async () => {
    const tab = window.open('', '_blank');
    try {
      const r = await teamApi<{ url: string }>(`/api/team/candidates/${encodeURIComponent(candidateId)}/cv?link=1`);
      if (tab) tab.location.href = r.url;
      else window.open(r.url, '_blank', 'noopener');
    } catch (e) {
      tab?.close();
      toast.error(e instanceof Error ? e.message : 'Could not open the CV');
    }
  };

  if (!info) return null;
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
          <FileText className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-gray-900">CV file</div>
          <div className="truncate text-xs text-gray-600">
            {info.cv
              ? `${info.cv.name} · ${Math.max(1, Math.round(info.cv.size / 1024))} KB · saved ${new Date(info.cv.savedAt).toLocaleDateString()} in Google Drive`
              : info.driveConnected
                ? 'No CV file yet. Upload a CV: the file is kept in Google Drive and replaced on each new upload.'
                : 'CV files are not kept yet (Google Drive is not connected). The CV text is still read for the profile.'}
          </div>
        </div>
        {info.cv && (
          <button
            type="button"
            onClick={() => void openInNewTab()}
            title="Open the CV in a new tab"
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
          >
            <Eye className="h-3.5 w-3.5" /> Open in new tab
          </button>
        )}
        {info.cv?.driveUrl && (
          <a
            href={info.cv.driveUrl}
            target="_blank"
            rel="noreferrer"
            title="Opens the file in Google Drive. Works when you're signed in to the company Google account; others use Copy link or Download."
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Open in Google Drive
          </a>
        )}
        {info.cv && (
          <button
            type="button"
            onClick={() => void copyLink()}
            title="A link to this CV, valid 7 days (used to upload the CV on job sites)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <Link2 className="h-3.5 w-3.5" /> Copy link
          </button>
        )}
        {info.cv && (
          <a
            href={`/api/team/candidates/${encodeURIComponent(candidateId)}/cv?download=1`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <Download className="h-3.5 w-3.5" /> Download
          </a>
        )}
      </div>
    </section>
  );
}
