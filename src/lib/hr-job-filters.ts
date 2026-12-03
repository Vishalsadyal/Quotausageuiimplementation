// HR Contacts job filters (work mode, job type, experience, location): plain data + functions, so the API can
// count and filter the whole contact pool with the same rules the page uses (src/app/components/HrJobDetails.tsx
// re-exports these).

export type JobFields = {
  workMode: string; // remote | hybrid | onsite | ""
  jobType: string; // fulltime | internship | contract | ""
  expMin: number | null;
  expMax: number | null;
  location: string;
  postUrl: string;
  postSnippet: string;
};

export const WORK_MODES = [
  { key: "remote", label: "Remote" },
  { key: "hybrid", label: "Hybrid" },
  { key: "onsite", label: "In office" },
] as const;

export const JOB_TYPES = [
  { key: "fulltime", label: "Full time" },
  { key: "internship", label: "Internship" },
  { key: "contract", label: "Contract / part time" },
] as const;

export const EXP_BUCKETS = [
  { key: "0-1", label: "Fresher (0-1 yr)", lo: 0, hi: 1 },
  { key: "1-3", label: "1-3 yrs", lo: 1, hi: 3 },
  { key: "3-5", label: "3-5 yrs", lo: 3, hi: 5 },
  { key: "5-8", label: "5-8 yrs", lo: 5, hi: 8 },
  { key: "8-99", label: "8+ yrs", lo: 8, hi: 99 },
] as const;

export const workModeLabel = (k: string) => WORK_MODES.find((m) => m.key === k)?.label || "";
export const jobTypeLabel = (k: string) => JOB_TYPES.find((t) => t.key === k)?.label || "";

export function expLabel(min: number | null, max: number | null) {
  if (min === null) return "";
  if (max === null) return `${min}+ yrs`;
  if (max <= 1 && min === 0) return "Fresher";
  return min === max ? `${min} yrs` : `${min}-${max} yrs`;
}

/** Does the contact's experience range overlap the bucket? Contacts with no experience stated never match. */
export function matchesExp(c: Pick<JobFields, "expMin" | "expMax">, bucketKey: string) {
  const b = EXP_BUCKETS.find((x) => x.key === bucketKey);
  if (!b || c.expMin === null) return false;
  return c.expMin <= b.hi && (c.expMax === null || c.expMax >= b.lo);
}

export type JobFilterState = { modes: string[]; types: string[]; exp: string; location: string };
export const EMPTY_JOB_FILTER: JobFilterState = { modes: [], types: [], exp: "", location: "" };

export function passesJobFilter(c: Pick<JobFields, "workMode" | "jobType" | "expMin" | "expMax" | "location">, f: JobFilterState) {
  if (f.modes.length && !f.modes.includes(c.workMode)) return false;
  if (f.types.length && !f.types.includes(c.jobType)) return false;
  if (f.exp && !matchesExp(c, f.exp)) return false;
  if (f.location && !c.location.toLowerCase().includes(f.location.toLowerCase())) return false;
  return true;
}

/** Search box: every typed word must appear somewhere in the contact's texts. */
export function matchesSearch(query: string, texts: string[]) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const all = texts.join(" ").toLowerCase();
  return words.every((w) => all.includes(w));
}

/** Filter key for contacts that fit none of the user's roles. */
export const OTHER_ROLES = "__other__";

/** Filter counts over the whole contact pool (the page shows these next to every filter option). */
export type HrPoolFacets = {
  total: number;
  roles: Record<string, number>;
  otherRoles: number;
  modes: Record<string, number>;
  types: Record<string, number>;
  exp: Record<string, number>;
  locations: Array<[string, number]>;
  // For the upgrade card: real numbers, no invented urgency.
  onWhatsApp: number;
  emails: number;
  newThisWeek: number;
};
