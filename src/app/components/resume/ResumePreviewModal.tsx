import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X, Download, ExternalLink, ChevronLeft, ChevronRight } from "lucide-react";

// Opens the resume on its own page (full width, printable with Ctrl+P). A blob URL, so nothing is uploaded.
function openInNewTab(html: string) {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const tab = window.open(url, "_blank", "noopener");
  // The new tab has loaded the page by then; freeing it earlier would leave the tab blank.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return tab;
}

type Props = {
  open: boolean;
  onClose: () => void;
  html: string;
  templateName: string;
  onDownload: () => void;
  // Previous / next template (arrows on the sides and the ← → keys), and "3 / 15".
  onPrev?: () => void;
  onNext?: () => void;
  position?: { index: number; total: number };
  // Shown next to the title (the template's ATS rating flag).
  badge?: ReactNode;
  // One line under the header (why the template has that rating).
  note?: string;
};

export default function ResumePreviewModal({ open, onClose, html, templateName, onDownload, onPrev, onNext, position, badge, note }: Props) {
  // Esc closes it; ← → switch template.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onPrev?.();
      if (e.key === "ArrowRight") onNext?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, onPrev, onNext]);

  const arrow = (side: "left" | "right", onClick?: () => void) =>
    onClick ? (
      <button
        type="button"
        onClick={onClick}
        aria-label={side === "left" ? "Previous template" : "Next template"}
        className={`absolute top-1/2 z-10 -translate-y-1/2 ${side === "left" ? "left-2 sm:-left-6" : "right-2 sm:-right-6"} flex h-12 w-12 items-center justify-center rounded-full bg-white text-gray-800 shadow-xl ring-1 ring-gray-200 transition hover:scale-105 hover:bg-purple-50 hover:text-purple-700`}
      >
        {side === "left" ? <ChevronLeft className="h-6 w-6" /> : <ChevronRight className="h-6 w-6" />}
      </button>
    ) : null;

  if (!open) return null;

  // Rendered on <body> so the dashboard sidebar (its own fixed layer) can't cover the left side of it.
  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative w-full max-w-4xl">
      {arrow("left", onPrev)}
      {arrow("right", onNext)}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-gray-900">
              Preview — {templateName}
              {position && (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-500">
                  {position.index + 1} / {position.total}
                </span>
              )}
              {badge}
            </h2>
            {note && <p className="mt-0.5 text-[11px] text-gray-500">{note}</p>}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => openInNewTab(html)}
              className="flex items-center gap-2 px-4 py-2 border border-gray-200 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors text-sm"
            >
              <ExternalLink className="w-4 h-4" />
              Open in new tab
            </button>
            <button
              type="button"
              onClick={onDownload}
              className="flex items-center gap-2 px-4 py-2 bg-[#6047f5] text-white rounded-xl font-semibold hover:shadow-lg transition-all text-sm"
            >
              <Download className="w-4 h-4" />
              Download
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Frame */}
        <div className="flex-1 overflow-auto bg-gray-100 p-4">
          <iframe
            srcDoc={html}
            title="Resume Preview"
            className="w-full h-full rounded-lg shadow-inner bg-white"
            style={{ minHeight: "70vh" }}
          />
        </div>
      </div>
      </div>
    </div>,
    document.body,
  );
}
