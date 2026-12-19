/**
 * Shared job-title checks for the Naukri, Indeed and LinkedIn runs (loaded before each site's content script).
 *
 * Why: an audit of 1 Nov - 2 Dec 2026 found ~44% of Naukri applies and ~18% of Indeed applies had a title
 * with no word in common with the user's target job titles ("IT Intern", "Digital Marketing Intern",
 * "Financial Planning" for a Java developer). Naukri / Indeed only checked that one skill word appeared
 * anywhere in the job (Naukri's skill tags, Indeed's summary), and generic words ("Agile", "Git", "SQL",
 * "ChatGPT") are in almost every job. 492 senior / lead / manager jobs also went to users with under 3 years.
 */

// Words in a job title that don't say which role it is ("Senior Java Developer" -> role word "java").
const CP_ROLE_GENERIC = new Set(
  (
    "developer developers engineer engineers engineering programmer programmers intern interns internship trainee trainees " +
    "fresher freshers graduate graduates junior jr senior sr lead associate assistant principal staff head chief " +
    "executive specialist consultant officer member professional expert i ii iii iv v 1 2 3 4 " +
    "the and or of for in with to at on a an remote hybrid onsite wfh office work from home full time part contract " +
    "permanent temporary urgent urgently immediate immediately joiner joiners hiring opening openings vacancy required " +
    "requirement wanted job jobs role roles position positions team opportunity level entry mid it"
  ).split(" "),
);

// Words that name a kind of job but not the field: "Manager" alone must not link "Sales Operations Manager" to
// "Key Account Manager", nor "Data Analyst" to "Financial Analyst".
const CP_ROLE_WEAK = new Set(
  "manager managers management master director coordinator representative supervisor administrator admin analyst analysts architect".split(" "),
);

// Same role, different words.
const CP_ROLE_SYNONYMS = {
  fullstack: ["full", "stack", "mern", "mean"],
  backend: ["back", "server", "api"],
  frontend: ["front", "ui"],
  sde: ["software"],
  swe: ["software"],
  j2ee: ["java"],
  springboot: ["spring", "boot", "java"],
  reactjs: ["react"],
  nodejs: ["node"],
  dotnet: ["net"],
  golang: ["go"],
  genai: ["ai", "generative"],
  finance: ["financial"],
  audit: ["auditor"],
  accountant: ["accounting", "accounts"],
  operations: ["operation"],
  qa: ["quality", "test", "testing", "tester"],
  sdet: ["test", "testing", "qa", "automation"],
  devops: ["sre", "reliability"],
  hr: ["human", "resources", "recruiter", "recruitment", "talent"],
  recruiter: ["recruitment", "recruiting"],
};

