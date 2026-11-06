import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Download, ExternalLink } from "lucide-react";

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
};

export default function ResumePreviewModal({ open, onClose, html, templateName, onDownload }: Props) {
  // Esc closes it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  // Rendered on <body> so the dashboard sidebar (its own fixed layer) can't cover the left side of it.
  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-bold text-gray-900">
            Preview — {templateName}
          </h2>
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
    </div>,
    document.body,
  );
}
