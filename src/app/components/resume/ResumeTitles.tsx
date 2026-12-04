import { ExternalLink } from "lucide-react";
import { pointsForRole, roleSlug, roleSorter, skillsForRole, summaryForRole } from "src/lib/resume-version";
import type { ResumeData } from "src/lib/resume-templates";

/** The resume led by one job title: same rules as leadWithRole (src/lib/resume-pdf.ts). */
export function resumeForTitle(data: ResumeData, title: string): ResumeData {
  if (!title) return data;
  const { first } = roleSorter(title);
  const text = (s: string) => s;
  const all = [...data.skills.frontend, ...data.skills.backend, ...data.skills.other];
  const skills = { frontend: first(data.skills.frontend, text), backend: first(data.skills.backend, text), other: first(data.skills.other, text) };
  const group = (["frontend", "backend", "other"] as const).find((g) => skills[g].length) || "other";
  skills[group] = skillsForRole(skills[group], title);
  return {
    ...data,
    headline: title,
    summary: summaryForRole(data.summary, title),
    skills,
    experience: data.experience.map((e) => ({ ...e, description: Array.isArray(e.description) ? pointsForRole({ title: e.title, points: e.description }, title, all) : e.description })),
    projects: first(data.projects, (p) => `${p.name} ${p.description || ""} ${(p.technologies || []).join(" ")}`),
  };
}

/** One tile per job title the user is looking for. Picking one changes every template below. */
export function ResumeTitles({ titles, selected, onSelect, data }: { titles: string[]; selected: string; onSelect: (title: string) => void; data: ResumeData }) {
  if (!titles.length) return null;
  const skills = [...data.skills.frontend, ...data.skills.backend, ...data.skills.other];
  return (
    <div className="rounded-xl border border-purple-100 bg-purple-50/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-gray-900">Your resume for each job title</h2>
          <p className="text-[11px] text-gray-600">Pick a title and it goes into your summary, skills and matching jobs, in every template.</p>
        </div>
        <a
          href={`/api/user/resume/pdf${selected ? `?role=${roleSlug(selected)}` : ""}`}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-50"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Open as PDF
        </a>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" role="radiogroup" aria-label="Job title">
        {["", ...titles].map((title) => {
          const on = selected === title;
          const n = title ? roleSorter(title).count(skills, (s) => s) : 0;
          return (
            <button
              key={title || "original"}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onSelect(title)}
              className={`rounded-xl border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${on ? "border-[#6047f5] bg-white ring-2 ring-purple-200" : "border-gray-200 bg-white hover:border-purple-300"}`}
            >
              <span className={`block truncate text-xs font-bold ${on ? "text-purple-700" : "text-gray-900"}`}>{title || "My original resume"}</span>
              <span className="block text-[11px] text-gray-500">{!title ? "As you wrote it" : n ? `${n} matching skill${n === 1 ? "" : "s"} first` : "Leads with this title"}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