/** "Full-Stack .NET / React.js Developer (Java)" -> ["fullstack", "dotnet", "reactjs", "java"]. */
function cpRoleTokens(text) {
  const t = ` ${String(text || "").toLowerCase()} `
    .replace(/full[\s-]*stack/g, " fullstack ")
    .replace(/back[\s-]*end/g, " backend ")
    .replace(/front[\s-]*end/g, " frontend ")
    .replace(/spring[\s-]*boot/g, " springboot ")
    // One role word each: "Business Intelligence" is not "Artificial Intelligence", "Learning & Development" not ML.
    .replace(/business intelligence/g, " bi ")
    .replace(/artificial intelligence/g, " ai ")
    .replace(/(machine|deep)[\s-]+learning/g, " ml ")
    .replace(/\bgen[\s-]*ai\b/g, " genai ")
    .replace(/react[\s.]*js/g, " reactjs ")
    .replace(/node[\s.]*js/g, " nodejs ")
    .replace(/\.net\b|\bdot[\s-]*net\b/g, " dotnet ")
    .replace(/c\+\+/g, " cpp ")
    .replace(/c#/g, " csharp ")
    .replace(/[^a-z0-9]+/g, " ");
  return t.split(" ").filter((w) => w && !CP_ROLE_GENERIC.has(w));
}

/** A token and everything it also stands for ("fullstack" -> fullstack, full, stack, mern, mean). */
function cpRoleExpand(tokens) {
  const out = new Set();
  for (const token of tokens) {
    out.add(token);
    for (const alias of CP_ROLE_SYNONYMS[token] || []) out.add(alias);
    for (const [key, aliases] of Object.entries(CP_ROLE_SYNONYMS)) if (aliases.includes(token)) out.add(key);
  }
  return out;
}

function cpRoleList(value) {
  return (Array.isArray(value) ? value : String(value || "").split(/[,\n;|]/)).map((v) => String(v || "").trim()).filter(Boolean);
}

/**
 * Does the job title fit one of the target job titles? "" = yes (or no targets set), otherwise the reason.
 * A title fits when it shares a role word with any target ("Associate Software Engineer" fits "Software
 * Engineer", "Node Js Backend Developer" fits "Backend Engineer"); generic words like "Engineer" or "Intern" alone
 * don't count, and neither do "Manager" / "Analyst" without the field (CP_ROLE_WEAK).
 */
function cpTitleTargetReason(title, searchTerms) {
  const targets = cpRoleList(searchTerms);
  if (!targets.length || !String(title || "").trim()) return "";
  const titleWords = cpRoleExpand(cpRoleTokens(title));
  if (!titleWords.size) return `"${String(title).slice(0, 50)}" doesn't name a role from your job titles`;
  for (const target of targets) {
    const targetTokens = [...new Set(cpRoleTokens(target))];
    // A target with no role word ("Fresher", "Intern", "IT Jobs") can't narrow anything: any title fits.
    if (!targetTokens.length) return "";
    const shared = targetTokens.filter((token) => [...cpRoleExpand([token])].some((w) => titleWords.has(w)));
    if (!shared.length) continue;
    const field = targetTokens.filter((token) => !CP_ROLE_WEAK.has(token));
    // A target that is only "Manager" or "Analyst": that word is all there is to go by.
    if (!field.length) return "";
    if (!shared.some((token) => !CP_ROLE_WEAK.has(token))) continue;
    // "Sales Operations Manager" needs two of its words ("Sales Manager", "Operations Manager"), or it would
    // also take "Medical Sales Representative".
    if (field.length >= 2 && field.length < targetTokens.length && shared.length < 2) continue;
    return "";
  }
  const shown = targets.slice(0, 4).join(", ") + (targets.length > 4 ? ", ..." : "");
  return `Title doesn't match your job titles (${shown})`;
}

/** A senior / lead / manager title for someone with under 3 years: the reason, else "". */
const CP_SENIOR_RE = /\b(senior|sr\.?|lead|principal|staff|architect|head|manager|director|vp|avp|chief)\b/i;

/**
 * A senior / lead / manager title for someone with under 3 years: the reason, else "".
 * Not when the user's own job titles ask for such roles ("Senior .NET Developer", "Engineering Manager").
 */
function cpSeniorTitleReason(title, years, searchTerms) {
  const y = Number(years);
  if (!Number.isFinite(y) || y < 0 || y >= 3) return "";
  if (!CP_SENIOR_RE.test(String(title || ""))) return "";
  if (cpRoleList(searchTerms).some((term) => CP_SENIOR_RE.test(term))) return "";
  return `Senior role ("${String(title).slice(0, 40)}"), you have ${y} years`;
}

/**
 * The settings a Naukri / Indeed run uses: that site's own job titles and locations from the dashboard
 * (Preferences > Naukri & Indeed) when set, else the main ones. Applied once where each site loads settings.
 */
function cpSiteSettings(settings, site) {
  const s = settings && typeof settings === "object" ? settings : {};
  const titles = cpRoleList(s[`${site}SearchTerms`]);
  const places = cpRoleList(s[`${site}Locations`]);
  if (!titles.length && !places.length) return s;
  return {
    ...s,
    ...(titles.length ? { searchTerms: titles } : {}),
    ...(places.length ? { searchLocation: places[0], filterLocations: places } : {}),
  };
}

/**
 * A pay question in another currency than rupees: named in the question, or the job is in another country. The
 * dashboard converts the saved salary (src/lib/salary-money.ts); a saved answer to it must not be used, or kept.
 */
function cpForeignSalary(question, jobLocation = "") {
  const q = String(question || "");
  if (!/\b(salar\w*|ctc|compensation|remuneration|stipend|wages?|pay|(hourly|monthly|daily) rate|rate per)\b/i.test(q)) return false;
  if (/[$€£]|\b(usd|eur|gbp|aed|sar|qar|kwd|omr|bhd|aud|nzd|sgd|hkd|myr|chf|dollars?|euros?|pounds?|dirhams?|ri(y)?als?|ringgit)\b|\b(in|\() ?cad\b/i.test(q)) return true;
  if (/₹|\b(inr|rs|rupees?|lpa|lakhs?|lacs?|ctc)\b|local currency/i.test(q) || /\bindia\b/i.test(jobLocation)) return false;
  return /united arab emirates|\buae\b|dubai|abu dhabi|saudi arabia|riyadh|qatar|doha|kuwait|\boman\b|bahrain|singapore|hong kong|malaysia|united kingdom|\buk\b|england|london|canada|toronto|australia|sydney|melbourne|new zealand|united states|\busa\b|germany|france|netherlands|ireland|spain|italy|portugal|belgium|austria|switzerland/i.test(jobLocation);
}

/**
 * More applicants than the user wants ("Max applicants" preference)? The reason, else "".
 * LinkedIn: "57 applicants", "Over 100 people clicked apply"; Naukri: "Applicants: 100+". No number shown = it fits.
 */
function cpTooManyApplicants(text, max) {
  const limit = Number(max);
  const t = String(text || "").replace(/,/g, "");
  if (!(limit > 0) || /\b(first|fewer than|less than|under) \d+/i.test(t)) return "";
  const m = t.match(/(over |more than )?(\d+)\s*(\+)?\s*(?:applicants?|people clicked apply|clicked apply)/i) || t.match(/applicants?\s*:\s*(over |more than )?(\d+)\s*(\+)?/i);
  if (!m) return "";
  const over = Boolean(m[1] || m[3]);
  return Number(m[2]) + (over ? 1 : 0) > limit ? `${over ? "Over " : ""}${m[2]} applicants (your limit is ${limit})` : "";
}

const CP_NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15 };

/**
 * Years of experience a job post asks for: the LOWEST number that is really about experience (a post hiring
 * junior 1+ / senior 5+ / staff 8+ fits from 1). 0 when none. Reads "Minimum 3 years", "Min. 3 yrs",
 * "3 years minimum", "minimum of 3 years", "three years", "3-5 years", "2 to 4 yrs", "3+ yrs exp",
 * "Experience: 3 Years", "3 Years Experience Required"; ignores "founded 10 years ago", "5 years warranty"...
 */
function cpYearsFromText(text) {
  const raw = String(text || "")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen)(?=[\s-]*(?:\+|plus)?\s*(?:years?|yrs?)\b)/gi, (w) => String(CP_NUMBER_WORDS[w.toLowerCase()]))
    .replace(/\b(min|exp|yrs?)\./gi, "$1 ");
  const re = /(\d{1,2})(?:\.\d)?\s*(\+|plus|(?:-|–|to)\s*\d{1,2}\+?)?\s*(?:years?|yrs?)\b/gi;
  const values = [];
  for (const m of raw.matchAll(re)) {
    const n = Number(m[1]);
    if (!Number.isFinite(n) || n <= 0 || n > 30) continue;
    const prev = raw[m.index - 1] || " ";
    if (/[\d.,₹$]/.test(prev)) continue; // part of a bigger number
    const before = raw.slice(Math.max(0, m.index - 45), m.index);
    const after = raw.slice(m.index + m[0].length, m.index + m[0].length + 60);
    if (/^\s*(old|ago|of age|in business|in a row|running|warranty|history|young)\b/i.test(after) || /\b(founded|since|established|over the (?:past|last)|in the (?:past|last|next)|within|every|for the past)\s*$/i.test(before)) continue;
    const aboutExperience =
      Boolean(m[2]) ||
      /^\s*'?s?\s*(of\s+)?(relevant\s+|professional\s+|hands[- ]on\s+|proven\s+|total\s+|industry\s+|work\s+)?(experience|exp\b|minimum|min\b|required|mandatory|needed|building|working|developing|in\s|as\s|with\s|designing|managing|leading)/i.test(after) ||
      /\b(experience|exp|minimum|min|at least|atleast|requires?|required|need|needs)\b[^.\n]{0,25}$/i.test(before);
    if (aboutExperience) values.push(n);
  }
  return values.length ? Math.min(...values) : 0;
}
