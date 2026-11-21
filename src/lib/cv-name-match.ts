// Bulk CV upload: when a CV has no email/phone that matches a candidate, find whose it is by name.
// Two sources: the file name ("Akula Sravan Kumar.pdf", "Resume_B_Sanjeev_Kumar.pdf") and the first lines of the
// CV text (where the name usually is). Rule-based, no AI.

// Words in file names / CV headers that are never part of a person's name.
const NOISE = new Set(
  (
    "resume resumes cvs cv curriculum vitae updated update latest new final copy profile biodata bio data doc docx pdf " +
    "devops engineer developer senior junior sr jr lead manager analyst consultant tester testing qa test architect " +
    "admin administrator support associate executive intern fresher experienced exp yrs years year months " +
    "aws azure gcp cloud multi java python dotnet net sap servicenow itom itsm data engineering engineer's sql " +
    "full stack frontend backend front end back web mobile android ios react angular node salesforce " +
    "mr mrs ms dr name contact email phone mobile address objective summary"
  ).split(/\s+/),
);

export function nameTokens(s: string) {
  return String(s || "")
    .toLowerCase()
    .replace(/\.(pdf|docx?|txt)$/gi, "")
    .replace(/\.(pdf|docx?)/gi, " ")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !NOISE.has(t));
}

type Person = { id: string; name: string };
export type NameMatch = { id: string; how: "file name" | "name in CV"; sure: boolean } | null;

// How well a set of words (from a file name or CV line) fits one person's name.
// 2 = every word (min 2 words, or one long unusual word that is the person's whole first name) is in the name;
// 1 = at least one word of 4+ letters is in the name; 0 = no fit. Initials ("b") count when they match a name's first letter.
function fit(words: string[], person: string[]) {
  if (!words.length || !person.length) return 0;
  const full = words.filter((w) => w.length >= 2);
  const hits = full.filter((w) => person.includes(w));
  const initialsOk = words.filter((w) => w.length === 1).every((w) => person.some((p) => p[0] === w));
  if (hits.length && hits.length === full.length && initialsOk && (hits.length >= 2 || hits[0].length >= 4)) return 2;
  if (hits.some((w) => w.length >= 4)) return 1;
  return 0;
}

/** The single best person for these words, only when there is no tie. */
function best(words: string[], people: Array<Person & { t: string[] }>) {
  const scored = people.map((p) => ({ p, s: fit(words, p.t), all: words.filter((w) => p.t.includes(w)).length })).filter((x) => x.s > 0);
  if (!scored.length) return null;
  scored.sort((a, b) => b.s - a.s || b.all - a.all);
  const top = scored[0];
  const tie = scored[1] && scored[1].s === top.s && scored[1].all === top.all;
  if (tie) return null;
  return { id: top.p.id, sure: top.s === 2 && top.all >= Math.min(2, top.p.t.length) };
}

/** First lines of a CV that look like a person's name (2-4 words, letters only). */
function headerNameWords(text: string) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 8);
  for (const line of lines) {
    const clean = line.replace(/^(name\s*[:\-]\s*)/i, "");
    if (/@|\d{5,}|http/i.test(clean)) continue;
    const words = clean.split(/\s+/);
    if (words.length < 1 || words.length > 5) continue;
    if (!/^[A-Za-z.\s]+$/.test(clean)) continue;
    const t = nameTokens(clean);
    if (t.length >= 1) return t;
  }
  return [];
}

export function matchCvByName(fileName: string, text: string, people: Person[]): NameMatch {
  const list = people.map((p) => ({ ...p, t: nameTokens(p.name) })).filter((p) => p.t.length);
  const fromFile = best(nameTokens(fileName), list);
  const fromCv = best(headerNameWords(text), list);
  if (fromFile && fromCv && fromFile.id === fromCv.id) return { id: fromFile.id, how: "file name", sure: true };
  if (fromCv?.sure) return { id: fromCv.id, how: "name in CV", sure: true };
  if (fromFile?.sure) return { id: fromFile.id, how: "file name", sure: true };
  if (fromFile && !fromCv) return { id: fromFile.id, how: "file name", sure: false };
  if (fromCv && !fromFile) return { id: fromCv.id, how: "name in CV", sure: false };
  return null;
}

/** Up to 3 people whose names share a word with the file name / CV header (for picking by hand). */
export function suggestPeople(fileName: string, text: string, people: Person[]) {
  const words = new Set([...nameTokens(fileName), ...headerNameWords(text)].filter((w) => w.length >= 3));
  return people
    .map((p) => ({ p, n: nameTokens(p.name).filter((t) => words.has(t)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map((x) => ({ id: x.p.id, name: x.p.name }));
}
