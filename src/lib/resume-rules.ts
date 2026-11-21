/**
 * Rule-based CV reader (no AI, no cost). Reads what Indian CVs usually state plainly:
 *   job title (the line under the name, a "Designation:" line, the summary's opening role, or the file name),
 *   years of experience ("5+ years of experience", "Experience: 8 Years", else from job date ranges),
 *   city (contact line / "Location:"), notice period, current / expected CTC, work mode, skills (skills section).
 * Anything it can't find stays empty, so nothing is made up.
 */
export type CvFacts = { jobTitle: string; experienceYears: string; city: string; noticePeriod: string; currentCtc: string; expectedCtc: string; workMode: string; skills: string[] };

const ROLE_WORD =
  /\b(engineer|developer|analyst|consultant|manager|tester|administrator|admin|architect|lead|specialist|designer|scientist|devops|sre|qa|programmer|executive|associate|officer|accountant|recruiter|coordinator|intern|trainee|support|technician|master)\b/i;
const HEADING =
  /^(professional |career |profile |executive )?(summary|profile|objective|about me|experience|work experience|professional experience|employment( history)?|education|academic|skills|technical skills|core (technical )?skills|key skills|core competencies|projects?|certifications?|achievements|personal details|declaration|languages|tools)\b/i;
const CITIES = [
  "Hyderabad", "Bengaluru", "Bangalore", "Chennai", "Mumbai", "Navi Mumbai", "Pune", "Delhi", "New Delhi", "Noida", "Gurugram", "Gurgaon", "Kolkata",
  "Ahmedabad", "Kochi", "Cochin", "Coimbatore", "Visakhapatnam", "Vizag", "Vijayawada", "Guntur", "Warangal", "Mysuru", "Mysore", "Mangaluru", "Thiruvananthapuram",
  "Trivandrum", "Jaipur", "Indore", "Bhopal", "Nagpur", "Lucknow", "Chandigarh", "Mohali", "Bhubaneswar", "Vadodara", "Surat", "Nashik", "Madurai",
  "Tirupati", "Nellore", "Kakinada", "Rajahmundry", "Ongole", "Kurnool", "Secunderabad", "Thane", "Faridabad", "Ghaziabad", "Remote",
];

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const lines = (text: string) => text.split("\n").map(clean).filter(Boolean);

// The contact block: lines before the first section heading.
function head(text: string) {
  const all = lines(text);
  const end = all.findIndex((l, i) => i > 0 && HEADING.test(l) && l.length < 45);
  return all.slice(0, end > 0 ? Math.min(end, 10) : 8);
}

