/**
 * Reads job details out of a LinkedIn hiring post's text, for the HR Contacts filters:
 * work mode (remote / hybrid / office), job type (full time / internship / contract),
 * experience range in years, location, and a cleaner job title. Rules only, no AI calls.
 */

export type WorkMode = "remote" | "hybrid" | "onsite" | "";
export type JobType = "fulltime" | "internship" | "contract" | "";

export type JobDetails = {
  workMode: WorkMode;
  jobType: JobType;
  expMin: number | null;
  expMax: number | null;
  location: string;
  jobTitle: string;
};

/** LinkedIn's "Feed post · Name • 1st · Headline · 1d •" header that the old extension saved in front of the text. */
export function stripPostHeader(text: string) {
  let t = String(text || "").replace(/\s+/g, " ").trim();
  t = t.replace(/^feed post\s+/i, "");
  // The header ends at the post age: "1d • Follow", "15m Follow", "Aug 9 Follow", "Oct 29, 2025 • Edited Connect".
  const age = t
    .slice(0, 400)
    .match(/(?:\b\d{1,2}\s?(?:m|h|d|w|mo|yr)s?|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s\d{1,2}(?:,\s\d{4})?)\s*(?:•\s*)?(?:edited\s*•?\s*)?(?:follow|connect|•)\s*/i);
  if (age && age.index !== undefined) t = t.slice(age.index + age[0].length);
  return t.trim();
}

function detectWorkMode(text: string): WorkMode {
  const t = text.toLowerCase();
  if (/\bhybrid\b/.test(t)) return "hybrid";
  const remote = /\b(remote|work\s*from\s*home|wfh|fully\s+remote|remote\s*-?\s*first)\b/.test(t) && !/\bnot\s+remote\b|\bno\s+remote\b/.test(t);
  const onsite = /\b(on-?site|onsite|work\s*from\s*office|wfo|in-?office|office\s+based|on\s+site)\b/.test(t);
  if (remote && onsite) return "hybrid";
  if (remote) return "remote";
  if (onsite) return "onsite";
  return "";
}

function detectJobType(text: string): JobType {
  const t = text.toLowerCase();
  if (/\b(intern|interns|internship|internships|stipend|summer\s+trainee)\b/.test(t)) return "internship";
  if (/\b(contract|contractual|c2h|contract[-\s]to[-\s]hire|freelance|freelancer|part[-\s]?time)\b/.test(t)) return "contract";
  if (/\b(full[-\s]?time|permanent|fte)\b/.test(t)) return "fulltime";
  return "";
}

const YEARS = "(?:\\+?\\s*)(?:yrs?|years?|yoe)";

function detectExperience(text: string): { expMin: number | null; expMax: number | null } {
  const t = text.toLowerCase().replace(/–|—/g, "-");
  // "3-5 years", "3 to 5 yrs", "3 - 5+ years"
  const range = t.match(new RegExp(`\\b(\\d{1,2}(?:\\.\\d)?)\\s*(?:-|to)\\s*(\\d{1,2}(?:\\.\\d)?)\\s*${YEARS}`));
  if (range) {
    const a = Math.floor(Number(range[1]));
    const b = Math.ceil(Number(range[2]));
    if (a <= b && b <= 40) return { expMin: a, expMax: b };
  }
  // "5+ years", "minimum 4 years", "experience: 2 years"
  const plus = t.match(new RegExp(`\\b(\\d{1,2})\\s*\\+\\s*(?:yrs?|years?|yoe)`));
  if (plus && Number(plus[1]) <= 40) return { expMin: Number(plus[1]), expMax: null };
  const single = t.match(new RegExp(`(?:experience|exp|minimum|min\\.?|at\\s+least)\\s*[:\\-]?\\s*(?:of\\s+)?(\\d{1,2})\\s*${YEARS}`)) ||
    t.match(new RegExp(`\\b(\\d{1,2})\\s*${YEARS}\\s*(?:of\\s+)?(?:experience|exp)`));
  if (single && Number(single[1]) <= 40) return { expMin: Number(single[1]), expMax: null };
  if (/\b(freshers?|entry[-\s]level|0\s*years?|graduates?\s+20\d\d|20\d\d\s+(?:grads?|graduates?|pass\s*outs?|batch))\b/.test(t)) return { expMin: 0, expMax: 1 };
  return { expMin: null, expMax: null };
}

const CITIES: Array<[RegExp, string]> = [
  [/\b(bangalore|bengaluru|blr)\b/i, "Bengaluru"],
  [/\b(mumbai|navi mumbai|thane)\b/i, "Mumbai"],
  [/\bpune\b/i, "Pune"],
  [/\b(hyderabad|secunderabad)\b/i, "Hyderabad"],
  [/\bchennai\b/i, "Chennai"],
  [/\b(gurgaon|gurugram)\b/i, "Gurugram"],
  [/\bnoida\b/i, "Noida"],
  [/\b(new delhi|delhi ncr|delhi)\b/i, "Delhi"],
  [/\b(kolkata|calcutta)\b/i, "Kolkata"],
  [/\bahmedabad\b/i, "Ahmedabad"],
  [/\bjaipur\b/i, "Jaipur"],
  [/\b(chandigarh|mohali|panchkula)\b/i, "Chandigarh"],
  [/\bindore\b/i, "Indore"],
  [/\b(kochi|cochin)\b/i, "Kochi"],
  [/\b(trivandrum|thiruvananthapuram)\b/i, "Thiruvananthapuram"],
  [/\bcoimbatore\b/i, "Coimbatore"],
  [/\bnagpur\b/i, "Nagpur"],
  [/\blucknow\b/i, "Lucknow"],
  [/\bbhubaneswar\b/i, "Bhubaneswar"],
  [/\b(vadodara|baroda)\b/i, "Vadodara"],
  [/\bsurat\b/i, "Surat"],
  [/\b(visakhapatnam|vizag)\b/i, "Visakhapatnam"],
  [/\b(mysore|mysuru)\b/i, "Mysuru"],
  [/\bbhopal\b/i, "Bhopal"],
  [/\bdubai\b/i, "Dubai"],
  [/\bsingapore\b/i, "Singapore"],
];

