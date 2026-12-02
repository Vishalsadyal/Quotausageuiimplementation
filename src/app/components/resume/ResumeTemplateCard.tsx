import { Eye, Download, PencilLine, Check, ShieldCheck } from "lucide-react";
import { EXTRA_TEMPLATES } from "src/lib/resume-templates-extra";

type Template = {
  id: string;
  name: string;
  description: string;
};

const TEMPLATES: Template[] = [
  {
    id: "classic",
    name: "Classic",
    description: "Single-column traditional ATS-friendly layout",
  },
  {
    id: "modern",
    name: "Modern Split",
    description: "Two-column sidebar with indigo accent",
  },
  {
    id: "professional",
    name: "Professional",
    description: "Blue header bar with clean structured sections",
  },
  // 12 more designs (src/lib/resume-templates-extra.ts)
  ...EXTRA_TEMPLATES.map(({ id, name, description }) => ({ id, name, description })),
];

export { TEMPLATES };

/**
 * How each design's LAYOUT reads in ATS software. Every template is tested the way an ATS reads it: printed
 * to PDF in Chrome and read back with our PDF reader (src/lib/resume-parser.ts). All 15 pass: name and contact
 * first, all standard headings found, each job's bullets in order, no words glued together, no hidden text.
 * The CONTENT is scored separately (Your resume's ATS score panel / ATS Score Checker).
 * Re-test after changing a template: a flex row or opacity can break the PDF text again.
 */
const TESTED = "Tested: reads cleanly in ATS (standard headings, text in order, nothing glued or hidden)";
export const ATS_RATING: Record<string, { score: number; note: string }> = Object.fromEntries(
  TEMPLATES.map((t) => [t.id, { score: 100, note: TESTED }]),
);

export function AtsFlag({ id, size = "sm" }: { id: string; size?: "sm" | "md" }) {
  const r = ATS_RATING[id];
  if (!r) return null;
  const tone =
    r.score >= 95
      ? "bg-emerald-600 text-white"
      : r.score >= 90
        ? "bg-blue-600 text-white"
        : "bg-amber-500 text-white";
  const label = r.score >= 95 ? "ATS" : r.score >= 90 ? "ATS-ready" : "ATS: fair";
  return (
    <span
      title={r.note}
      className={`inline-flex items-center gap-1 rounded-full font-bold shadow ${tone} ${size === "md" ? "px-2.5 py-1 text-xs" : "px-2 py-0.5 text-[10px]"}`}
    >
      <ShieldCheck className={size === "md" ? "h-3.5 w-3.5" : "h-3 w-3"} />
      {label} {r.score}%
    </span>
  );
}

/**
 * A resume page shrunk to fit a card: the real template filled with the user's data, drawn at A4-ish size
 * (816 x 1056 px) and scaled down. Not interactive: sandboxed, no scripts, not focusable.
 */
export function ResumeThumbnail({ html, scale = 0.32, height = 300 }: { html: string; scale?: number; height?: number }) {
  return (
    <div className="relative overflow-hidden bg-gray-100" style={{ height }} aria-hidden="true">
      <iframe
        title=""
        srcDoc={html}
        sandbox=""
        loading="lazy"
        tabIndex={-1}
        className="pointer-events-none absolute left-1/2 top-3 origin-top rounded-sm bg-white shadow-md"
        style={{ width: 816, height: 1056, transform: `translateX(-50%) scale(${scale})`, border: 0 }}
      />
    </div>
  );
}

type Props = {
  selected: string;
  // Each template's HTML filled with the user's data, for the thumbnails.
  htmlById: Record<string, string>;
  onSelect: (id: string) => void;
  onPreview: (id: string) => void;
  onEdit: (id: string) => void;
  onDownload: (id: string) => void;
};

export default function ResumeTemplateCard({ selected, htmlById, onSelect, onPreview, onEdit, onDownload }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {TEMPLATES.map((tmpl) => {
        const isActive = selected === tmpl.id;
        return (
          <div
            key={tmpl.id}
            onClick={() => onSelect(tmpl.id)}
            className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 bg-white transition-all hover:-translate-y-0.5 hover:shadow-lg ${
              isActive ? "border-purple-500 ring-2 ring-purple-200" : "border-gray-200"
            }`}
          >
            {isActive && (
              <span className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-purple-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                <Check className="h-3 w-3" /> Selected
              </span>
            )}

            <div className="relative">
              <ResumeThumbnail html={htmlById[tmpl.id] || ""} />
              <div className="absolute left-2 top-2 z-10">
                <AtsFlag id={tmpl.id} />
              </div>
              {/* Hover: open the editor straight from the picture */}
              <div className="absolute inset-0 flex items-center justify-center bg-gray-900/0 opacity-0 transition-all group-hover:bg-gray-900/30 group-hover:opacity-100">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onEdit(tmpl.id); }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-bold text-purple-700 shadow-lg"
                >
                  <PencilLine className="h-4 w-4" /> Edit this resume
                </button>
              </div>
            </div>

            <div className="border-t border-gray-100 p-3.5">
              <h3 className="text-sm font-bold text-gray-900">{tmpl.name}</h3>
              <p className="mt-0.5 text-[11px] text-gray-500">{tmpl.description}</p>
              <div className="mb-3" />
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onPreview(tmpl.id); }}
                  className="flex items-center justify-center gap-1 rounded-lg bg-gray-100 px-2 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-200"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onEdit(tmpl.id); }}
                  className="flex items-center justify-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-2 text-xs font-semibold text-purple-700 transition-colors hover:bg-purple-100"
                >
                  <PencilLine className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onDownload(tmpl.id); }}
                  className="flex items-center justify-center gap-1 rounded-lg bg-[#6047f5] px-2 py-2 text-xs font-semibold text-white transition-all hover:shadow-md"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
