// Resume versions: the same resume, led by one of the user's own roles. The link says which one
// (/r/asha-x7k2…/react-developer/ab12cd), so nothing is stored per version. Safe in the browser.

/** "React Developer" yes, "React" no: only job titles can head a resume. */
export const isRoleTitle = (role: string) => /\b(developer|engineer|analyst|designer|tester|scientist|administrator|specialist|executive|recruiter|accountant|writer|architect|consultant|manager|lead|associate|officer|intern|trainer|teacher|nurse|sales|support|programmer)\b/i.test(role);

export const roleSlug = (role: string) => role.toLowerCase().replace(/\+/g, "plus").replace(/#/g, "sharp").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "resume";

/** The end of the delivery id: tells which recruiter opened the link, nothing else. */
export const contactCode = (deliveryId: string) => deliveryId.slice(-6).toLowerCase();

export const resumeUrl = (base: string, role: string | null, deliveryId?: string) => `${base}/${role ? roleSlug(role) : "resume"}${deliveryId ? `/${contactCode(deliveryId)}` : ""}`;

const GENERIC = /^(senior|sr|junior|jr|lead|full|stack|fullstack|software|developer|engineer|analyst|manager|designer|specialist|executive|consultant|associate|intern|programmer|and|of|the)$/;

/**
 * Puts what fits a role first ("React Developer": React skills, results and projects). Only the order changes, so a
 * version never claims anything the resume doesn't say. count = how many items fit.
 */
export function roleSorter(role: string) {
  const words = role.toLowerCase().split(/[^a-z0-9+#.]+/).filter((w) => w.length > 1 && !GENERIC.test(w));
  const tests = words.map(wholeWord);
  const fits = (text: string) => tests.filter((t) => t.test(text)).length;
  return {
    first: <T,>(items: T[], text: (item: T) => string) => [...items].sort((a, b) => fits(text(b)) - fits(text(a))),
    count: <T,>(items: T[], text: (item: T) => string) => items.filter((i) => fits(text(i)) > 0).length,
  };
}

const LEVEL_OR_NOUN = /^(senior|sr|junior|jr|lead|developer|engineer|analyst|manager|designer|specialist|executive|consultant|associate|intern|programmer|and|of|the)$/;
// Whole words, so "java" leaves "javascript" alone; "react" is also "reactjs" and "react.js".
const wholeWord = (word: string) => new RegExp(`(^|[^a-z0-9])${word.replace(/(\.?js)$/, "").replace(/[.+#*?^$()[\]{}|\\]/g, "\\$&")}(\\.?js|\\d+)?([^a-z0-9+#]|$)`, "i");

// What a job's tools say about it without using the word: Joomla and WordPress work is PHP work.
const IMPLIED: Array<[RegExp, string]> = [
  [/\b(joomla|wordpress|woocommerce|drupal|magento)\b/i, "php cms web"],
  [/\blaravel\b/i, "php web"],
  [/\b(woocommerce|shopify|magento|payment gateways?|checkout)\b/i, "e-commerce ecommerce"],
  [/\b(react|next\.?js|vue|angular|jquery)\b/i, "javascript frontend web"],
  [/front.?end[^]*\b(databases?|back.?end|apis?)\b|\b(databases?|back.?end|apis?)\b[^]*front.?end/i, "full stack"],
];

/** True when the text mentions everything the title is about ("React Native Developer": react and native). */
export function backsRole(role: string, text: string): boolean {
  const words = role.toLowerCase().split(/[^a-z0-9+#.]+/).filter((w) => w && !LEVEL_OR_NOUN.test(w));
  const all = [text, ...IMPLIED.filter(([tool]) => tool.test(text)).map(([, means]) => means)].join(" \n ");
  return words.length > 0 && words.every((w) => wholeWord(w).test(all));
}

/** The summary, opened with the chosen job title, like the headline. The user's own text follows unchanged. */
export const summaryForRole = (summary: string, role: string) =>
  !summary.trim() || summary.toLowerCase().includes(role.toLowerCase()) ? summary : `${role}. ${summary}`;

/** The chosen title as the first skill. */
export const skillsForRole = (skills: string[], role: string) => [role, ...skills.filter((s) => s.toLowerCase() !== role.toLowerCase())];

/**
 * A job's points with the chosen title on top ("Work relevant to React Developer: React, Redux"), only where that
 * job's own text backs it. The job title itself is never changed: employers verify it.
 */
export function pointsForRole(job: { title: string; points: string[] }, role: string, skills: string[]): string[] {
  const { first } = roleSorter(role);
  const points = first(job.points, (p) => p);
  const text = job.points.join(" \n ");
  if (job.title.toLowerCase().includes(role.toLowerCase()) || !backsRole(role, `${job.title} \n ${text}`)) return points;
  const used = first(skills.filter((s) => s.trim() && wholeWord(s.trim().toLowerCase()).test(text)), (s) => s).slice(0, 5);
  return used.length ? [`Work relevant to ${role}: ${used.join(", ")}`, ...points] : points;
}
