import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Sparkles, Hash, Phone, Mail, Linkedin, Wrench, ArrowRight, Save, Loader2, PartyPopper } from "lucide-react";
import type { AtsCheck } from "src/lib/ats-score";
import type { ResumeFormData } from "./ResumeDataForm";

/**
 * After "Fix all with AI": asks the user for what the AI can't know, on one screen.
 *  - every [X] the AI left: the user's real number, edited right in the line
 *  - missing email / phone / LinkedIn
 *  - more skills, when too few are listed
 *  - anything else (a missing section, more detail): a button to that field in the editor
 * Edits go straight into the form (live score); Save keeps them.
 */

type Props = {
  open: boolean;
  onClose: () => void;
  form: ResumeFormData;
  setForm: (update: (prev: ResumeFormData) => ResumeFormData) => void;
  score: number;
  checks: AtsCheck[];
  aiSummary: string | null; // what the AI just did, for the top line
  // Numbers the AI estimated (job -1 = summary): an optional review list, never a question.
  estimates?: Array<{ job: number; bullet: number; values: string[] }>;
  onGoTo: (check: AtsCheck) => void;
  onSave: () => void;
  isSaving: boolean;
};

const ASKED_HERE = new Set(["contact", "keywords"]);

type XLine = { key: string; label: string; value: string; set: (v: string) => void };

/** The line without the clause that holds its first [X] ("..., improving speed by [X]%" -> "..."). */
export function removeXPart(line: string): string {
  const at = line.indexOf("[X]");
  if (at < 0) return line;
  // Cut from the nearest clause start before the [X] (", " / " that " / " which " / " used by ") to the end of
  // that clause, so the rest of the user's line stays.
  const head = line.slice(0, at);
  const start = Math.max(...[",", " that ", " which ", " used by ", " serving ", " for over "].map((m) => head.lastIndexOf(m)));
  const end = line.indexOf(",", at);
  let out: string;
  if (start > 0) {
    out = line.slice(0, start) + (end >= 0 ? line.slice(end) : "");
  } else {
    // No comma before it: drop "by/of/to... [X]<unit>" and the words that only make sense with it
    // ("a team of [X] engineers" -> "a team").
    out = /\bof\s*\[X\]/i.test(line) ? line.replace(/\s*\bof\s*\[X\][%+]?\s*[\w-]+/i, "") : line.replace(/\s*\b(by|of|to|for|in|with|over|across|around|about|nearly|up to)?\s*\[X\][%+]?(\s*(%|x|k|days?|hours?|weeks?|months?|ms|seconds?|users?|customers?|clients?|people|projects?|lakh|crore))?/i, "");
  }
  return out.replace(/\s{2,}/g, " ").replace(/\s+([,.])/g, "$1").replace(/,\s*$/, "").trim();
}

/**
 * One [X] at a time: the line with a small number box where the [X] is. Enter / Next fills it in;
 * "Remove this part" drops that clause (for when they don't know the number); "Skip for now" moves on.
 */
