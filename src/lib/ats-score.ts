/**
 * ATS score for a resume's text: rules only (no AI call), so it is instant, free and gives the same score
 * for the same file. Seven checks add up to 100. With a job description, the keyword check compares
 * against that job's words instead of a general skills list.
 */

export type AtsCheck = {
  id: string;
  label: string;
  score: number;
  max: number;
  status: "good" | "ok" | "bad";
  tip: string;
};

export type AtsResult = {
  score: number;
  grade: "Excellent" | "Good" | "Needs work" | "Poor";
  wordCount: number;
  checks: AtsCheck[];
  foundKeywords: string[];
  missingKeywords: string[];
  jobMatch: boolean;
};

const SECTIONS: Array<{ key: string; label: string; re: RegExp }> = [
  { key: "summary", label: "Summary", re: /^\s*(professional\s+)?(summary|profile|objective|about me|career objective)\b/im },
  { key: "experience", label: "Experience", re: /^\s*(work\s+|professional\s+)?(experience|employment|work history|internships?)\b/im },
  { key: "education", label: "Education", re: /^\s*(education|academic|qualifications?)\b/im },
  { key: "skills", label: "Skills", re: /^\s*(technical\s+|core\s+|key\s+)?(skills|competencies|technologies|tech stack)\b/im },
  { key: "projects", label: "Projects", re: /^\s*(academic\s+|personal\s+|key\s+)?(projects?|achievements|accomplishments|certifications?)\b/im },
];

export const ACTION_VERBS = [
  "achieved", "built", "created", "designed", "developed", "delivered", "drove", "engineered", "established",
  "executed", "generated", "grew", "implemented", "improved", "increased", "launched", "led", "managed",
  "migrated", "optimized", "optimised", "owned", "reduced", "resolved", "scaled", "shipped", "spearheaded",
  "streamlined", "automated", "architected", "coordinated", "mentored", "negotiated", "trained", "analyzed",
  "analysed", "deployed", "integrated", "refactored", "won", "saved", "boosted", "cut", "accelerated",
  "troubleshot", "collaborated", "enhanced", "conducted", "maintained", "configured", "partnered", "revamped",
  "transformed", "modernized", "modernised", "secured", "tested", "debugged", "researched", "presented", "produced",
  "expanded", "upgraded", "consolidated", "simplified", "standardized", "standardised", "converted", "published",
  "supervised", "directed", "orchestrated", "pioneered", "initiated", "monitored", "documented", "evaluated",
];

// A broad list of skills recruiters search for, used when no job description is given.
const COMMON_SKILLS = [
  "javascript", "typescript", "react", "next.js", "node.js", "angular", "vue", "html", "css", "tailwind",
  "python", "java", "spring", "c++", "c#", ".net", "php", "laravel", "go", "kotlin", "swift", "flutter",
  "sql", "mysql", "postgresql", "mongodb", "redis", "graphql", "rest", "api", "microservices",
  "aws", "azure", "gcp", "docker", "kubernetes", "ci/cd", "jenkins", "git", "linux", "terraform",
  "machine learning", "data analysis", "excel", "power bi", "tableau", "pandas", "tensorflow", "llm",
  "agile", "scrum", "jira", "testing", "selenium", "playwright", "figma", "seo", "salesforce", "sap",
  "communication", "leadership", "stakeholder", "project management", "sales", "marketing", "accounting",
  // web / cms / e-commerce
  "wordpress", "shopify", "magento", "woocommerce", "drupal", "joomla", "webflow", "bootstrap", "jquery", "sass",
  "redux", "webpack", "vite", "svelte", "nuxt", "express", "nestjs", "django", "flask", "fastapi", "rails", "ruby",
  "rust", "scala", "dart", "react native", "android", "ios", "firebase", "supabase", "prisma",
  "elasticsearch", "kafka", "rabbitmq", "nginx", "apache", "github actions", "gitlab", "bitbucket", "vercel", "netlify",
  "openai", "langchain", "nlp", "computer vision", "deep learning", "pytorch", "scikit-learn", "numpy", "spark",
  "hadoop", "airflow", "snowflake", "bigquery", "oracle", "sql server", "dynamodb", "cassandra", "sqlite",
  "chrome extension", "chrome extensions", "web scraping", "automation", "puppeteer", "cypress", "jest", "postman",
  "swagger", "oauth", "jwt", "websockets", "three.js", "d3", "photoshop", "illustrator", "canva", "google analytics",
  "hubspot", "zoho", "tally", "sap fico", "ms office", "powerpoint", "customer service", "negotiation",
];

