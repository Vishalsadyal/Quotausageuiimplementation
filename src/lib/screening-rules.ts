// Answers screening questions from the user's own profile, by question group (src/lib/screening-groups.ts),
// before any AI call. LinkedIn, Naukri and Indeed all ask /api/ai/answer when a question has no saved answer,
// so this is the one place that makes them answer the same way:
//   "How many years of Kafka?"           -> the main experience (total years), for any skill
//   "Do you have 3+ years in Java?"       -> Yes only with Java on the resume and 3+ years
//   "Current CTC in Lacs?"                -> the saved current CTC in that unit (0 for a fresher)
//   "Comfortable with night shifts?"      -> No when "night shift" is in the user's exclude keywords
// Returns null when no rule fits or a needed fact is missing: the AI answers then.

import { screeningGroupFor, screeningRuleKey } from "src/lib/screening-groups";
import { askedCurrency, convertMoney, currencyInText, currencyOfPlace, payInCurrency, yearlyForeignMoney } from "src/lib/salary-money";

export type ScreeningFacts = {
  totalYears: number | null;
  currentCtc: number | null; // per year, in the user's currency (rupees for India)
  expectedCtc: number | null;
  noticeDays: number | null;
  city: string;
  state: string;
  country: string;
  locations: string[];
  willingToRelocate: boolean | null;
  requireVisa: boolean | null;
  usAuthorized: boolean | null;
  workModes: string[];
  badWords: string[];
  educationLevel: string;
  englishProficiency: string;
  confidence: number | null;
  currentTitle: string;
  currentCompany: string;
  employed: boolean | null;
  skillText: string; // skills + keywords + resume, lowercased, spaced words
};

// jobOnly: right for this job only (its country's currency, its pay range), so it must not be saved for others.
export type RuleAnswer = { answer: string; group: string; jobOnly?: boolean };

// ── small parsers ──────────────────────────────────────────────────────────────────────────────

const words = (text: string) => ` ${String(text || "").toLowerCase().replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[^a-z0-9+#]+/g, " ").trim()} `;

export function parseYesNo(value: unknown): boolean | null {
  const v = String(value ?? "").trim().toLowerCase();
  if (/^(yes|y|true|1|open|willing|authori[sz]ed|i am|i can|i will)\b/.test(v)) return true;
  if (/^(no|n|false|0|not|never|i am not|i don.?t|i can.?t)\b/.test(v)) return false;
  return null;
}

