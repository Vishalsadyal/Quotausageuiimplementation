// The default message to a recruiter in HR Contacts: what recruiters ask for first, from the user's saved answers.
// {name}, {job_title} and {company} are filled in per recruiter (fillTemplate in HrBulkSend).

/** Saved answers the details come from, best source first. */
const SOURCES = {
  years: ["years_of_experience", "cp_pref_years_of_experience"],
  skills: ["core_skills", "skills"],
  current: ["current_ctc", "cp_pref_current_ctc"],
  expected: ["expected_ctc", "expected_salary", "cp_pref_desired_salary", "cp_pref_salary_min"],
  notice: ["notice_period_days", "notice_period"],
  city: ["current_city", "current_location"],
  mode: ["cp_pref_work_mode"],
  type: ["cp_pref_job_types", "job_types"],
} as const;
export const DETAIL_KEYS = Object.values(SOURCES).flat() as string[];

/** "650000", "6,50,000 INR" or "6.5" as lakhs a year; null when it isn't clearly one of those. */
function lakhs(value: string): number | null {
  const n = Number(value.replace(/,/g, "").replace(/\b(inr|rs\.?|lpa|lakhs?|lacs?|per annum|p\.?a\.?)(?![a-z])|₹/gi, "").trim());
  if (!(n > 0)) return null;
  const l = n >= 100_000 ? n / 100_000 : n <= 200 ? n : 0;
  return l && l <= 200 ? Math.round(l * 10) / 10 : null;
}

/** "Experience: 3 years" and so on; only what the user has saved. `rupees` false: no LPA amounts (a user abroad).
 * `justTyped`: the salaries were typed by the user just now, so a low expected one and a current CTC of 0 are shown too. */
export function messageDetails(answers: Map<string, string>, city: string, rupees: boolean, justTyped = false): string[] {
  const read = (key: keyof typeof SOURCES) => SOURCES[key].map((k) => (answers.get(k) || "").trim()).find(Boolean) || "";
  const list = (value: string, max: number) => value.replace(/[[\]"]/g, "").split(",").map((v) => v.trim()).filter((v) => v && !/^any$/i.test(v)).slice(0, max).join(", ");
  const lines: string[] = [];
  const add = (label: string, value: string) => value && lines.push(`${label}: ${value}`);

  const years = read("years");
  if (/^\d+(\.\d+)?\+?$/.test(years)) add("Experience", parseFloat(years) === 0 ? "Fresher" : `${years} year${years === "1" ? "" : "s"}`);
  add("Key skills", list(read("skills"), 6));
  if (rupees) {
    const current = lakhs(read("current"));
    const expected = SOURCES.expected.map((k) => lakhs(answers.get(k) || "")).find((n) => n !== null && (justTyped || n >= Math.max(2, current || 0))); // lower = a search filter's default
    add("Current CTC", current ? `${current} LPA` : justTyped && Number(read("current") || NaN) === 0 ? (parseFloat(years) < 1 ? "0 (fresher)" : "0") : "");
    add("Expected CTC (ETC)", expected ? `${expected} LPA` : "");
  }
  const notice = read("notice");
  add("Notice period", /^0( days?)?$|immediate|available now/i.test(notice) ? "Immediate joiner" : /^\d+$/.test(notice) ? `${notice} days` : /\d|serving/i.test(notice) && notice.length <= 30 ? notice : "");
  add("Current location", city.trim() || (read("city").length <= 50 ? read("city") : ""));
  add("Work mode", list(read("mode"), 3));
  add("Job type", list(read("type"), 3));
  return lines;
}

export type AboutMe = { details: string[]; contact: string[] };

export function recruiterTemplate(myName: string, about?: AboutMe) {
  const details = [myName && `Name: ${myName}`, "Role: {job_title}", ...(about?.details || [])].filter(Boolean);
  return [
    "Hi {name},",
    "I saw your post about the {job_title} role at {company} and I'd like to apply. Here are my details:",
    details.map((line) => `• ${line}`).join("\n"),
    "If my profile fits, I'd be glad to talk. I can share anything else you need.",
    ["Thanks,", myName, ...(about?.contact || [])].filter(Boolean).join("\n"),
  ].join("\n\n");
}

/** One of our own earlier default messages, not something the user wrote. */
export const isStockMessage = (text: string) =>
  /^Hi \{name\}[!,]\s+I saw your hiring post on LinkedIn about the \{job_title\} role( at \{company\})?\.\s+I am actively looking for new opportunities[^]*(share more details|Thank you for your time)\.\s+Best regards/.test(text) ||
  /^Hi \{name\},\s+I saw your post about the \{job_title\} role at \{company\} and I'd love to be considered\. I think my experience is a strong fit\.\s+Thanks,/.test(text);
