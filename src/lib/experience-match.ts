/**
 * Skip words about job level, by years of experience. A job is skipped when its title has one, so a fresher
 * must not block "Trainee" and someone with 8 years should. Other words (Nurse, Unpaid...) are left alone.
 */
const LEVEL_WORDS: Array<{ under: number; words: string[] }> = [
  { under: 1, words: ["Senior", "Team Lead", "Principal", "Director", "Vice President"] },
  { under: 3, words: ["Intern", "Internship", "Senior", "Team Lead", "Principal", "Director", "Vice President"] },
  { under: 6, words: ["Intern", "Internship", "Trainee", "Apprentice", "Fresher", "Director", "Vice President"] },
  { under: Infinity, words: ["Intern", "Internship", "Trainee", "Apprentice", "Fresher", "Entry Level", "Junior"] },
];
const ALL_LEVEL_WORDS = new Set([...LEVEL_WORDS.flatMap((l) => l.words), "Interns", "Trainees", "Freshers"].map((w) => w.toLowerCase()));

/** The level words for these years, without any the user is looking for (their job titles or job types). */
export function levelExcludeWords(years: string, jobTitles: string[], jobTypes: string[]): string[] {
  const y = Number(years);
  if (!years.trim() || !Number.isFinite(y) || y < 0) return [];
  const wanted = ` ${jobTitles.join(" | ").toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const wantsInternship = jobTypes.includes("Internship") || /\b(intern|internship|trainee)\b/.test(wanted);
  return (LEVEL_WORDS.find((l) => y < l.under)?.words || []).filter(
    (w) => !wanted.includes(` ${w.toLowerCase()} `) && !(wantsInternship && /^(intern|trainee|apprentice)/i.test(w))
  );
}

/** The skip list with its level words replaced by the ones that fit these years. */
export function excludeWordsForExperience(list: string[], years: string, jobTitles: string[], jobTypes: string[]): string[] {
  if (!years.trim() || !Number.isFinite(Number(years))) return list;
  return [...list.filter((w) => !ALL_LEVEL_WORDS.has(w.trim().toLowerCase())), ...levelExcludeWords(years, jobTitles, jobTypes)];
}

/** LinkedIn "Experience level" filter for these years. Kept a little wide: companies label the same job differently. */
export function experienceLevelsFor(years: string): string[] {
  const y = Number(years);
  if (!years.trim() || !Number.isFinite(y) || y < 0) return [];
  if (y < 1) return ["Internship", "Entry level"];
  if (y < 3) return ["Entry level", "Associate"];
  if (y < 6) return ["Entry level", "Associate", "Mid-Senior level"];
  if (y < 10) return ["Associate", "Mid-Senior level"];
  return ["Mid-Senior level", "Director"];
}
