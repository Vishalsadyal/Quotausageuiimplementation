import { screeningGroupFor } from "src/lib/screening-groups";

// ── One saved answer per kind: current CTC, expected CTC, professional summary ──
// Every "current CTC" question ("What is your current CTC in Lacs per annum?", "Current compensation", ...) is
// answered from ONE saved answer, current_ctc, and every expected-salary question from expected_ctc
// (screening-rules.ts converts it to the unit asked). Every "summary" question ("Professional Description / Summary",
// "Summary of experience") gets the one professional_summary. Saving an answer to any of them updates that one
// answer and removes the per-question copies, which used to pile up with different values.
// Preferences keys (cp_pref_*) are separate settings and are never touched.

export type SingleAnswerKind = "current" | "expected" | "summary" | "exclude";
export type SalaryKind = "current" | "expected";

export const SINGLE_ANSWER_KEYS: Record<SingleAnswerKind, { key: string; label: string }> = {
  current: { key: "current_ctc", label: "Current CTC (per year)" },
  expected: { key: "expected_ctc", label: "Expected CTC (per year)" },
  summary: { key: "professional_summary", label: "Professional summary" },
  // The extension reads bad_words. Onboarding / Preferences saved theirs as cp_pref_excluded_keywords, which never
  // reached the extension: both are merged into bad_words.
  exclude: { key: "bad_words", label: "Blacklist / Exclude Keywords" },
};
export const SALARY_ANSWER_KEYS = SINGLE_ANSWER_KEYS;

/** "current" / "expected" for a salary-amount question key or label, else null (yes / no salary checks are not). */
export function salaryKindOf(keyOrLabel: string): SalaryKind | null {
  const kind = singleAnswerKindOf(keyOrLabel);
  return kind === "current" || kind === "expected" ? kind : null;
}

/** Which one-answer kind a question key or label belongs to, else null. */
export function singleAnswerKindOf(keyOrLabel: string): SingleAnswerKind | null {
  const raw = String(keyOrLabel || "").trim();
  if (raw === "cp_pref_excluded_keywords") return "exclude";
  if (!raw || /^cp_pref_/i.test(raw)) return null;
  const group = screeningGroupFor(raw);
  if (group === "Current salary / CTC") return "current";
  if (group === "Expected salary / CTC") return "expected";
  // The lower end of a salary range is the expected salary; the upper end is not.
  if (group === "Preferred salary range (min / max)" && !/max/i.test(raw)) return "expected";
  if (group === "Professional summary") return "summary";
  if (group === "Exclude / blacklist keywords") return "exclude";
  return null;
}

/** A bare number typed for a "... in Lacs" question is lakhs: "13" -> "13 LPA", so it isn't read as ₹13 a year. */
export function normalizeSalaryAnswer(questionLabel: string, answer: string): string {
  const value = String(answer || "").trim();
  if (/\b(lacs?|lakhs?|lpa)\b/i.test(questionLabel) && /^\d+(\.\d+)?$/.test(value) && Number(value) < 1000) return `${value} LPA`;
  return value;
}

/** Keyword lists joined into one, each word once (case ignored), first spelling kept. */
export function mergeKeywordLists(...lists: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const word of String(list || "").split(/[,\n;|]+/).map((w) => w.trim()).filter(Boolean)) {
      if (seen.has(word.toLowerCase())) continue;
      seen.add(word.toLowerCase());
      out.push(word);
    }
  }
  return out.join(", ");
}