const STOP = new Set(
  ("a an and are as at be by for from has have in is it its of on or that the to was were will with you your we our " +
    "this they their who what when where which while about into over under more most than then them also can able " +
    "work working job role team teams candidate candidates looking years year experience strong good great " +
    "required requirements preferred plus must should would using use used including etc responsibilities " +
    "skills skill knowledge ability company opportunity join new across within based well per day full time").split(" "),
);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (text: string, word: string) => new RegExp(`(^|[^a-z0-9])${escapeRe(word)}($|[^a-z0-9])`, "i").test(text);

/** The words and two-word phrases a job description repeats or names as skills (top 25). */
function jobKeywords(jd: string): string[] {
  const words = jd.toLowerCase().replace(/[^a-z0-9+#./\s-]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
  for (let i = 0; i < words.length - 1; i++) {
    const pair = `${words[i]} ${words[i + 1]}`;
    if (COMMON_SKILLS.includes(pair)) counts.set(pair, (counts.get(pair) || 0) + 3);
  }
  // Known skills always count; other words only when the job repeats them.
  return Array.from(counts.entries())
    .filter(([w, n]) => COMMON_SKILLS.includes(w) || n >= 2)
    .sort((a, b) => b[1] - a[1] || Number(COMMON_SKILLS.includes(b[0])) - Number(COMMON_SKILLS.includes(a[0])))
    .slice(0, 25)
    .map(([w]) => w);
}

function check(id: string, label: string, score: number, max: number, tip: string): AtsCheck {
  const s = Math.max(0, Math.min(max, Math.round(score)));
  return { id, label, score: s, max, status: s >= max * 0.8 ? "good" : s >= max * 0.5 ? "ok" : "bad", tip };
}

/** A rendered resume template's HTML as the plain text an ATS would read (one line per block, "• " bullets). */
export function htmlToPlainText(html: string): string {
  const body = html.replace(/^[\s\S]*?<body[^>]*>/i, "").replace(/<\/body>[\s\S]*$/i, "");
  return body
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(h[1-6]|div|p|li|ul|section)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&middot;/g, "·")
    .replace(/&bull;/g, "•")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

export function scoreResume(rawText: string, jobDescription = ""): AtsResult {
  const text = rawText.replace(/\r/g, "").replace(/ /g, " ");
  const lower = text.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const checks: AtsCheck[] = [];

  // 1. Contact details (10)
  const email = /[\w.+-]+@[\w-]+\.[\w.]+/.test(text);
  const phone = /(\+?\d[\d\s-]{8,}\d)/.test(text);
  const linkedin = /linkedin\.com\/in\//i.test(text) || /\blinkedin\b/i.test(text);
  const missingContact = [!email && "email", !phone && "phone number", !linkedin && "LinkedIn URL"].filter(Boolean);
  checks.push(check("contact", "Contact details", (email ? 4 : 0) + (phone ? 4 : 0) + (linkedin ? 2 : 0), 10,
    missingContact.length ? `Add your ${missingContact.join(", ")} at the top.` : "Email, phone and LinkedIn are all there."));

  // 2. Standard sections (20)
  const foundSections = SECTIONS.filter((s) => s.re.test(text));
  const missingSections = SECTIONS.filter((s) => !s.re.test(text)).map((s) => s.label);
  checks.push(check("sections", "Standard sections", foundSections.length * 4, 20,
    missingSections.length ? `ATS looks for standard headings. Missing: ${missingSections.join(", ")}.` : "All standard headings found."));

  // 3. Length (10): 350-900 words reads well for 1-2 pages.
  // 300+ words is a normal one-page resume (freshers included); 900+ starts to run past two pages.
  const lengthScore = wordCount < 150 ? 2 : wordCount < 300 ? 6 : wordCount <= 900 ? 10 : wordCount <= 1200 ? 7 : 4;
  checks.push(check("length", "Length", lengthScore, 10,
    wordCount < 300 ? `Only ${wordCount} words. Add detail to your experience and projects (aim for 300–800).`
      : wordCount > 900 ? `${wordCount} words is long. Keep it to 1–2 pages (about 300–800 words).`
      : `${wordCount} words: a good length.`));

  // 4. Measurable results (15): numbers, %, ₹/$, "x" multipliers in the text.
  const metrics = (text.match(/(\d+(\.\d+)?\s?(%|x\b|\+|k\b|lakh|cr\b|crore|users|customers|clients|hours|days|ms\b))|([₹$€£]\s?\d)/gi) || []).length;
  checks.push(check("impact", "Measurable results", metrics >= 6 ? 15 : metrics * 2.5, 15,
    metrics >= 6 ? `${metrics} numbers that show impact. Great.` : `Only ${metrics} numbers found. Show results: "cut load time by 40%", "served 20k users".`));

  // 5. Action verbs (10)
  const verbs = ACTION_VERBS.filter((v) => has(lower, v));
  // Bullets marked "•" (our templates' text): full marks when nearly all of them start with an action verb,
  // since a resume with 7 bullets can't show 8 different verbs.
  const verbRe = new RegExp(`^(${ACTION_VERBS.join("|")})\\b`, "i");
  const dotBullets = lines.filter((l) => /^[•●▪]\s?/.test(l)).map((l) => l.replace(/^[•●▪]\s?/, ""));
  const verbBullets = dotBullets.filter((l) => verbRe.test(l)).length;
  const allStartWithVerb = dotBullets.length >= 3 && verbBullets / dotBullets.length >= 0.85 && verbs.length >= 4;
  const verbScore = allStartWithVerb ? 10 : verbs.length >= 8 ? 10 : verbs.length * 1.25;
  checks.push(check("verbs", "Action verbs", verbScore, 10,
    verbScore >= 10 ? "Strong action verbs throughout." : `Start bullets with verbs like Built, Led, Improved, Reduced (found ${verbs.length}).`));

  // 6. Keywords (25): against the job description, or a general skills list.
  const jobMatch = jobDescription.trim().length > 80;
  let foundKeywords: string[];
  let missingKeywords: string[];
  let keywordScore: number;
  if (jobMatch) {
    const wanted = jobKeywords(jobDescription);
    foundKeywords = wanted.filter((k) => has(lower, k));
    missingKeywords = wanted.filter((k) => !has(lower, k));
    keywordScore = wanted.length ? (foundKeywords.length / wanted.length) * 25 : 15;
  } else {
    foundKeywords = COMMON_SKILLS.filter((k) => has(lower, k));
    missingKeywords = [];
    keywordScore = foundKeywords.length >= 12 ? 25 : foundKeywords.length * 2;
  }
  checks.push(check("keywords", jobMatch ? "Match with the job" : "Skills & keywords", keywordScore, 25,
    jobMatch
      ? missingKeywords.length ? `Your resume has ${foundKeywords.length} of this job's ${foundKeywords.length + missingKeywords.length} key words. Add the missing ones you really have.` : "Your resume covers this job's key words."
      : foundKeywords.length >= 12 ? `${foundKeywords.length} searchable skills found.` : `Only ${foundKeywords.length} searchable skills found. List your tools and skills by name. Paste a job description for an exact match.`));

  // 7. ATS-friendly formatting (10): readable text, bullets, no odd symbols, little first person.
  const oddChars = (text.match(/[^\x00-\x7F₹€£•–—’‘“”…·●▪✓]/g) || []).length;
  // PDF list markers are drawn, not text, so a bullet line often arrives without its "•": a line that starts
  // with an action verb is a bullet too.
  const verbStart = new RegExp(`^(${ACTION_VERBS.join("|")})\\b`, "i");
  const bullets = lines.filter((l) => /^[•\-*●▪◦‣–·]\s?/.test(l) || verbStart.test(l)).length;
  const firstPerson = (text.match(/\b(I|me|my)\b/g) || []).length;
  let fmt = 10;
  const fmtTips: string[] = [];
  if (oddChars > 15) { fmt -= 4; fmtTips.push("remove icons and special symbols (ATS can't read them)"); }
  if (bullets < 4) { fmt -= 3; fmtTips.push("use bullet points for your work"); }
  if (firstPerson > 6) { fmt -= 3; fmtTips.push(`drop "I / my" (found ${firstPerson})`); }
  checks.push(check("format", "ATS-friendly format", fmt, 10, fmtTips.length ? `To fix: ${fmtTips.join("; ")}.` : "Clean, readable text with bullet points."));

  const score = Math.max(0, Math.min(100, checks.reduce((n, c) => n + c.score, 0)));
  const grade = score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 50 ? "Needs work" : "Poor";
  return { score, grade, wordCount, checks, foundKeywords: foundKeywords.slice(0, 30), missingKeywords: missingKeywords.slice(0, 20), jobMatch };
}