function detectLocation(text: string) {
  const labelled = text.match(/(?:📍|\blocation|\bjob\s+location|\bwork\s+location|\bbased\s+in)\s*[:\-–]?\s*([A-Za-z][A-Za-z .,/&()-]{1,60})/i);
  const found: string[] = [];
  const scan = (s: string) => {
    for (const [re, name] of CITIES) if (re.test(s) && !found.includes(name)) found.push(name);
  };
  if (labelled) scan(labelled[1]);
  if (!found.length) scan(text);
  if (found.length) return found.slice(0, 3).join(", ");
  if (labelled) {
    const raw = labelled[1].split(/\s{2,}|\||•|\bexperience\b|\bexp\b|\bsalary\b|\bctc\b|\bnotice\b/i)[0].trim().replace(/[.,-]+$/, "");
    if (raw.length >= 3 && raw.length <= 40 && !/remote|hybrid|office/i.test(raw)) return raw;
  }
  return "";
}

/** A title the old extension made up ("Job Role Role", "React Role"), a hashtag line, or a sentence fragment. */
function isWeakTitle(title: string) {
  const t = title.trim();
  return !t || /^#/.test(t) || /\brole$/i.test(t) || /^(an?|the|now|talented|our)\b/i.test(t) || t.split(" ").length > 6;
}

/** "React Role" -> "React", "Job Role Role" -> "" (the old extension's fallback was "<keyword> Role"). */
function keywordFromWeakTitle(title: string) {
  const t = title.trim().replace(/(\s+role)+$/i, "").trim();
  if (/^#/.test(t) || /^(job|hiring post|hiring|freshers?|an?|the|now)$/i.test(t) || /^(an?|the|now|talented|our)\b/i.test(t) || t.split(" ").length > 6) return "";
  return t;
}

function detectTitle(text: string) {
  const patterns = [
    /\bhiring\s*[|:\-–]\s*([^|\n•#()]{3,50}?)\s*(?:[|•\n]|$)/i,
    /(?:position|role|designation|job\s*title|job\s*role|opening)\s*[:\-–]\s*([^\n\r,•|#()]{3,60})/i,
    /(?:we(?:'|’)?re|we\s+are|is|are)\s+hiring\s*(?:for\s+)?(?:an?\s+)?[:\-–!]*\s*([A-Za-z][A-Za-z0-9 /+#.&-]{2,50}?)(?=\s*(?:[-–|,.!(\n]|\bat\b|\bin\b|\bwith\b|\bfor\b|$))/i,
    /\bhiring\s+(?:for\s+)?(?:an?\s+)?([A-Z][A-Za-z0-9 /+#.&-]{2,50}?)(?=\s*(?:[-–|,.!(\n]|\bat\b|\bin\b|\bwith\b|$))/,
    /looking\s+for\s+(?:an?\s+)?(?:passionate|experienced|talented|skilled|motivated)?\s*([A-Za-z][A-Za-z0-9 /+#.&-]{2,45}?(?:engineer|developer|designer|manager|analyst|intern|executive|specialist|consultant|lead|architect|scientist|tester|administrator|associate|officer|recruiter))\b/i,
  ];
  const tidy = (raw: string) => {
    const t = raw.replace(/\s+/g, " ").trim().replace(/^[*_"'“]+|[*_"'”:\-–.!]+$/g, "").replace(/^(an?|the)\s+/i, "").trim();
    // "DATA ANALYST" -> "Data Analyst" (keeps short acronyms like "SAP", "QA").
    return t === t.toUpperCase() ? t.replace(/[A-Za-z][A-Za-z.]*/g, (w) => (w.length <= 3 ? w : w[0] + w.slice(1).toLowerCase())) : t;
  };
  for (const re of patterns) {
    const m = text.match(re);
    if (!m?.[1] || m.index === undefined) continue;
    // A title that runs to the very end of the text was probably cut off (older captures kept only 220 characters).
    if (m.index + m[0].length >= text.length && text.length <= 400) continue;
    const title = tidy(m[1]);
    if (title.length >= 3 && title.length <= 60 && !/^(the|a|an|our|you|now|immediately|urgently)$/i.test(title)) return title;
  }
  return "";
}

/** Everything the filters need, from the stored job title and the post text. */
export function extractJobDetails(input: { jobTitle?: string; postText?: string; location?: string }): JobDetails {
  const body = stripPostHeader(input.postText || "");
  const all = `${input.jobTitle || ""}\n${body}`;
  const exp = detectExperience(all);
  let jobType = detectJobType(all);
  if (!jobType && exp.expMin !== null && exp.expMin >= 1) jobType = "fulltime";
  const currentTitle = String(input.jobTitle || "").trim();
  const jobTitle = isWeakTitle(currentTitle) ? detectTitle(body) || keywordFromWeakTitle(currentTitle) : currentTitle;
  return {
    workMode: detectWorkMode(all),
    jobType,
    ...exp,
    location: (input.location || "").trim() || detectLocation(body),
    jobTitle,
  };
}

export const WORK_MODE_LABEL: Record<Exclude<WorkMode, "">, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "In office" };
export const JOB_TYPE_LABEL: Record<Exclude<JobType, "">, string> = { fulltime: "Full time", internship: "Internship", contract: "Contract / part time" };
