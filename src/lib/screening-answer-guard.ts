// Guards against bad screening answers. An audit of 1 Nov - 2 Dec 2026 found 3,716 saved answers (74 users)
// that were just the question copied back ("Have you worked on SOX?" => "Have you worked on SOX?"), from the AI
// on choice questions and from the extension reading the field label as the answer. Each one was then reused on
// every later form with that question. Also 617 salary answers like "Negotiable" / "Annually" in CTC fields.

/** Letters and digits only, lowercased: "Are you 18+?" -> "areyou18". */
export function compactText(value: unknown): string {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/**
 * True when the answer is the question (or nearly all of it) copied back. A short option that happens to be
 * part of the question ("Private Individual" for "Are you a freelancer or private individual?") is fine.
 */
export function isEchoAnswer(question: unknown, answer: unknown): boolean {
  const q = compactText(question);
  const a = compactText(answer);
  if (a.length <= 12 || !q) return false;
  if (a === q) return true;
  // The answer is most of the question (a cut or slightly reworded copy).
  if (q.includes(a) && a.length * 5 >= q.length * 4) return true;
  // The answer is the question with a few characters added ("... ? *").
  if (a.includes(q) && a.length * 10 <= q.length * 13) return true;
  return false;
}

/** A bare unit picked from a dropdown instead of a value: "Annually", "Lakhs", "Months". */
export function isUnitOnlyAnswer(answer: unknown): boolean {
  return /^(annually|monthly|yearly|weekly|hourly|per annum|lakhs?|lacs?|inr|rupees|days?|months?|years?)$/i.test(String(answer ?? "").trim());
}

/** Questions that ask for a salary amount (not "are you okay with X salary?"). */
export function isSalaryAmountQuestion(question: unknown): boolean {
  const q = String(question ?? "");
  if (!/\b(ctc|salary|compensation|package|lpa|stipend|remuneration)\b/i.test(q)) return false;
  return !/\b(comfortable|okay|ok with|agree|accept|align|fine with|willing)\b/i.test(q);
}

/** Why an answer must not be saved or reused ("" = it is fine). */
export function badAnswerReason(question: unknown, answer: unknown): string {
  const text = String(answer ?? "").trim();
  if (!text) return "empty";
  if (isEchoAnswer(question, text)) return "answer repeats the question";
  if (isUnitOnlyAnswer(text)) return "answer is only a unit";
  if (/^skip$/i.test(text)) return "answer is 'Skip'";
  if (isSalaryAmountQuestion(question) && !/\d/.test(text)) return "salary answer has no amount";
  return "";
}
