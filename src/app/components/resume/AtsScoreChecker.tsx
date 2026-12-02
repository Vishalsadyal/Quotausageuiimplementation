import { useEffect, useMemo, useRef, useState } from "react";
import { htmlToPlainText, scoreResume, type AtsCheck } from "src/lib/ats-score";
import { createPortal } from "react-dom";
import { X, Gauge, UploadCloud, Loader2, CheckCircle2, AlertTriangle, XCircle, ShieldCheck, FileText, RotateCcw, Sparkles } from "lucide-react";

// ATS score checker: the user picks a resume, we score it (POST /api/user/resume/ats-score) and show the
// result. The file is not saved anywhere and their saved resume is not changed.

type Check = { id: string; label: string; score: number; max: number; status: "good" | "ok" | "bad"; tip: string };
type Result = {
  fileName: string;
  score: number;
  grade: string;
  wordCount: number;
  checks: Check[];
  foundKeywords: string[];
  missingKeywords: string[];
  jobMatch: boolean;
};

const scoreColor = (s: number) => (s >= 85 ? "#16a34a" : s >= 70 ? "#2563eb" : s >= 50 ? "#d97706" : "#dc2626");

function ScoreRing({ score }: { score: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const color = scoreColor(score);
  return (
    <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0" role="img" aria-label={`ATS score ${score} out of 100`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#eef0f4" strokeWidth="10" />
      <circle
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - score / 100)}
        transform="rotate(-90 60 60)"
        style={{ transition: "stroke-dashoffset 900ms ease-out" }}
      />
      <text x="60" y="58" textAnchor="middle" fontSize="30" fontWeight="800" fill={color}>{score}</text>
      <text x="60" y="78" textAnchor="middle" fontSize="11" fill="#6b7280">out of 100</text>
    </svg>
  );
}

/**
 * "Your resume's ATS score": the user's own details, as rendered in the chosen template, scored live with the
 * same rules as the checker. Below 100 it lists what to fill in, with the points each fix is worth.
 */
// Tips the AI can fix by rewriting the user's own text ("Fix with AI").
export const AI_FIXABLE = new Set(["impact", "verbs", "format", "length"]);