function NumberStepper({ lines }: { lines: XLine[] }) {
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [value, setValue] = useState("");
  const [total] = useState(() => lines.reduce((n, l) => n + (l.value.match(/\[X\]/g) || []).length, 0));
  const open = lines.filter((l) => !skipped.has(l.key));
  const current = open[0];
  const left = open.reduce((n, l) => n + (l.value.match(/\[X\]/g) || []).length, 0);
  const done = Math.max(0, total - left - lines.filter((l) => skipped.has(l.key)).reduce((n, l) => n + (l.value.match(/\[X\]/g) || []).length, 0));

  if (!current) {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-800">
        You skipped {lines.length === 1 ? "1 line" : `${lines.length} lines`} with [X].{" "}
        <button type="button" className="font-bold underline" onClick={() => setSkipped(new Set())}>Fill them now</button>
      </section>
    );
  }

  const at = current.value.indexOf("[X]");
  const before = current.value.slice(0, at);
  const after = current.value.slice(at + 3);
  const fill = () => {
    const v = value.trim();
    if (!v) return;
    current.set(before + v + after);
    setValue("");
  };

  return (
    <section className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-gray-900">
          <Hash className="h-3.5 w-3.5 text-violet-600" /> Add your real number
        </h3>
        <span className="text-[11px] font-semibold text-gray-500">{Math.min(done + 1, total)} of {total}</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-violet-100">
        <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${(done / Math.max(1, total)) * 100}%` }} />
      </div>

      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">{current.label}</p>
        <p className="text-sm leading-relaxed text-gray-800">
          {before}
          <input
            key={`${current.key}-${at}`}
            autoFocus
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^\d.,+\-kK ]/g, "").slice(0, 10))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); fill(); } }}
            placeholder="?"
            aria-label="Your number"
            className="mx-1 inline-block w-16 rounded-md border-2 border-violet-400 bg-white px-1.5 py-0.5 text-center text-sm font-bold text-violet-700 focus:outline-none focus:ring-2 focus:ring-violet-200"
          />
          {after}
        </p>
        <p className="mt-1.5 text-[11px] text-gray-500">Use your real figure, or a careful estimate you could explain in an interview.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={fill}
          disabled={!value.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-violet-700 disabled:opacity-40"
        >
          Next <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => { current.set(removeXPart(current.value)); setValue(""); }}
          className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
        >
          I don&apos;t know: remove this part
        </button>
        <button
          type="button"
          onClick={() => { setSkipped((s) => new Set(s).add(current.key)); setValue(""); }}
          className="px-2 py-1.5 text-xs font-semibold text-gray-500 hover:text-gray-800"
        >
          Skip for now
        </button>
      </div>
    </section>
  );
}

export default function AtsAskDialog({ open, onClose, form, setForm, score, checks, aiSummary, estimates = [], onGoTo, onSave, isSaving }: Props) {
  const [newSkills, setNewSkills] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  // Lines with [X]: [jobIndex, bulletIndex] or the summary.
  const xLines: Array<{ key: string; label: string; value: string; set: (v: string) => void }> = [];
  form.experience.forEach((job, i) =>
    (job.description || []).forEach((line, b) => {
      if (!line.includes("[X]")) return;
      xLines.push({
        key: `e${i}-${b}`,
        label: [job.title, job.company].filter(Boolean).join(" · ") || `Job ${i + 1}`,
        value: line,
        set: (v) =>
          setForm((prev) => ({
            ...prev,
            experience: prev.experience.map((j, ji) =>
              ji === i ? { ...j, description: (j.description || []).map((d, di) => (di === b ? v : d)) } : j,
            ),
          })),
      });
    }),
  );
  if (form.summary.includes("[X]")) {
    xLines.push({ key: "summary", label: "Summary", value: form.summary, set: (v) => setForm((prev) => ({ ...prev, summary: v })) });
  }

  const contact = checks.find((c) => c.id === "contact");
  const keywords = checks.find((c) => c.id === "keywords");
  // While [X] numbers are open, filling them IS the "measurable results" fix: don't list it twice.
  const others = checks.filter((c) => !ASKED_HERE.has(c.id) && !(c.id === "impact" && xLines.length > 0));
  const nothingLeft = !xLines.length && !contact && !keywords && !others.length;

  const addSkills = () => {
    const list = newSkills.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    if (!list.length) return;
    setForm((prev) => {
      const have = new Set([...prev.skills.frontend, ...prev.skills.backend, ...prev.skills.other].map((s) => s.toLowerCase()));
      return { ...prev, skills: { ...prev.skills, other: [...prev.skills.other, ...list.filter((s) => !have.has(s.toLowerCase()))] } };
    });
    setNewSkills("");
  };

  const input = "w-full rounded-lg border border-gray-200 px-3 py-2 text-xs focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100";

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <Sparkles className="h-4 w-4 text-violet-600" /> {nothingLeft ? "Your resume is ready" : "A few details only you know"}
            </h2>
            <p className="text-[11px] text-gray-500">{aiSummary || "Fill these in and your resume reaches 100%."}</p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-black ${score >= 100 ? "bg-emerald-100 text-emerald-700" : "bg-violet-100 text-violet-700"}`}>
            ATS {score}/100
          </span>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {nothingLeft && (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <PartyPopper className="h-10 w-10 text-emerald-500" />
              <p className="text-sm font-bold text-gray-900">{score >= 100 ? "100% ATS-ready!" : "Nothing more to ask you."}</p>
              <p className="text-xs text-gray-500">Click Save to keep these changes, then download your resume.</p>
            </div>
          )}

          {xLines.length > 0 && <NumberStepper lines={xLines} />}

          {estimates.length > 0 && (
            <details className="group rounded-xl border border-gray-200 bg-gray-50/60 p-3">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold text-gray-900">
                <span className="flex items-center gap-1.5"><Hash className="h-3.5 w-3.5 text-violet-600" /> AI estimated {estimates.length === 1 ? "1 number" : `${estimates.length} numbers`}</span>
                <span className="text-[11px] font-semibold text-violet-700 group-open:hidden">Review (optional)</span>
              </summary>
              <p className="mb-2 mt-1 text-[11px] text-gray-500">Realistic, modest figures. Change any that aren&apos;t true for you.</p>
              <div className="space-y-2">
                {estimates.map((e) => {
                  const isSummary = e.job === -1;
                  const isProject = e.job === -2;
                  const job = form.experience[e.job];
                  const project = isProject ? form.projects[e.bullet] : undefined;
                  const value = isSummary ? form.summary : isProject ? project?.description ?? "" : job?.description?.[e.bullet] ?? "";
                  if (!value) return null;
                  const set = (v: string) =>
                    setForm((prev) =>
                      isSummary
                        ? { ...prev, summary: v }
                        : isProject
                          ? { ...prev, projects: prev.projects.map((p, pi) => (pi === e.bullet ? { ...p, description: v } : p)) }
                          : { ...prev, experience: prev.experience.map((j, ji) => (ji === e.job ? { ...j, description: (j.description || []).map((d, di) => (di === e.bullet ? v : d)) } : j)) },
                    );
                  return (
                    <label key={`${e.job}-${e.bullet}`} className="block">
                      <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                        {isSummary ? "Summary" : isProject ? `Project · ${project?.name || ""}` : [job?.title, job?.company].filter(Boolean).join(" · ")} · estimated: {e.values.join(", ")}
                      </span>
                      {isSummary || isProject ? (
                        <textarea value={value} onChange={(ev) => set(ev.target.value)} rows={3} className={input} />
                      ) : (
                        <input value={value} onChange={(ev) => set(ev.target.value)} className={input} />
                      )}
                    </label>
                  );
                })}
              </div>
            </details>
          )}

          {contact && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold text-gray-900">Contact details <span className="font-normal text-gray-500">(ATS needs these to reach you)</span></h3>
              <div className="grid gap-2 sm:grid-cols-3">
                {!form.email.trim() && (
                  <label className="relative block"><Mail className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                    <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} className={`${input} pl-8`} /></label>
                )}
                {!form.phone.trim() && (
                  <label className="relative block"><Phone className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                    <input type="tel" placeholder="+91 98765 43210" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} className={`${input} pl-8`} /></label>
                )}
                {!form.linkedinUrl.trim() && (
                  <label className="relative block"><Linkedin className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                    <input placeholder="linkedin.com/in/your-name" value={form.linkedinUrl} onChange={(e) => setForm((p) => ({ ...p, linkedinUrl: e.target.value }))} className={`${input} pl-8`} /></label>
                )}
              </div>
            </section>
          )}

          {keywords && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold text-gray-900">More skills <span className="font-normal text-gray-500">({keywords.tip.replace(/ Paste a job description.*$/, "")})</span></h3>
              <div className="flex gap-2">
                <input
                  placeholder="e.g. Git, Docker, REST APIs, Excel (only skills you really have)"
                  value={newSkills}
                  onChange={(e) => setNewSkills(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSkills(); } }}
                  className={input}
                />
                <button type="button" onClick={addSkills} className="shrink-0 rounded-lg bg-gray-900 px-3 text-xs font-bold text-white hover:bg-gray-800">Add</button>
              </div>
            </section>
          )}

          {others.length > 0 && (
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-gray-900"><Wrench className="h-3.5 w-3.5 text-amber-500" /> Also to do in the editor</h3>
              {others.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => { onClose(); onGoTo(c); }}
                  className="flex w-full items-start gap-2 rounded-lg bg-amber-50/70 px-3 py-2 text-left text-[11px] text-gray-700 hover:bg-amber-100/80"
                >
                  <span className="mt-px shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">+{c.max - c.score}</span>
                  <span className="flex-1"><span className="font-semibold text-gray-900">{c.label}:</span> {c.tip}</span>
                  <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-600" />
                </button>
              ))}
            </section>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 bg-gray-50 px-5 py-3">
          <span className="text-[11px] text-gray-500">Changes show in your resume as you type.</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-white">Close</button>
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6047f5] px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:shadow-md disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save resume
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
