import { useState } from "react";
import { Briefcase, Clock, ExternalLink, GraduationCap, MapPin } from "lucide-react";

// Job details read from a recruiter's LinkedIn post (src/lib/hr-job-details.ts): shared by
// the user's HR Contacts page and Admin > HR Contacts.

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

export function passesJobFilter(c: JobFields, f: JobFilterState) {
  if (f.modes.length && !f.modes.includes(c.workMode)) return false;
  if (f.types.length && !f.types.includes(c.jobType)) return false;
  if (f.exp && !matchesExp(c, f.exp)) return false;
  if (f.location && !c.location.toLowerCase().includes(f.location.toLowerCase())) return false;
  return true;
}

const chip = (on: boolean) =>
  `rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
    on ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
  }`;

/** Work mode / job type chips (several at once), experience and location dropdowns. */
export function JobFilterBar({
  value,
  onChange,
  locations,
  counts,
}: {
  value: JobFilterState;
  onChange: (next: JobFilterState) => void;
  locations: string[];
  counts: { modes: Record<string, number>; types: Record<string, number> };
}) {
  const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
  const active = value.modes.length + value.types.length + (value.exp ? 1 : 0) + (value.location ? 1 : 0) > 0;
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Filter by job</span>
        {active && (
          <button type="button" onClick={() => onChange(EMPTY_JOB_FILTER)} className="text-[11px] font-semibold text-emerald-700 hover:underline">
            Clear job filters
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] text-gray-500">Work mode</span>
        {WORK_MODES.map((m) => (
          <button key={m.key} type="button" aria-pressed={value.modes.includes(m.key)} onClick={() => onChange({ ...value, modes: toggle(value.modes, m.key) })} className={chip(value.modes.includes(m.key))}>
            {m.label} <span className="opacity-60">{counts.modes[m.key] || 0}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] text-gray-500">Job type</span>
        {JOB_TYPES.map((t) => (
          <button key={t.key} type="button" aria-pressed={value.types.includes(t.key)} onClick={() => onChange({ ...value, types: toggle(value.types, t.key) })} className={chip(value.types.includes(t.key))}>
            {t.label} <span className="opacity-60">{counts.types[t.key] || 0}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select value={value.exp} onChange={(e) => onChange({ ...value, exp: e.target.value })} aria-label="Experience" className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700">
          <option value="">Any experience</option>
          {EXP_BUCKETS.map((b) => (
            <option key={b.key} value={b.key}>{b.label}</option>
          ))}
        </select>
        <select value={value.location} onChange={(e) => onChange({ ...value, location: e.target.value })} aria-label="Location" className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700">
          <option value="">Any location</option>
          {locations.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
      </div>
      <p className="text-[10px] text-gray-400">Read from the recruiter's post. Posts that don't say are hidden while a filter is on.</p>
    </div>
  );
}

/** Small tags: Remote · Internship · 1-3 yrs · Pune. Nothing when the post didn't say. */
export function JobBadges({ c }: { c: JobFields }) {
  const exp = expLabel(c.expMin, c.expMax);
  const tags = [
    c.workMode && { icon: Briefcase, text: workModeLabel(c.workMode), tone: "bg-violet-50 text-violet-700" },
    c.jobType && { icon: c.jobType === "internship" ? GraduationCap : Clock, text: jobTypeLabel(c.jobType), tone: "bg-amber-50 text-amber-700" },
    exp && { icon: Clock, text: exp, tone: "bg-sky-50 text-sky-700" },
    c.location && { icon: MapPin, text: c.location, tone: "bg-gray-100 text-gray-700" },
  ].filter(Boolean) as Array<{ icon: typeof Briefcase; text: string; tone: string }>;
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((t) => (
        <span key={t.text} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${t.tone}`}>
          <t.icon className="h-3 w-3" /> {t.text}
        </span>
      ))}
    </div>
  );
}

/** The post text, 2 lines with "Show full post", plus the LinkedIn link (or why there is none). */
export function PostDescription({ c, compact = false, showMissingLink = false }: { c: JobFields; compact?: boolean; showMissingLink?: boolean }) {
  const [open, setOpen] = useState(false);
  const long = c.postSnippet.length > 160;
  return (
    <div className="space-y-1">
      {c.postSnippet && (
        <p className={`whitespace-pre-line text-[11px] leading-relaxed text-gray-600 ${open ? "" : compact ? "line-clamp-1" : "line-clamp-2"}`}>{c.postSnippet}</p>
      )}
      <div className="flex flex-wrap items-center gap-3 text-[11px]">
        {long && (
          <button type="button" onClick={() => setOpen((v) => !v)} className="font-semibold text-gray-600 hover:text-gray-900 hover:underline">
            {open ? "Show less" : "Show full post"}
          </button>
        )}
        {c.postUrl ? (
          <a href={c.postUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline">
            View LinkedIn post <ExternalLink className="h-3 w-3" />
          </a>
        ) : showMissingLink ? (
          <span className="text-gray-400">No post link</span>
        ) : null}
      </div>
    </div>
  );
}