export function ResumeAtsPanel({
  html,
  onFix,
  onItem,
  onFixAll,
  aiBusy = false,
  compact = false,
}: {
  html: string;
  onFix?: () => void;
  // Clicking a tip: jump to the form field that fixes it.
  onItem?: (check: AtsCheck) => void;
  // "Fix all with AI": AI rewrites what it can, then the page asks the user for the rest. Shown below 100% only.
  onFixAll?: () => void;
  aiBusy?: boolean;
  compact?: boolean;
}) {
  const text = useMemo(() => htmlToPlainText(html), [html]);
  const result = useMemo(() => scoreResume(text), [text]);
  const todo = result.checks.filter((c) => c.score < c.max).sort((a, b) => b.max - b.score - (a.max - a.score));
  // "[X]" left by Fix with AI: the user's real numbers still to fill in (a resume must never go out with them).
  const placeholders = (text.match(/\[X\]/g) || []).length;
  const fillNumbers: AtsCheck | null = placeholders
    ? { id: "placeholders", label: "Fill in your numbers", score: 0, max: 0, status: "bad", tip: `Replace ${placeholders === 1 ? "the [X]" : `${placeholders} [X] placeholders`} with your real figures.` }
    : null;
  const items = fillNumbers ? [fillNumbers, ...todo] : todo;
  const color = scoreColor(result.score);
  return (
    <div className="rounded-xl border border-gray-200/80 bg-white p-3.5 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="relative h-14 w-14 shrink-0">
          <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#eef0f4" strokeWidth="3.5" />
            <circle cx="18" cy="18" r="15.5" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${result.score * 0.974} 100`} style={{ transition: "stroke-dasharray 600ms ease-out" }} />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-sm font-black" style={{ color }}>{result.score}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-gray-900">Your resume&apos;s ATS score: {result.score}/100</p>
          <p className="text-[11px] text-gray-500">
            {items.length
              ? `The template is 100% ATS-ready. Fix ${items.length === 1 ? "1 thing" : `${items.length} things`} below to make your resume 100% too.`
              : "Your resume is 100% ATS-ready. Download it and apply."}
          </p>
        </div>
        {items.length > 0 && onFixAll ? (
          <button
            type="button"
            onClick={onFixAll}
            disabled={aiBusy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:shadow-md disabled:opacity-70"
          >
            {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {aiBusy ? "Fixing…" : "Fix all with AI"}
          </button>
        ) : onFix && items.length > 0 ? (
          <button
            type="button"
            onClick={onFix}
            className="shrink-0 rounded-lg bg-[#6047f5] px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:shadow-md"
          >
            Fill missing info
          </button>
        ) : null}
      </div>
      {items.length > 0 && (
        <ul className={`mt-3 grid gap-1.5 ${compact ? "" : "sm:grid-cols-2"}`}>
          {items.map((c) => {
            const isFill = c.id === "placeholders";
            const byAi = AI_FIXABLE.has(c.id);
            return (
              <li key={c.id} className={`flex flex-col gap-1.5 rounded-lg px-2.5 py-2 text-[11px] text-gray-700 ${isFill ? "bg-red-50 ring-1 ring-red-200" : "bg-amber-50/70"}`}>
                <button
                  type="button"
                  onClick={() => onItem?.(c)}
                  disabled={!onItem}
                  title={onItem ? "Go to the field to fix this" : undefined}
                  className="group flex w-full items-start gap-2 text-left"
                >
                  <span className={`mt-px shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${isFill ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
                    {isFill ? placeholders : `+${c.max - c.score}`}
                  </span>
                  <span className="flex-1"><span className="font-semibold text-gray-900">{c.label}:</span> {c.tip}</span>
                  {onItem && <span className="shrink-0 self-center text-[10px] font-bold text-purple-700 opacity-60 group-hover:opacity-100">Fix →</span>}
                </button>
                {onFixAll && (
                  <span className={`inline-flex items-center gap-1 self-start text-[10px] font-semibold ${byAi ? "text-violet-700" : "text-gray-500"}`}>
                    {byAi ? <><Sparkles className="h-3 w-3" /> AI can fix this</> : "Needs your input"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function AtsScoreButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:shadow-md ${className}`}
      >
        <Gauge className="h-3.5 w-3.5" /> ATS Score Checker
      </button>
      {open && <AtsScoreModal onClose={() => setOpen(false)} />}
    </>
  );
}

function AtsScoreModal({ onClose }: { onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [jd, setJd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const check = async (f: File | null = file) => {
    if (!f) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("resume", f);
      if (jd.trim()) form.append("jobDescription", jd.trim());
      const res = await fetch("/api/user/resume/ats-score", { method: "POST", credentials: "include", body: form });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.message || "Could not check this resume");
      setResult(json.data as Result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check this resume");
    } finally {
      setBusy(false);
    }
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setResult(null);
    setError("");
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><Gauge className="h-4 w-4" /></span>
            <div>
              <h2 className="text-base font-bold text-gray-900">ATS Score Checker</h2>
              <p className="text-[11px] text-gray-500">See how applicant tracking systems read your resume.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!result && (
            <>
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.docx,.doc,.txt"
                className="hidden"
                onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }}
              />
              <div
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
                  dragging ? "border-emerald-400 bg-emerald-50" : "border-gray-300 hover:border-emerald-300 hover:bg-emerald-50/40"
                }`}
              >
                {file ? (
                  <>
                    <FileText className="h-8 w-8 text-emerald-600" />
                    <p className="text-sm font-semibold text-gray-900">{file.name}</p>
                    <p className="text-[11px] text-gray-500">Click to choose a different file</p>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-8 w-8 text-gray-400" />
                    <p className="text-sm font-semibold text-gray-900">Drop your resume here or click to browse</p>
                    <p className="text-[11px] text-gray-500">PDF, DOCX or TXT · up to 5 MB</p>
                  </>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">
                  Job description <span className="font-normal text-gray-400">(optional, for a match score with one job)</span>
                </label>
                <textarea
                  value={jd}
                  onChange={(e) => setJd(e.target.value)}
                  rows={4}
                  placeholder="Paste the job description here to see which of its keywords your resume is missing."
                  className="w-full resize-y rounded-lg border border-gray-200 px-3 py-2 text-xs focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}

              <button
                type="button"
                disabled={!file || busy}
                onClick={() => void check()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow transition hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Checking…</> : <><Gauge className="h-4 w-4" /> Check ATS score</>}
              </button>
            </>
          )}

          {result && (
            <>
              <div className="flex flex-col items-center gap-4 rounded-xl border border-gray-100 bg-gray-50/70 p-4 sm:flex-row">
                <ScoreRing score={result.score} />
                <div className="min-w-0 text-center sm:text-left">
                  <div className="text-xl font-black" style={{ color: scoreColor(result.score) }}>{result.grade}</div>
                  <p className="mt-0.5 truncate text-xs text-gray-500">{result.fileName} · {result.wordCount} words</p>
                  <p className="mt-2 text-xs text-gray-600">
                    {result.score >= 85
                      ? "ATS systems will read this resume well."
                      : result.score >= 70
                        ? "Good. Fix the items below to reach 85+."
                        : "ATS systems may rank this resume low. Fix the red items first."}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {result.checks.map((c) => (
                  <div key={c.id} className="rounded-lg border border-gray-100 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-gray-900">
                        {c.status === "good" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : c.status === "ok" ? <AlertTriangle className="h-4 w-4 text-amber-500" /> : <XCircle className="h-4 w-4 text-red-500" />}
                        {c.label}
                      </span>
                      <span className="text-xs font-semibold text-gray-500">{c.score}/{c.max}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className={`h-full rounded-full ${c.status === "good" ? "bg-emerald-500" : c.status === "ok" ? "bg-amber-400" : "bg-red-500"}`}
                        style={{ width: `${(c.score / c.max) * 100}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-gray-600">{c.tip}</p>
                  </div>
                ))}
              </div>

              {result.jobMatch && result.missingKeywords.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-gray-900">Missing keywords from the job</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.missingKeywords.map((k) => (
                      <span key={k} className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">{k}</span>
                    ))}
                  </div>
                </div>
              )}
              {result.foundKeywords.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-gray-900">{result.jobMatch ? "Keywords you match" : "Skills ATS can find"}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.foundKeywords.map((k) => (
                      <span key={k} className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">{k}</span>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => { setResult(null); setFile(null); }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                <RotateCcw className="h-4 w-4" /> Check another resume
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 border-t border-gray-100 bg-gray-50 px-5 py-2.5 text-[11px] text-gray-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Your file is only checked, never saved. Your saved resume stays as it is.
        </div>
      </div>
    </div>,
    document.body,
  );
}