export function parseNumber(value: unknown): number | null {
  const m = String(value ?? "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  const n = m ? Number.parseFloat(m[0]) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Days from "Immediate", "30", "1 month", "2 months", "Immediate Joiner – No Notice Period". */
export function parseNoticeDays(value: unknown): number | null {
  const v = String(value ?? "").toLowerCase();
  if (!v.trim()) return null;
  if (/immediate|no notice|not serving|^0\b|already serving.*(over|complete)/.test(v)) return 0;
  const n = parseNumber(v);
  if (n === null) return null;
  if (/month/.test(v)) return Math.round(n * 30);
  if (/week/.test(v)) return Math.round(n * 7);
  return Math.round(n);
}

/** Yearly amount from "3 LPA", "300000", "15k-20k per month" (the highest number), "₹30,000–₹40,000 per month". */
export function parseYearlyMoney(text: unknown, { takeMax = false } = {}): number | null {
  const t = String(text ?? "").toLowerCase().replace(/,/g, "");
  const re = /(\d+(?:\.\d+)?)\s*(k|lpa|lakhs?|lacs?|l\b|cr|crores?)?/g;
  const amounts: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    let n = Number.parseFloat(m[1]);
    const unit = m[2] || "";
    if (unit === "k") n *= 1000;
    else if (/^(lpa|lakh|lakhs|lac|lacs|l)$/.test(unit)) n *= 100000;
    else if (/^(cr|crore|crores)$/.test(unit)) n *= 10000000;
    if (n >= 1000) amounts.push(n);
  }
  if (!amounts.length) return null;
  const n = takeMax ? Math.max(...amounts) : amounts[0];
  return /month|per_month|\bpm\b|monthly/.test(t) || n < 100000 ? n * 12 : n;
}

// ── option picking ─────────────────────────────────────────────────────────────────────────────

const YES_RE = /^(yes|y|true|i am|i do|i have|i can|i will|i agree|agree|sure|absolutely|definitely)\b/i;
const NO_RE = /^(no|n|false|i am not|i do not|i don.?t|i have not|i haven.?t|i can.?t|i cannot|not)\b/i;

function pickYesNo(options: string[], yes: boolean): string | null {
  const re = yes ? YES_RE : NO_RE;
  return options.find((o) => re.test(o.trim())) || null;
}

function yesNo(yes: boolean, options: string[]): string | null {
  if (options.length) return pickYesNo(options, yes);
  return yes ? "Yes" : "No";
}

/** "0-1 years", "1 to 3", "5+", "Less than 1 year", "More than 5 years" -> the option holding n. */
function pickNumberOption(options: string[], n: number): string | null {
  let best: { option: string; dist: number } | null = null;
  for (const option of options) {
    const o = option.toLowerCase().replace(/,/g, "");
    const nums = (o.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (!nums.length) {
      if (n === 0 && /fresher|none|no experience|^0/.test(o)) return option;
      continue;
    }
    let lo = nums[0];
    let hi = nums.length > 1 ? nums[1] : nums[0];
    if (/less than|under|below|upto|up to|<|^0/.test(o) && nums.length === 1) {
      lo = 0;
      hi = nums[0] - 0.001;
    }
    if (/\+|more than|above|over|or more|>|plus/.test(o) && nums.length === 1) hi = Infinity;
    if (n >= lo && n <= hi) return option;
    const dist = n < lo ? lo - n : n - hi;
    if (!best || dist < best.dist) best = { option, dist };
  }
  return best && best.dist <= 1 ? best.option : null;
}

function pickMatching(options: string[], re: RegExp): string | null {
  return options.find((o) => re.test(o)) || null;
}

// ── skill matching ─────────────────────────────────────────────────────────────────────────────

// Words that say nothing about which skill is asked ("Do you have hands-on experience with X?").
const GENERIC = new Set(
  (
    "a an the and or of in on at to for with from by as is are am be been being do does did you your yours have has had having " +
    "how many much what which who whom whose when where why will would can could should shall may might must " +
    "years year yrs yr months month experience experienced exp hands hand handson on practical relevant professional work working worked " +
    "strong good solid prior previous proven any some knowledge understanding exposure familiarity familiar proficient proficiency " +
    "expertise expert skilled skills skill level total overall least minimum min atleast plus more than over above around about " +
    "using use used build built building develop developed developing development developer developers design designed designing " +
    "implement implemented implementing manage managed managing management handle handled handling lead led leading create created " +
    "deliver delivered delivering independently personally directly deploy deployed integrate integrated integration integrations " +
    "please respond truthfully kindly mention specify select required mandatory yes no y n if only apply also both either etc " +
    "currently current role roles job jobs position company team teams environment environments project projects production " +
    "real world based related similar such like including include includes various different multiple other others new " +
    "software systems system application applications app apps solutions solution tools tool technologies technology tech stack " +
    "platform platforms framework frameworks services service field domain industry areas area concepts concept basic advanced " +
    "engineering engineer engineers programming coding code end full time part this that these those it its they them we our us " +
    "rate rating scale out yourself self comfortable comfort confident well versed hold holding certified certification ever " +
    "i me my mine he she his her ve d ll s t re m"
  ).split(" "),
);

/** The skill words a question asks about ("kafka", "spring boot"); empty when it names none. */
function askedSkillWords(question: string): string[] {
  return words(question)
    .trim()
    .split(" ")
    .filter((w) => w && !GENERIC.has(w) && !/^\d+$/.test(w) && w.length > 1);
}

/** true / false when the question names skills; null when it names none (a general question). */
export function hasAskedSkill(question: string, facts: ScreeningFacts): boolean | null {
  const asked = askedSkillWords(question);
  if (!asked.length) return null;
  const have = facts.skillText;
  const matched = asked.filter((w) => have.includes(` ${w} `));
  return matched.length > 0 && matched.length * 2 >= asked.length;
}

// ── helpers per group ──────────────────────────────────────────────────────────────────────────

/** The minimum years a yes / no question asks for ("3+ years", "at least 5 years", "2-4 years"). */
function askedMinYears(key: string): number | null {
  const m =
    key.match(/(\d+(?:_\d+)?)_?\+_?(years|yrs)?/) ||
    key.match(/(?:at_?least|minimum|min|atleast)_(?:of_)?(\d+)/) ||
    key.match(/(\d+)_(?:to_\d+_|\d+_)?(?:plus_)?(?:years|yrs)/) ||
    key.match(/(\d+)_(?:or_more|plus)/);
  if (!m) return null;
  const n = Number.parseFloat(m[1].replace("_", "."));
  return Number.isFinite(n) && n <= 40 ? n : null;
}

const isYesNoQuestion = (key: string, options: string[]) =>
  (options.length > 0 && options.some((o) => YES_RE.test(o.trim())) && options.some((o) => NO_RE.test(o.trim()))) ||
  (!options.length && /^(do|does|have|has|are|is|can|will|would|did|were|was|ar|are_u)_/.test(key));

/** A salary amount in the unit the question asks for. */
function formatSalary(yearly: number, question: string, type: string, facts: ScreeningFacts): string {
  const q = question.toLowerCase();
  const india = !facts.country || /india/i.test(facts.country);
  if (!india) return String(Math.round(yearly));
  if (/lpa|lakh|lac|\blacs?\b|in l\b/.test(q)) return String(Math.round((yearly / 100000) * 10) / 10);
  if (/month|in.hand|take.home|\bpm\b/.test(q)) return String(Math.round(yearly / 12));
  if (/inr|rupee|annum|per year|yearly|annual/.test(q) || type === "number" || type === "numeric") return String(Math.round(yearly));
  return yearly === 0 ? "0" : `${Math.round((yearly / 100000) * 10) / 10} LPA`;
}

const roundYears = (years: number) => (years > 0 && years < 1 ? 1 : Math.round(years));

function yearsAnswer(years: number, key: string, type: string, options: string[]): string | null {
  const value = /how_many_months|in_months/.test(key) ? Math.round(years * 12) : years;
  if (options.length) return pickNumberOption(options, value);
  return type === "text" || type === "textarea" ? String(roundYears(value)) : String(roundYears(value));
}

function mentionsPlace(key: string, place: string): boolean {
  const p = screeningRuleKey(place);
  return Boolean(p) && (key === p || key.includes(`_${p}`) || key.startsWith(`${p}_`) || key.includes(p));
}

const ASIA = /(^|_)(asia|apac|south_asia|asia_pacific)(_|$)/;

const homeCurrency = (facts: ScreeningFacts) => currencyOfPlace(facts.country) || "INR";

/** Salary questions in another currency than the user's own: converted, or an offer compared, in that currency. */
function foreignPayAnswer(question: string, type: string, options: string[], facts: ScreeningFacts, job: { location?: string; description?: string }): RuleAnswer | null {
  if (!isPayQuestion(question)) return null;
  const home = homeCurrency(facts);
  const { currency, named } = askedCurrency(question, job.location || "", home);
  if (currency === home) return null;
  const yn = isYesNoQuestion(screeningRuleKey(question), options);
  if (yn) {
    const offered = named ? yearlyForeignMoney(question) : null;
    if (offered === null || facts.expectedCtc === null) return null;
    const answer = yesNo(convertMoney(offered, currency, home) >= facts.expectedCtc * 0.9, options);
    return answer ? { answer, group: "Salary offer okay (yes / no)" } : null;
  }
  if (options.length) return null; // a list of ranges: the AI picks, with foreignPayFacts in its prompt
  const current = /\b(current|present|last|previous|existing|drawn)\b/i.test(question) && !/expect|desired|target/i.test(question);
  const yearly = current ? facts.currentCtc ?? (facts.totalYears !== null && facts.totalYears < 1 ? 0 : null) : facts.expectedCtc;
  if (yearly === null) return null;
  const pay = payInCurrency({ yearly, home, currency, named, question, type, expected: !current, jobText: job.description || "" });
  return { ...pay, group: current ? "Current salary / CTC" : "Expected salary / CTC" };
}

const isPayQuestion = (question: string) => /\b(salary|salaries|ctc|compensation|remuneration|stipend|wages?|(hourly|pay|monthly|daily) rate|rate per (hour|month)|(expected|desired|monthly|annual|base) pay|pay expectations?)\b/i.test(question);

/** The same figures as text, for the AI (choice questions with pay ranges). "" when the form uses the user's own currency. */
export function foreignPayFacts(question: string, facts: ScreeningFacts, jobLocation: string): string {
  const home = homeCurrency(facts);
  const { currency } = askedCurrency(question, jobLocation, home);
  if (currency === home || facts.expectedCtc === null || !isPayQuestion(question)) return "";
  const yearly = Math.round(convertMoney(facts.expectedCtc, home, currency));
  return `This question is in ${currency}. Expected minimum: about ${currency} ${yearly} per year (${Math.round(yearly / 12)} per month). Pick the range that holds it, or the lowest range above it.`;
}

/** A saved salary as a yearly amount in the user's own currency ("USD 4500" for a user in India -> rupees). */
function savedYearlyPay(text: string, country: string): number | null {
  const home = currencyOfPlace(country) || "INR";
  const currency = currencyInText(text);
  if (!currency || currency === home || currency === "INR") return parseYearlyMoney(text);
  const yearly = yearlyForeignMoney(text);
  return yearly === null ? null : convertMoney(yearly, currency, home);
}

// ── the resolver ───────────────────────────────────────────────────────────────────────────────

/**
 * A profile-based answer for this question, or null (let the AI answer).
 * `type` is the field type the extension saw (text, number, select, radio, checkbox, textarea, ...).
 */
export function ruleAnswer(question: string, typeRaw: string, optionsRaw: string[], facts: ScreeningFacts, job: { location?: string; description?: string } = {}): RuleAnswer | null {
  const key = screeningRuleKey(question);
  const group = screeningGroupFor(question);
  const type = String(typeRaw || "text").toLowerCase();
  const foreign = foreignPayAnswer(question, type, optionsRaw, facts, job);
  if (foreign) return foreign;
  if (!group) return null;
  // Some extensions pass the question itself as an option: never pick it.
  const options = optionsRaw.map((o) => String(o || "").trim()).filter((o) => o && screeningRuleKey(o) !== key && !/^select( an)? option$/i.test(o));
  const yn = isYesNoQuestion(key, options);
  const done = (answer: string | null | undefined): RuleAnswer | null => (answer ? { answer, group } : null);
  // An exclude keyword in the question ("night shifts" for "Night Shift", "sales profile" for "Sales") means No.
  const questionWords = words(question);
  const badWordHit = facts.badWords.find((w) => {
    const bad = words(w).trim();
    return bad.length > 2 && (questionWords.includes(` ${bad} `) || questionWords.includes(` ${bad}s `) || questionWords.includes(` ${bad}es `));
  });

  switch (group) {
    case "Salary offer okay (yes / no)": {
      if (badWordHit) return done(yesNo(false, options));
      const offered = parseYearlyMoney(question, { takeMax: true });
      if (offered !== null && facts.expectedCtc) return done(yesNo(offered >= facts.expectedCtc * 0.9, options));
      return done(yesNo(true, options));
    }
    case "Age 18+ / consent / declaration":
      return done(options.length ? pickYesNo(options, true) || pickMatching(options, /agree|accept|confirm|acknowledge|consent/i) : "Yes");
    case "Gender / diversity (EEO)":
      if (options.length) return done(pickMatching(options, /decline|prefer not|don.?t wish|not to (say|disclose|answer)|rather not|not specified/i));
      return /gender|race|ethnic|pronoun|orientation/.test(key) ? done("Prefer not to say") : done(yesNo(false, options));
    case "Criminal record / legal bar":
      return done(yesNo(false, options));
    case "Worked / applied here before":
      return done(yesNo(false, options));
    case "Currently employed / fresher": {
      const employed = facts.employed ?? (facts.currentCtc !== null ? facts.currentCtc > 0 : null);
      if (employed === null) return null;
      if (options.length && !yn) return done(employed ? pickMatching(options, /work|employ|experienc/i) : pickMatching(options, /fresher|not (currently )?(working|employed)|unemployed/i));
      if (/fresher/.test(key) && !/working|employed/.test(key)) return done(yesNo(!employed, options));
      return done(yesNo(employed, options));
    }
    case "Legally authorized to work": {
      if (/(^|_)(us|u_s|usa|united_states|america|american)(_|$)/.test(key)) {
        if (facts.usAuthorized === null) return null;
        return done(yesNo(facts.usAuthorized, options));
      }
      const country = screeningRuleKey(facts.country || "");
      if (country && (key.includes(country) || (country === "india" && /indian/.test(key)))) return done(yesNo(true, options));
      if (/cuba|syria|iran|north_korea|crimea|donetsk|luhansk|sanction/.test(key)) return done(yesNo(false, options));
      if (/citizen|permanent_resident/.test(key)) return null; // another country named: let the AI read it
      return done(yesNo(facts.requireVisa === true ? false : true, options));
    }
    case "Based / living in a place": {
      const places = [facts.city, facts.state, facts.country, ...facts.locations].map((p) => String(p || "").split(",")[0].trim()).filter(Boolean);
      const here = places.some((p) => mentionsPlace(key, p)) || (ASIA.test(key) && /india/i.test(facts.country || "india"));
      // "Are you based in Chennai or willing to relocate?": Yes when they are willing to relocate.
      if (!here && /relocat/.test(key) && yn) return facts.willingToRelocate === null ? null : done(yesNo(facts.willingToRelocate, options));
      if (!here && options.length && facts.willingToRelocate) {
        const relocate = pickMatching(options, /relocat/i);
        if (relocate) return done(relocate);
      }
      return done(yesNo(here, options));
    }
    case "Rate yourself (1-10)": {
      const outOf5 = /out_of_5|1_5(_|$)|1_to_5|scale_of_1_5|5_point/.test(key);
      const skill = hasAskedSkill(question, facts);
      const base = facts.confidence && facts.confidence >= 1 && facts.confidence <= 10 ? facts.confidence : 8;
      // A named skill not on the resume gets a low score; soft skills ("communication") aren't on resumes, so mid.
      const soft = /comm|communicat|english|team|leader|problem|analytic|interpersonal|presentation|confiden/.test(key);
      const score10 = skill === false ? Math.min(soft ? 7 : 4, base) : base;
      const score = outOf5 ? Math.max(1, Math.round(score10 / 2)) : score10;
      return done(options.length ? pickNumberOption(options, score) : String(score));
    }
    case "Language (English etc.)": {
      if (!/english/.test(key)) return null;
      if (options.length && !yn) {
        const level = facts.englishProficiency || "Professional";
        return done(pickMatching(options, new RegExp(level.split(/\s+/)[0], "i")) || pickMatching(options, /fluent|professional|advanced|proficient/i));
      }
      return done(yesNo(!/basic|none|elementary/i.test(facts.englishProficiency), options));
    }
    case "Last working day": {
      if (/serving_notice/.test(key) && yn) return done(yesNo(false, options));
      if (facts.noticeDays === 0 || facts.employed === false) return type === "date" ? null : done("Not applicable - immediate joiner");
      return null;
    }
    case "Notice period / joining time": {
      if (facts.noticeDays === null) return null;
      const days = facts.noticeDays;
      if (yn) {
        const within = parseNumber(key.match(/(\d+)_?(days?|weeks?|months?)/)?.[0] || "");
        const limit = within === null ? (/immediate/.test(key) ? 0 : 30) : /week/.test(key) ? within * 7 : /month/.test(key) ? within * 30 : within;
        return done(yesNo(days <= limit, options));
      }
      if (options.length) {
        return done(days === 0 ? pickMatching(options, /immediate|0 day|^0|serving|less than 15|15 days or less/i) || pickNumberOption(options, 0) : pickNumberOption(options, /month/i.test(options.join(" ")) ? days / 30 : days));
      }
      if (type === "number" || /in_days|days$|no_of_days|number_of_days/.test(key)) return done(String(days));
      if (/in_months|months$/.test(key)) return done(String(Math.round((days / 30) * 10) / 10));
      return done(days === 0 ? "Immediate" : `${days} days`);
    }
    case "Expected salary / CTC":
    case "Preferred salary range (min / max)": {
      if (yn || facts.expectedCtc === null) return null;
      return done(options.length ? null : formatSalary(facts.expectedCtc, question, type, facts));
    }
    case "Current salary / CTC": {
      if (yn) return null;
      const current = facts.currentCtc ?? (facts.totalYears !== null && facts.totalYears < 1 ? 0 : null);
      if (current === null) return null;
      return done(options.length ? null : formatSalary(current, question, type, facts));
    }
    case "Years of experience (overall)": {
      if (facts.totalYears === null) return null;
      if (yn) {
        const min = askedMinYears(key);
        return min === null ? done(yesNo(facts.totalYears > 0, options)) : done(yesNo(facts.totalYears >= min, options));
      }
      return done(yearsAnswer(facts.totalYears, key, type, options));
    }
    case "Years with a skill": {
      if (facts.totalYears === null) return null;
      const skill = hasAskedSkill(question, facts);
      if (yn) {
        const min = askedMinYears(key);
        return done(yesNo(skill !== false && (min === null ? facts.totalYears > 0 : facts.totalYears >= min), options));
      }
      // A number of years: always the main experience, even for a skill not on the resume (the user's rule,
      // 2026-12-18: a set 4 years must never come out as 0, 1 or 2).
      return done(yearsAnswer(facts.totalYears, key, type, options));
    }
    case "Experience with a skill (yes / no)": {
      if (/laptop|wifi|wi_fi|internet|broadband|two_wheeler|bike|vehicle|driving_licen[cs]e|passport|pan_card|aadhaa?r|smartphone|own_(system|device|pc)/.test(key)) return done(yesNo(true, options));
      if (/backlog|arrear|career_gap|gap_in|any_questions|relatives/.test(key)) return done(yesNo(false, options));
      if (!yn && options.length) return null;
      if (badWordHit) return done(yesNo(false, options));
      const skill = hasAskedSkill(question, facts);
      if (skill === null) return facts.totalYears === null ? null : done(yesNo(facts.totalYears > 0, options));
      const min = askedMinYears(key);
      return done(yesNo(skill && (min === null || (facts.totalYears ?? 0) >= min), options));
    }
    case "Willing / available (yes / no)": {
      if (!yn && options.length) return null;
      if (badWordHit) return done(yesNo(false, options));
      const remoteOnly = facts.workModes.length > 0 && facts.workModes.every((m) => /remote/i.test(m));
      if (remoteOnly && /office|onsite|on_site|wfo|in_person|hybrid|relocat|commut|travel_and_work|work_daily/.test(key)) return done(yesNo(false, options));
      return done(yesNo(true, options));
    }
    case "Visa sponsorship":
      return facts.requireVisa === null ? null : done(yesNo(facts.requireVisa, options));
    case "Willing to relocate":
      return facts.willingToRelocate === null ? null : done(yesNo(facts.willingToRelocate, options));
    case "Highest education / degree":
      if (/highest|education_level|educational_qualification/.test(key) && facts.educationLevel) {
        return done(options.length ? pickMatching(options, new RegExp(facts.educationLevel.split(/['’\s]/)[0], "i")) : facts.educationLevel);
      }
      if (/completed_(your|the|a)/.test(key) && yn) return done(yesNo(true, options));
      return null;
    case "Current job title / company": {
      if (facts.employed === false) return done(options.length ? null : /company|employer|organi/.test(key) ? "Not currently employed" : "Fresher");
      const value = /company|employer|organi/.test(key) ? facts.currentCompany : facts.currentTitle;
      return value && !options.length ? done(value) : null;
    }
    case "Current city / location":
      return facts.city && !options.length ? done(facts.city) : null;
    case "Preferred locations": {
      const places = facts.locations.length ? facts.locations : facts.city ? [facts.city] : [];
      if (!places.length) return null;
      if (options.length) return done(options.find((o) => places.some((p) => mentionsPlace(screeningRuleKey(o), p))) || null);
      return done(places.slice(0, 3).join(", "));
    }
    case "Level of experience with a skill": {
      // None / Beginner / Intermediate / Advanced / Expert style options.
      const skill = hasAskedSkill(question, facts);
      const years = facts.totalYears ?? 0;
      const want = skill === false ? "none" : years >= 5 ? "advanced" : years >= 2 ? "intermediate" : "basic";
      const ladder: Record<string, RegExp[]> = {
        none: [/\b(none|no experience|not familiar|never|0)\b/i, /beginner|basic|limited|learning|aware/i],
        basic: [/beginner|basic|limited|some|familiar|foundational|academic|1\s*-\s*2|less than/i, /intermediate|moderate/i],
        intermediate: [/intermediate|moderate|working|good|proficient|2\s*-\s*[45]/i, /advanced|strong/i],
        advanced: [/advanced|strong|expert|extensive|deep|5\+|senior/i, /intermediate|proficient/i],
      };
      if (options.length) {
        for (const re of ladder[want]) {
          const hit = options.find((o) => re.test(o));
          if (hit) return done(hit);
        }
        return null;
      }
      if (type === "number") return done(String(skill === false ? 0 : roundYears(years)));
      return done({ none: "No experience", basic: "Beginner", intermediate: "Intermediate", advanced: "Advanced" }[want]);
    }
    case "Pick your skill (which of these)": {
      if (!options.length) return null; // a written list: the AI writes it from the resume
      const have = options.filter((o) => hasAskedSkill(o, facts) === true);
      if (have.length) return done(have[0]);
      return done(pickMatching(options, /none|other|not applicable|n\/a/i));
    }
    case "Apply on an external form":
      // The extension can't fill another site's form: say so honestly.
      if (yn) return done(yesNo(false, options));
      return options.length ? null : done("Noted. I will fill in the form.");
    default:
      return null;
  }
}

// ── facts from saved answers + resume ──────────────────────────────────────────────────────────

type ParsedResume = {
  skills?: unknown;
  experience?: Array<{ title?: string; company?: string; endDate?: string }>;
  yearsOfExperience?: unknown;
  educationLevel?: string;
  education?: Array<{ degree?: string }>;
} | null;

const list = (value: unknown) => String(value ?? "").split(/[,\n;|]+/).map((v) => v.trim()).filter(Boolean);

export function buildScreeningFacts(
  answers: Record<string, string>,
  user: { currentCity?: string | null; resumeText?: string | null } | null,
  parsed: ParsedResume,
  resumeText: string,
): ScreeningFacts {
  const read = (...keys: string[]) => keys.map((k) => String(answers[k] ?? "").trim()).find(Boolean) || "";
  const totalYears = parseNumber(read("cp_pref_years_of_experience", "careerpilot_preference_years_of_experience")) ?? parseNumber(parsed?.yearsOfExperience) ?? parseNumber(read("years_of_experience"));
  // The usual keys first; else any saved answer about the same thing ("What Is Your Current Compensation":
  // 1300000), so a CTC saved under another question's wording is still used, never a guess.
  const fromGroup = (group: string) =>
    Object.entries(answers)
      .filter(([k, v]) => String(v ?? "").trim() && parseNumber(v) !== null && screeningGroupFor(k) === group)
      .sort(([a], [b]) => Number(/current|present|cctc/.test(b)) - Number(/current|present|cctc/.test(a)))
      .map(([, v]) => String(v).trim())[0] || "";
  const ctcText = read("current_ctc", "cp_pref_current_ctc", "current_salary") || fromGroup("Current salary / CTC");
  const currentCtc = ctcText ? (parseNumber(ctcText) === 0 ? 0 : savedYearlyPay(ctcText, read("country") || "India")) : null;
  const expText = read("expected_ctc", "cp_pref_expected_ctc", "cp_pref_salary_min", "salary_range_min", "desired_salary") || fromGroup("Expected salary / CTC");
  const expectedCtc = expText ? savedYearlyPay(expText, read("country") || "India") : null;
  // The onboarding answer, or the extension's catch-all key for any relocation question ("comfortable_relocation").
  const relocateKey = ["willing_to_relocate", "cp_pref_willing_to_relocate", "comfortable_relocation"].find((k) => String(answers[k] ?? "").trim()) ||
    Object.keys(answers).find((k) => /^(cp_pref_)?(are_you_)?willing_to_relocate_?$/.test(k));
  const experience = Array.isArray(parsed?.experience) ? parsed!.experience : [];
  const ongoing = experience.find((e) => !e?.endDate || /present|current|now|till/i.test(String(e.endDate)));
  const skillsFromResume = (() => {
    const s = parsed?.skills;
    if (Array.isArray(s)) return s.join(" ");
    if (s && typeof s === "object") return Object.values(s as Record<string, unknown>).flat().join(" ");
    return String(s ?? "");
  })();
  const skillText = words(
    [read("core_skills", "skills", "technical_skills_competencies"), read("one_word_keywords", "1_word_keywords_acronyms"), read("two_words_keywords"), read("cp_pref_search_terms", "preferred_job_titles"), skillsFromResume, resumeText.slice(0, 20000)].join(" "),
  );
  return {
    totalYears,
    currentCtc,
    expectedCtc,
    noticeDays: parseNoticeDays(read("notice_period_days", "cp_pref_notice_period", "notice_period")),
    city: read("current_city") || String(user?.currentCity || ""),
    state: read("state_region"),
    country: read("country") || "India",
    locations: list(read("cp_pref_search_locations", "preferred_locations", "cp_pref_search_location")),
    willingToRelocate: relocateKey ? parseYesNo(answers[relocateKey]) : null,
    requireVisa: parseYesNo(read("cp_pref_require_visa", "visa_sponsorship_required")),
    usAuthorized: (() => {
      const v = read("cp_pref_us_citizenship", "work_authorization_us");
      if (!v) return null;
      return /not|no\b/i.test(v) ? false : true;
    })(),
    workModes: list(read("cp_pref_work_mode", "remote_onsite_hybrid", "work_mode_preference")),
    badWords: list(read("bad_words", "exclude_keywords", "cp_pref_excluded_keywords")),
    educationLevel: read("education_level") || String(parsed?.educationLevel || parsed?.education?.[0]?.degree || ""),
    englishProficiency: read("english_proficiency"),
    confidence: parseNumber(read("cp_pref_confidence_level")),
    currentTitle: ongoing?.title ? String(ongoing.title) : read("current_job_title"),
    currentCompany: ongoing?.company ? String(ongoing.company) : read("current_company", "most_recent_employer"),
    employed: ongoing ? true : currentCtc !== null ? currentCtc > 0 : experience.length ? false : totalYears !== null && totalYears < 1 ? false : null,
    skillText,
  };
}