function jobTitle(text: string, fileName: string) {
  const top = head(text);
  // 1. "Designation / Role / Title / Position: X"
  const labeled = text.match(/(?:^|\n)\s*(?:current\s+)?(?:designation|job title|title|role|position)\s*[:\-–]\s*([^\n|]{3,70})/i);
  if (labeled && ROLE_WORD.test(labeled[1])) return clean(labeled[1]);
  // 2. A line under the name: its first "|" part that names a role ("QA Engineer | Selenium | ...").
  for (const l of top.slice(1, 4)) {
    if (/@|\d{6,}|linkedin|http/i.test(l)) continue;
    const first = clean(l.split(/[|•·]/)[0]);
    if (first.length <= 60 && ROLE_WORD.test(first) && !/,\s*(india|[a-z]+ pradesh)/i.test(first)) return first;
  }
  // 3. The summary's opening: "<Role> with 5+ years of experience".
  const opening = text.match(/(?:^|\n)\s*(?:[•\-]\s*)?([A-Z][A-Za-z/&.+\- ]{3,60}?)\s+with\s+(?:over\s+|around\s+|nearly\s+)?\d+(?:\.\d+)?\+?\s*(?:years|yrs)/);
  if (opening && ROLE_WORD.test(opening[1])) return clean(opening[1]);
  // 4. The file name: "Vidyaraman_Multi Cloud DevOps Engineer.pdf".
  const fromFile = fileName
    .replace(/\.(pdf|docx?|txt)(\.(pdf|docx?))?$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b(resume|cv|updated|final|new|\d+)\b/gi, " ");
  const words = clean(fromFile).split(" ");
  const roleAt = words.findIndex((w) => ROLE_WORD.test(w));
  if (roleAt >= 0) {
    // Keep the words that describe the role: drop a leading person's name (first word when 3+ words).
    const start = words.length > 2 ? 1 : 0;
    const title = clean(words.slice(start, roleAt + 1).join(" "));
    if (title.length >= 3) return title.replace(/\bmc\b/i, "Multi-Cloud").replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return "";
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
function experience(text: string) {
  // Explicit first: "Experience: 8 Years", "5+ years of experience", "4.6 years of IT experience".
  const explicit =
    text.match(/(?:total\s+)?experience\s*[:\-–]\s*(\d+(?:\.\d+)?)\s*\+?\s*(?:years|yrs)/i) ||
    text.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years|yrs)(?:\s+and\s+\d+\s+months?)?\s+of\s+(?:[A-Za-z/ ]{0,30}\s)?experience/i) ||
    text.match(/experience\s+of\s+(\d+(?:\.\d+)?)\s*\+?\s*(?:years|yrs)/i) ||
    text.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years|yrs)\s+(?:in|into)\s+(?:the\s+)?(?:it|software|industry)/i);
  if (explicit) return explicit[1];
  // Else from job date ranges: "Jul 2022 – Dec 2025", "Oct 2022 – Present" (overlaps counted once).
  const ranges = [...text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s*'?(\d{2,4})\s*(?:–|-|to)\s*(present|current|till date|now|(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s*'?(\d{2,4}))/gi)];
  const now = new Date();
  const toMonths = (m: string, y: string) => {
    const year = Number(y.length === 2 ? `20${y}` : y);
    return year * 12 + (MONTHS[m.toLowerCase().slice(0, 4).replace(/t$/, "")] ?? MONTHS[m.toLowerCase().slice(0, 3)] ?? 0);
  };
  const spans = ranges
    .map((r) => {
      const from = toMonths(r[1], r[2]);
      const to = /present|current|till|now/i.test(r[3]) ? now.getFullYear() * 12 + now.getMonth() : toMonths(r[4], r[5]);
      return to > from && from > 1980 * 12 ? [from, to] : null;
    })
    .filter((x): x is number[] => Boolean(x))
    .sort((a, b) => a[0] - b[0]);
  // Education years ("2016 – 2018") have no month, so they are not counted here.
  let months = 0;
  let end = 0;
  for (const [a, b] of spans) {
    if (b <= end) continue;
    months += b - Math.max(a, end);
    end = b;
  }
  if (!months) return "";
  const years = months / 12;
  return years >= 1 ? String(Math.round(years * 10) / 10) : "0";
}

function city(text: string) {
  const labeled = text.match(/(?:current\s+)?(?:location|city|address)\s*[:\-–]\s*([^\n|]{2,80})/i);
  const pools = [labeled ? labeled[1] : "", head(text).join(" | ")];
  for (const pool of pools) {
    const hit = CITIES.find((c) => new RegExp(`\\b${c}\\b`, "i").test(pool));
    if (hit) return hit === "Bangalore" ? "Bengaluru" : hit === "Gurgaon" ? "Gurugram" : hit;
  }
  return "";
}

function notice(text: string) {
  if (/immediate(ly)?\s+(joiner|joining|available)|available\s+(to\s+join\s+)?immediately|notice\s+period\s*[:\-–]?\s*immediate/i.test(text)) return "Immediate";
  const m = text.match(/notice\s+period\s*[:\-–]?\s*(\d+\s*(?:days?|months?|weeks?))/i) || text.match(/(\d+\s*(?:days?|months?))\s+notice/i);
  if (m) return clean(m[1]).replace(/^\w/, (c) => c.toUpperCase());
  if (/serving\s+notice/i.test(text)) return "Serving notice";
  return "";
}

