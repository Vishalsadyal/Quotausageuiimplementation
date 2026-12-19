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
    // {post_link} on its own line: dropped when the post link isn't known (fillTemplate in HrBulkSend).
    "I saw your post about the {job_title} role at {company} and I'd like to apply.\nYour post: {post_link}",
    "Here are my details:",
    details.map((line) => `• ${line}`).join("\n"),
    "If my profile fits, I'd be glad to talk. I can share anything else you need.",
    ["Thanks,", myName, ...(about?.contact || [])].filter(Boolean).join("\n"),
  ].join("\n\n");
}

/** One of our own earlier default messages, not something the user wrote (or changed: any added text makes it theirs). */
export const isStockMessage = (text: string) =>
  /^Hi \{name\}[!,]\s+I saw your hiring post on LinkedIn about the \{job_title\} role( at \{company\})?\.\s+I am actively looking for new opportunities( and would be glad to share my profile)?\.(\s+Here is my work, if useful:\s+\S+)?\s+(I would love to connect and share more details|Thank you for your time)\.\s+Best regards(,\s*[^\n]*)?\s*$/.test(text) ||
  /^Hi \{name\},\s+I saw your post about the \{job_title\} role at \{company\} and I'd love to be considered\. I think my experience is a strong fit\.\s+Thanks,/.test(text);

// ---------------------------------------------------------------- LinkedIn outreach placeholders
// {my_details}, {resume_link} and {post_link} in the WhatsApp / email messages (Auto Apply > Messages) are filled in
// when each message is sent: the extension reads the user's current details and resume link from
// /api/user/outreach-details (so a changed CTC or notice period is never sent out of date) and {post_link} is the
// LinkedIn post the recruiter wrote. A placeholder with nothing to fill drops its whole line, so keep each on its own line.

export const MY_DETAILS = "{my_details}";
export const RESUME_LINK = "{resume_link}";
export const POST_LINK = "{post_link}";

/** "• Experience: 3 years\n• Current CTC: 6 LPA ...", the block {my_details} becomes. */
export const detailsBlock = (details: string[]) => details.map((line) => `• ${line}`).join("\n");

/**
 * Fills {my_details}, {resume_link} and {post_link}; a placeholder with no value removes the whole line it is on.
 * `undefined` leaves that placeholder for a later step (e.g. withResume picks a resume version per recruiter).
 */
export function fillMyDetails(text: string, details: string[] | undefined, resumeLink?: string, postLink?: string) {
  const dropLine = (t: string, token: string) => t.split("\n").filter((line) => !line.includes(token)).join("\n");
  const fill = (t: string, token: string, value: string | undefined) =>
    value === undefined ? t : value ? t.split(token).join(value) : dropLine(t, token);
  let out = fill(text, MY_DETAILS, details === undefined ? undefined : detailsBlock(details));
  out = fill(out, RESUME_LINK, resumeLink);
  out = fill(out, POST_LINK, postLink === undefined ? undefined : /^https:\/\/(www\.)?linkedin\.com\//i.test(postLink) ? postLink : "");
  return out.replace(/\n{3,}/g, "\n\n");
}

/** The default LinkedIn outreach message: like recruiterTemplate, but the details and resume stay placeholders. */
export function outreachTemplate(myName: string, contact: string[] = []) {
  return [
    "Hi {name},",
    `I saw your post about the {job_title} role at {company} and I'd like to apply.\nYour post: ${POST_LINK}`,
    "Here are my details:",
    [myName && `• Name: ${myName}`, "• Role: {job_title}", MY_DETAILS].filter(Boolean).join("\n"),
    `My resume: ${RESUME_LINK}`,
    "If my profile fits, I'd be glad to talk. I can share anything else you need.",
    ["Thanks,", myName, ...contact].filter(Boolean).join("\n"),
  ].join("\n\n");
}

/**
 * An older message without the placeholders, updated in one click: a detail block we wrote earlier ("• Current CTC: ..."
 * lines) becomes {my_details}, a fixed resume link becomes {resume_link}, and whatever is still missing is added.
 */
const SIGN_OFF = /^(thanks|thank you|best regards|regards|warm regards|best|sincerely)\b/i;

export function addDetailsPlaceholders(text: string) {
  const lines = text.split("\n");
  const DETAIL_LINE = /^•\s*(Experience|Key skills|Current CTC|Expected CTC|Notice period|Current location|Work mode|Job type):/i;
  const out: string[] = [];
  let placed = text.includes(MY_DETAILS);
  for (const line of lines) {
    if (DETAIL_LINE.test(line.trim())) {
      if (!placed) {
        out.push(MY_DETAILS);
        placed = true;
      }
      continue;
    }
    out.push(line);
  }
  let result = out.join("\n");
  // A fixed resume link from the old "Add my resume" button: /r/<slug>/<version>.
  if (!result.includes(RESUME_LINK)) result = result.replace(/https?:\/\/\S+\/r\/[a-z0-9-]+(\/[a-z0-9-]+)*/i, RESUME_LINK);
  const signOff = (parts: string[]) => parts.findIndex((p, i) => i > 0 && SIGN_OFF.test(p.trim()));
  if (!placed) {
    // After the first two paragraphs, but always before the sign-off.
    const parts = result.split("\n\n");
    const sign = signOff(parts);
    parts.splice(Math.min(2, sign > 0 ? sign : parts.length), 0, `My details:\n${MY_DETAILS}`);
    result = parts.join("\n\n");
  }
  if (!result.includes(RESUME_LINK)) {
    const parts = result.split("\n\n");
    const sign = signOff(parts);
    parts.splice(sign > 0 ? sign : parts.length, 0, `My resume: ${RESUME_LINK}`);
    result = parts.join("\n\n");
  }
  return result;
}

/** Adds "Your post: {post_link}" under the line that mentions the post (else after the greeting), once. */
export function addPostLink(text: string) {
  if (text.includes(POST_LINK)) return text;
  const parts = text.split("\n\n");
  const at = parts.findIndex((p, i) => i > 0 && /\bpost\b/i.test(p));
  if (at < 0) {
    parts.splice(Math.min(1, parts.length), 0, `I'm writing about your LinkedIn post: ${POST_LINK}`);
    return parts.join("\n\n");
  }
  parts[at] = `${parts[at]}\nYour post: ${POST_LINK}`;
  return parts.join("\n\n");
}

/** True when a WhatsApp / email message is missing any of the three placeholders. */
export const missingOutreachPlaceholders = (text: string) =>
  [MY_DETAILS, RESUME_LINK, POST_LINK].filter((token) => !text.includes(token));