function ctc(text: string, which: "current" | "expected") {
  const label = which === "current" ? "(?:current|present)\\s+(?:ctc|salary|package)|\\bcctc\\b" : "(?:expected)\\s+(?:ctc|salary|package)|\\bectc\\b";
  const m = text.match(new RegExp(`(?:${label})\\s*[:\\-–]?\\s*(?:inr|rs\\.?|₹)?\\s*(\\d+(?:\\.\\d+)?)\\s*(lpa|lakhs?|l\\b|lac|lacs|k|per annum)?`, "i"));
  if (!m) return "";
  const n = Number(m[1]);
  const unit = (m[2] || "").toLowerCase();
  if (/k/.test(unit)) return String(Math.round(((n * 1000 * 12) / 100000) * 10) / 10); // monthly thousands -> LPA
  if (!unit && n > 1000) return String(Math.round((n / 100000) * 10) / 10); // a rupee amount
  return String(n);
}

function workMode(text: string) {
  const m = text.match(/(?:work\s*mode|work\s+preference|preferred\s+work)\s*[:\-–]?\s*(remote|hybrid|on-?site|office|any)/i);
  return m ? m[1].replace(/^on-?site$/i, "Onsite").replace(/^\w/, (c) => c.toUpperCase()) : "";
}

// "AWS (EC2, CloudWatch), Docker" -> ["AWS (EC2, CloudWatch)", "Docker"]: separators inside brackets don't split.
function splitOutsideBrackets(s: string) {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(" || c === "[") depth++;
    if ((c === ")" || c === "]") && depth > 0) depth--;
    const sep = c === "," || c === "|" || c === "•" || c === ";" || (c === "/" && s[i - 1] === " " && s[i + 1] === " ");
    if (sep && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += c;
  }
  parts.push(cur);
  return parts;
}

// Skills section: "Category: a, b, c" lines (category dropped), or comma / pipe lists.
function skills(text: string) {
  const all = lines(text);
  const start = all.findIndex((l) => /^(technical skills|core (technical )?skills|key skills|skills( &| and)? tools|skills|core competencies|technical expertise)\b/i.test(l) && l.length < 45);
  if (start < 0) return [];
  // A skill that wraps onto the next line ("Reusable Test" / "Components") is joined back: a new entry starts at a
  // "Category:" line; other lines continue the previous one.
  const entries: string[] = [];
  for (const l of all.slice(start + 1, start + 25)) {
    if (HEADING.test(l) && l.length < 45) break;
    if (l.includes(":") || !entries.length) entries.push(l.includes(":") ? l.slice(l.indexOf(":") + 1) : l);
    else entries[entries.length - 1] += (/[,|•;]\s*$/.test(entries[entries.length - 1]) ? " " : " ") + l;
  }
  const out: string[] = [];
  for (const body of entries) {
    for (const raw of splitOutsideBrackets(body)) {
      const s = clean(raw.replace(/\([^)]*\)/g, (p) => (p.length <= 40 ? p : ""))).replace(/^[-–•]\s*/, "");
      if (s.length >= 2 && s.length <= 60 && !/^(and|etc\.?)$/i.test(s)) out.push(s);
    }
  }
  const seen = new Set<string>();
  return out.filter((s) => {
    const k = s.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 40);
}

export function readCvFacts(text: string, fileName = ""): CvFacts {
  return {
    jobTitle: jobTitle(text, fileName),
    experienceYears: experience(text),
    city: city(text),
    noticePeriod: notice(text),
    currentCtc: ctc(text, "current"),
    expectedCtc: ctc(text, "expected"),
    workMode: workMode(text),
    skills: skills(text),
  };
}
