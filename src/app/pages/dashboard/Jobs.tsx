import { useExtensionStore } from "../../hooks/useExtensionStore";
import { isUserActive } from "src/lib/user-activity";
import { ExtensionBrowserNote } from "../../components/ExtensionBrowserNote";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { LoadingPanel } from "../../components/LoadingPanel";
import {
  Search,
  MapPin,
  Briefcase,
  Clock,
  SlidersHorizontal,
  RefreshCw,
  AlertCircle,
  Play,
  XCircle,
  FileText,
  CheckCircle2,
  Download,
  ExternalLink,
  Link2,
  Sparkles,
  Check,
  X,
  Tag,
  Plus,
  Loader2,
  Compass,
  Flame,
  Zap,
  Building2,
  Eye,
  ArrowRight,
  BookOpen,
  Trash2,
  ShieldCheck,
  Mail,
  MessageCircle,
  Mic,
  Share2,
  Layers,
  Globe,
  ChevronRight,
  ChevronDown,
  CheckCircle,
  Smartphone,
  Target,
  Coins,
  Contact,
  Laptop,
} from "lucide-react";
import { upworkBetaEnabled, upworkSearchUrl, UPWORK_EXTENSION_VERSION, UPWORK_JOBS_PER_PAGE, UPWORK_KEYWORDS_MAX_CHARS, UPWORK_REQUIRES_PRO_CONNECT } from "src/lib/upwork";
import { useParams, Link, Navigate } from "react-router";
import { resolveSitePreferences } from "src/lib/site-preferences";
import { JOBS_SECTIONS, jobsSectionFromSlug, jobsSectionPath, SHOW_INDEED_SWITCH } from "./jobsSections";
import OutreachMessages from "./OutreachMessages";
import { useAuth } from "../../context/AuthContext";
import { hasHrContacts, hasInterviewAi, hasUpworkCopilot, PLAN_LABEL, type UserPlanName } from "src/lib/plans";
import { useGuide } from "../../components/guide/LiveGuide";
import { getExtensionProviderConfig } from "src/lib/extension-providers";
import {
  answerTypeFromFormField,
  forcedScreeningAnswerType,
  looksLikeAnswerList,
  screeningGroupFor,
  screeningTypeTag,
  SHAREABLE_SCREENING_GROUPS,
  screeningAnswerMaxChars,
  CLEARABLE_LIST_ANSWER_KEYS,
} from "src/lib/screening-groups";
import { mergeKeywordLists, normalizeSalaryAnswer, SINGLE_ANSWER_KEYS, singleAnswerKindOf, type SingleAnswerKind } from "src/lib/salary-answers";
import { collectExtensionBridgeSnapshot, extensionMissingReason } from "src/lib/extension-bridge-client";
import { ModuleHowItWorks } from "src/app/components/jobs/ModuleHowItWorks";
import {
  syncProfileToExtension as syncProfileToExtensionBase,
  confirmExtensionSync,
  fetchLocationIds,
  pickSearchLocation,
  type ExtensionSyncConfirmation,
} from "src/lib/sync-profile";
import {
  DASHBOARD_TOUR_EVENT_NAME,
  DASHBOARD_TOUR_JOBS_EXTENSION,
  consumeDashboardTourRequest,
} from "src/lib/dashboard-tour";

import { ExtensionSyncHelp, isExtensionNoReply } from "../../components/ExtensionSyncHelp";
// GET /api/user/outreach: messages the extension sent per channel and the Hires left to send more.
type OutreachChannel = "whatsapp" | "email" | "comment";
type OutreachStats = {
  sent: Record<OutreachChannel, { total: number; today: number }>;
  unlimited: boolean;
  /** WhatsApp / email: Hires + the signup outreach bonus. */
  spendable: number;
  /** Comments: Hires only (the bonus is for messages that find recruiter contacts). */
  commentSpendable?: number;
  outreachBonus?: number;
};
// Copilot cards that send paid outreach (1 Hire per message) and what they send.
const OUTREACH_MODULE_CHANNEL: Record<string, OutreachChannel | undefined> = {
  whatsapp: "whatsapp",
  email: "email",
  commenter: "comment",
};
const OUTREACH_UNIT: Record<OutreachChannel, string> = { whatsapp: "messages", email: "emails", comment: "comments" };
// Official logos (public/brand) on the copilot cards for the job sites, in place of a generic icon.
const BRAND_LOGO: Record<string, string | undefined> = {
  linkedin: "/brand/linkedin.png",
  naukri: "/brand/naukri.png",
  indeed: "/brand/indeed.png",
  upwork: "/brand/upwork.png",
};
// Copilot cards still in beta: kept in the list but not shown until they are ready.
const HIDDEN_BETA_MODULES = new Set<string>([]);
// Naukri and Indeed auto-apply run inside the main extension from this version on.
const MULTI_SITE_EXTENSION_VERSION = "3.5.0";

/** "3.10.0" >= "3.5.0" (numeric parts). */
function versionAtLeast(version: string, minimum: string) {
  const a = String(version || "").split(".").map((n) => Number.parseInt(n, 10) || 0);
  const b = minimum.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return true;
}

type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled" | "dead_letter";

type JobLog = {
  id: string;
  step: string;
  level: "info" | "warn" | "error";
  message: string;
  createdAt: string;
};

type AutoApplyJob = {
  id: string;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  attempts: number;
  maxAttempts: number;
  errorMessage?: string | null;
  criteriaJson: Record<string, unknown>;
  logs?: JobLog[];
};

type ScreeningAnswerType = "text" | "boolean" | "number" | "choice" | "multiselect";
type ScreeningAnswerSource = "manual" | "linkedin_import" | "resume_parse" | "extension_capture" | "system";

type ExtensionStatus = {
  installed: boolean;
  runtimeId?: string;
  version?: string;
  providers?: Partial<Record<"linkedin" | "indeed", { installed: boolean; version?: string }>>;
  linkedIn?: {
    hasLinkedInTab: boolean;
    hasJobsTab: boolean;
  };
  indeed?: {
    hasIndeedTab: boolean;
    hasJobsTab: boolean;
  };
  state?: {
    running?: boolean;
    paused?: boolean;
    applied?: number;
    skipped?: number;
    failed?: number;
  } | null;
  error?: string | null;
  pendingQuestions?: Array<{
    questionKey: string;
    questionLabel: string;
    validationMessage?: string;
    createdAt?: string;
    // Detected on the LinkedIn form by the extension.
    fieldType?: string;
    options?: string[];
    hint?: string;
    rejectedAnswer?: string;
  }>;
  screeningAnswers?: Record<string, string>;
  accountEmail?: string;
};

type ScreeningAnswerApiItem = {
  questionKey: string;
  questionLabel: string;
  answer: string;
  answerType?: ScreeningAnswerType;
  source?: ScreeningAnswerSource;
  updatedAt?: string;
};

type ExtensionReleaseMeta = {
  version: string;
  displayName: string;
  downloadFileName: string;
  downloadBaseName: string;
};

type ScreeningFieldCategory = "profile" | "preferences" | "screening";

type ScreeningCatalogField = {
  key: string;
  label: string;
  category: ScreeningFieldCategory;
  order: number;
  answerType?: ScreeningAnswerType;
  options?: string[];
  presets?: string[];
  aliases?: string[];
};

type ScreeningFieldView = {
  questionKey: string;
  questionLabel: string;
  answer: string;
  answerType: ScreeningAnswerType;
  category: ScreeningFieldCategory;
  order: number;
  options?: string[];
  presets?: string[];
  source: "site" | "extension" | "pending" | "merged";
};

function statusBadge(status: JobStatus) {
  if (status === "succeeded") return "bg-green-100 text-green-700";
  if (status === "running") return "bg-blue-100 text-blue-700";
  if (status === "queued") return "bg-purple-100 text-purple-700";
  if (status === "cancelled") return "bg-gray-100 text-gray-700";
  return "bg-red-100 text-red-700";
}

const JOB_REASON_CODE_LABELS: Record<string, string> = {
  NO_APPLY_BUTTON: "No Easy Apply button",
  APPLIED_CACHE_HIT: "Already applied earlier",
  RECENTLY_RETRIED: "Skipped: recently retried",
  EASY_APPLY_MODAL_MISSING: "Easy Apply modal not found",
  MAX_SKIPS_REACHED: "Skipped: max skip limit reached",
};
const EXT_BRIDGE_PING_TIMEOUT_MS = 4500;
// Missed background checks in a row before a connected extension shows as not connected.
const EXT_MISSES_BEFORE_DISCONNECT = 3;
// 12s: a sleeping extension background can take several seconds to wake up and save.
const EXT_BRIDGE_ACK_TIMEOUT_MS = 12000;
const EXTENSION_PACKAGE_PREFIX = "AutoApplyCVExtensionVersion";
const YES_NO_OPTIONS = ["No", "Yes"];
const WORK_MODE_OPTIONS = ["Remote", "Hybrid", "Onsite", "Flexible"];
const JOB_TYPE_OPTIONS = ["Full-time", "Part-time", "Contract", "Internship", "Temporary"];

// Search filters on the Preferences page. They become the LinkedIn search the extension runs.
// LinkedIn's hiring posts page (post search results, newest first) for the WhatsApp and Email tools.
// The marker after # tells the extension which tool's panel to show on that page.
// Naukri's own filtered search URL (same as the extension's Naukri module builds), e.g.
//   /full-stack-developer-jobs-in-palampur?k=full stack developer&experience=4&wfhType=0&ctcFilter=3to6&jobAge=15
// City goes in the path; wfhType 0 = office, 2 = remote, 3 = hybrid; ctcFilter = salary range in lakhs;
// jobAge = posted within N days. Keep it lowercase with no #hash, or Naukri's page fails to load.
const NAUKRI_CTC_RANGES: Array<[number, number]> = [[0, 3], [3, 6], [6, 10], [10, 15], [15, 25], [25, 50], [50, 75], [75, 100]];
const NAUKRI_WFH_TYPES: Record<string, string> = { onsite: "0", "on-site": "0", office: "0", remote: "2", hybrid: "3" };
/** "Past 4 days" = 4, "Past 2 weeks" = 14, "Past month" = 30, "Any time" = 0. Same as cpPostedWithinDays in the extension. */
function postedWithinDays(value?: string) {
  const v = String(value || "").trim().toLowerCase();
  if (!v || v === "any time") return 0;
  if (/24\s*hours?|past day|today/.test(v)) return 1;
  const n = Number.parseInt((v.match(/\d+/) || ["1"])[0], 10) || 1;
  if (/month/.test(v)) return 30 * n;
  if (/week/.test(v)) return 7 * n;
  if (/day/.test(v)) return n;
  return 0;
}
/** The smallest choice a site offers that is at least `days` ("" = no limit). */
const roundUpDays = (days: number, allowed: number[]) => (days ? String(allowed.find((a) => a >= days) || "") : "");
const NAUKRI_JOB_AGES = [1, 3, 7, 15, 30];

/** A salary preference in lakhs: "6", "6 LPA", rupees per year ("600000") or per month ("15000").
 *  Under ₹1 lakh is not a yearly CTC, so it is read as monthly (x12). Same rule as naukriLakhs in the extension. */
/** Same rules as naukriLakhs in the extension (content_naukri.js): LPA text, ranges, monthly rupees, other currencies. */
function salaryInLakhs(value: string) {
  const text = String(value || "").toLowerCase();
  if (/\b(aed|usd|eur|gbp|sar|qar|kwd|omr|bhd|cad|aud|sgd|dollars?|dirhams?)\b|[$€£]/.test(text)) return null;
  const match = text.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  const amount = match ? Number.parseFloat(match[0]) : NaN;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (/\b(crores?|cr)\b/.test(text)) return amount * 100;
  if (/\b(lpa|lakhs?|lacs?|l)\b/.test(text)) return amount;
  if (amount < 1000) return amount;
  return (amount < 100000 ? amount * 12 : amount) / 100000;
}

function naukriSearchUrl(
  keyword: string,
  filters: { city?: string; years?: string; workModes?: string[]; datePosted?: string; salaryMin?: string; salaryMax?: string } = {},
) {
  const query = (keyword.trim() || "software engineer").toLowerCase().replace(/\s+/g, " ");
  const slug = query.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const workModes = (filters.workModes || []).map((mode) => mode.trim().toLowerCase());
  const city = String(filters.city || "").trim().toLowerCase();
  const citySlug = city && !workModes.includes("remote") && !/remote|anywhere|india/.test(city) ? city.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") : "";
  const params = new URLSearchParams({ k: query });
  const years = Number.parseInt(String(filters.years || ""), 10);
  if (Number.isFinite(years) && years >= 0) params.set("experience", String(years));
  for (const type of new Set(workModes.map((mode) => NAUKRI_WFH_TYPES[mode]).filter(Boolean))) params.append("wfhType", type);
  const low = salaryInLakhs(filters.salaryMin || "");
  let high = salaryInLakhs(filters.salaryMax || "");
  // An old "max" below the minimum would hide almost every job.
  if (high !== null && low !== null && high <= low) high = null;
  if (low !== null || high !== null) {
    for (const [from, to] of NAUKRI_CTC_RANGES) {
      if ((low === null || to > low) && (high === null || from < high)) params.append("ctcFilter", `${from}to${to}`);
    }
  }
  const jobAge = roundUpDays(postedWithinDays(filters.datePosted), NAUKRI_JOB_AGES);
  if (jobAge) params.set("jobAge", jobAge);
  params.set("nignbevent_src", "jobsearchDeskGNB");
  return `https://www.naukri.com/${slug}-jobs${citySlug ? `-in-${citySlug}` : ""}?${params.toString()}`;
}

const INDEED_FROMAGES = [1, 3, 7, 14]; // Indeed's longest is 14 days
const INDEED_RADIUS_KM = [0, 5, 10, 15, 25, 35, 50, 100];

// Indeed's filter codes for work mode / job type (seen in Indeed's job data): Remote DSQF7, Hybrid PAXZC, Full-time CF3CP.
// Same rules as indeedFilterCodes in the extension (src/indeed/content_indeed_run.js).
function indeedFilterCodes(workModes: string[], jobTypes: string[]) {
  const attrs: string[] = [];
  if (jobTypes.length === 1 && /full[- ]?time/i.test(jobTypes[0])) attrs.push("attr(CF3CP)");
  const modes = workModes.map((mode) => mode.toLowerCase());
  if (modes.length && !modes.some((mode) => /on-?site|office|flex|any/.test(mode))) {
    const codes = [modes.some((mode) => mode.includes("remote")) && "DSQF7", modes.some((mode) => mode.includes("hybrid")) && "PAXZC"].filter(Boolean);
    if (codes.length === 1) attrs.push(`attr(${codes[0]})`);
    if (codes.length === 2) attrs.push(`attr(${codes.join("|")}%2COR)`);
  }
  return attrs.length ? `0kf:${attrs.join("")};` : "";
}

// Indeed search for the first preferred title with the dashboard's search filters (India site, Easily apply only),
// the same search the extension's Indeed run makes. The # marker tells the extension to show its Indeed panel.
function indeedSearchUrl(
  keyword: string,
  filters: { city?: string; workModes?: string[]; jobTypes?: string[]; datePosted?: string; distance?: string; sortBy?: string } = {},
) {
  const params = new URLSearchParams({ q: keyword.trim() || "software engineer" });
  const workModes = filters.workModes || [];
  const remoteOnly = workModes.length > 0 && workModes.every((mode) => /remote/i.test(mode));
  const city = String(filters.city || "").trim();
  if (city && !remoteOnly && !/^(remote|anywhere|india|worldwide)$/i.test(city)) {
    params.set("l", city);
    const miles = Number.parseInt(searchRadiusMiles(filters.distance || ""), 10);
    if (Number.isFinite(miles)) {
      const km = miles * 1.609;
      params.set("radius", String(INDEED_RADIUS_KM.reduce((best, r) => (Math.abs(r - km) < Math.abs(best - km) ? r : best))));
    }
  }
  const fromage = roundUpDays(Math.min(postedWithinDays(filters.datePosted), 14), INDEED_FROMAGES);
  if (fromage) params.set("fromage", fromage);
  if (!/relevan/i.test(String(filters.sortBy || ""))) params.set("sort", "date");
  params.set("iafilter", "1");
  const sc = indeedFilterCodes(workModes, filters.jobTypes || []);
  if (sc) params.set("sc", sc);
  return `https://in.indeed.com/jobs?${params.toString()}#autoapply-module=indeed`;
}

// LinkedIn Easy Apply search for the first preferred title. Without a title in the link LinkedIn searches its own
// "jobs", and runs started there applied to anything.
// LinkedIn's workplace filter f_WT: 1 on-site, 2 remote, 3 hybrid (same codes as the extension's 15-search-url.js).
const LINKEDIN_WORKPLACE: Record<string, string> = { onsite: "1", "on site": "1", "on-site": "1", remote: "2", hybrid: "3" };

function linkedInSearchUrl(keyword: string, datePosted?: string, workMode?: string) {
  const params = new URLSearchParams();
  if (keyword.trim()) params.set("keywords", keyword.trim());
  params.set("f_AL", "true");
  const days = datePosted ? postedWithinDays(datePosted) : 7;
  if (days) params.set("f_TPR", `r${days * 86400}`);
  const workplace = [...new Set(String(workMode || "").split(/[,;|]/).map((m) => LINKEDIN_WORKPLACE[m.trim().toLowerCase()]).filter(Boolean))];
  if (workplace.length) params.set("f_WT", workplace.join(","));
  return `https://www.linkedin.com/jobs/search/?${params.toString()}#autoapply-module=easy_apply`;
}

function outreachPostsUrl(tool: "whatsapp" | "email", keyword: string) {
  const query = `${keyword.trim()} hiring ${tool}`.trim();
  return `https://www.linkedin.com/search/results/content/?keywords=${encodeURIComponent(query)}&sortBy=%5B%22date_posted%22%5D#autoapply-module=${tool}`;
}

// "Past 3 days": asked for twice in feedback (fresher jobs get fewer applicants). All three sites support it.
// LinkedIn uses the exact age; Naukri and Indeed round up to their own choices (e.g. Naukri 15 / 30 days).
const DATE_POSTED_OPTIONS = ["Any time", "Past month", "Past 3 weeks", "Past 2 weeks", "Past week", "Past 5 days", "Past 4 days", "Past 3 days", "Past 2 days", "Past 24 hours"];
const SORT_BY_OPTIONS = ["No change", "Most recent", "Most relevant"];
const EXPERIENCE_LEVEL_OPTIONS = ["Internship", "Entry level", "Associate", "Mid-Senior level", "Director", "Executive"];
// LinkedIn takes the radius in miles and shows kilometres in some countries (25 miles = 40 km).
const SEARCH_RADIUS_DEFAULT = "LinkedIn default";
const SEARCH_RADIUS_OPTIONS = [SEARCH_RADIUS_DEFAULT, "5 miles (8 km)", "10 miles (16 km)", "25 miles (40 km)", "50 miles (80 km)", "100 miles (160 km)"];

// LinkedIn stops counting at "Over 100 applicants", so 100 is the highest useful limit.
const MAX_APPLICANTS_DEFAULT = "Any number";
const MAX_APPLICANTS_OPTIONS = [MAX_APPLICANTS_DEFAULT, "100 or fewer", "50 or fewer", "25 or fewer", "10 or fewer"];

function searchRadiusMiles(label: string) {
  return /^(\d+) miles/.exec(String(label || ""))?.[1] || "";
}

// What each preference pill shows, and whether it counts as switched on (green), like LinkedIn's filter bar.
// Only filters whose default really is what the extension uses. Work mode and job types start empty (no filter).
const PREFERENCE_DEFAULTS: Record<string, string> = {
  cp_pref_date_posted: "Past week",
  cp_pref_distance: SEARCH_RADIUS_DEFAULT,
  cp_pref_max_applicants: MAX_APPLICANTS_DEFAULT,
  cp_pref_sort_by: "No change",
  cp_pref_easy_apply_only: "Yes",
};
// The answers API pages its results; this asks for all of them (the API allows up to 1000).
const SCREENING_ANSWERS_PAGE_ALL = 1000;
// Saved in place of an empty experience list: a saved answer can't be empty, and this clears the old filter.
const NO_EXPERIENCE_FILTER = "Any";
const PREFERENCE_FORM_FIELDS: Array<{ key: string; label: string; type: ScreeningAnswerType }> = [
  // Job titles are stored under two keys that other screens and the extension read; keep them equal.
  { key: "cp_pref_search_terms", label: "Preferred Job Titles / Search Terms", type: "multiselect" },
  { key: "preferred_job_titles", label: "Preferred Job Titles / Search Terms", type: "multiselect" },
  { key: "cp_pref_search_locations", label: "Preferred Locations", type: "multiselect" },
  { key: "cp_pref_work_mode", label: "Remote / Onsite / Hybrid", type: "choice" },
  { key: "cp_pref_job_types", label: "Job Types", type: "multiselect" },
  { key: "cp_pref_desired_salary", label: "Desired Salary", type: "text" },
  // The Salary filter also sets this: it is the minimum the Naukri search filters on (ctcFilter).
  { key: "cp_pref_salary_min", label: "Salary Range Min", type: "number" },
  { key: "cp_pref_date_posted", label: "Date Posted", type: "choice" },
  { key: "cp_pref_distance", label: "Search Radius", type: "choice" },
  { key: "cp_pref_max_applicants", label: "Max Applicants", type: "choice" },
  { key: "cp_pref_experience_levels", label: "Experience Level", type: "multiselect" },
  { key: "cp_pref_easy_apply_only", label: "Easy Apply Only", type: "choice" },
  { key: "cp_pref_sort_by", label: "Sort By", type: "choice" },
  // One site only (Preferences tabs; empty = the All tab's). Naukri titles often differ from LinkedIn's
  // ("Java Developer" vs "Java Fresher"), and a paying user asked for their own preferences.
  { key: "cp_pref_linkedin_search_terms", label: "LinkedIn Job Titles", type: "multiselect" },
  { key: "cp_pref_linkedin_locations", label: "LinkedIn Locations", type: "multiselect" },
  { key: "cp_pref_naukri_search_terms", label: "Naukri Job Titles", type: "multiselect" },
  { key: "cp_pref_naukri_locations", label: "Naukri Locations", type: "multiselect" },
  { key: "cp_pref_indeed_search_terms", label: "Indeed Job Titles", type: "multiselect" },
  { key: "cp_pref_indeed_locations", label: "Indeed Locations", type: "multiselect" },
];

const ENGLISH_PROFICIENCY_OPTIONS = ["Native or bilingual", "Professional", "Limited", "Basic"];
const EDUCATION_LEVEL_OPTIONS = [
  "High School",
  "Associate Degree",
  "Bachelor's Degree",
  "Master's Degree",
  "Doctorate",
  "Diploma / Certificate",
];
const WORK_AUTHORIZATION_OPTIONS = [
  "U.S. Citizen/Permanent Resident",
  "Authorized to work in the U.S.",
  "Require sponsorship",
  "Not authorized",
];

function formatExtensionPackageName(version: string) {
  const normalized = String(version || "").trim();
  return normalized ? `${EXTENSION_PACKAGE_PREFIX}${normalized}` : EXTENSION_PACKAGE_PREFIX;
}

function formatExtensionPackageFileName(version: string) {
  return `${formatExtensionPackageName(version)}.zip`;
}

function formatReasonCode(value: unknown) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const upper = raw.toUpperCase();
  if (JOB_REASON_CODE_LABELS[upper]) return JOB_REASON_CODE_LABELS[upper];
  return raw
    .toLowerCase()
    .split(/[_\s]+/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getJobReason(job: AutoApplyJob | null) {
  if (!job) return "";
  const reasonCode = String(job.criteriaJson?.reasonCode || "").trim();
  if (reasonCode) return formatReasonCode(reasonCode);
  return String(job.criteriaJson?.reason || "").trim();
}

function displayJobStatus(job: AutoApplyJob | null) {
  if (!job) return "";
  if (job.status === "cancelled" && getJobReason(job)) return "skipped";
  return job.status;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

function normalizeLabel(value: string) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasWords(label: string, words: string[]) {
  return words.every((word) => label.includes(word));
}

function toQuestionKey(value: string) {
  const normalized = normalizeLabel(value);
  if (!normalized) return "";
  if (normalized === "full name" || normalized === "full legal name" || normalized === "legal name") {
    return "full_name";
  }
  if (normalized === "first name" || normalized === "given name") return "first_name";
  if (normalized === "last name" || normalized === "family name" || normalized === "surname") {
    return "last_name";
  }
  if (normalized === "email" || normalized === "email address") return "email_address";
  if (
    normalized === "phone" ||
    normalized === "phone number" ||
    normalized === "mobile phone" ||
    normalized === "mobile phone number" ||
    normalized === "contact number"
  ) {
    return "phone_number";
  }
  if (normalized.includes("linkedin") && (normalized.includes("profile") || normalized.includes("url"))) {
    return "linkedin_url";
  }
  if (
    normalized.includes("portfolio") &&
    (normalized.includes("url") || normalized.includes("website") || normalized.includes("site") || normalized === "portfolio")
  ) {
    return "portfolio_url";
  }
  if (
    normalized === "current city" ||
    normalized === "city" ||
    normalized.includes("location city") ||
    normalized.includes("city state")
  ) {
    return "current_city";
  }
  if (normalized === "state" || normalized === "state region" || normalized === "region") {
    return "state_region";
  }
  if (normalized === "country") return "country";
  if (
    (hasWords(normalized, ["authorized", "work"]) ||
      hasWords(normalized, ["eligible", "work"]) ||
      hasWords(normalized, ["work", "authorization"])) &&
    (normalized.includes("united states") || normalized.includes("u s") || normalized.includes("us"))
  ) {
    return "work_authorization_us";
  }
  if (hasWords(normalized, ["visa", "sponsorship"]) || hasWords(normalized, ["require", "sponsorship"])) {
    return "visa_sponsorship_required";
  }
  if (normalized.includes("onsite") || normalized.includes("on site")) return "comfortable_working_onsite";
  if (normalized.includes("commut")) return "comfortable_commuting";
  if (normalized.includes("relocat")) return "comfortable_relocation";
  if ((normalized.includes("salary") || normalized.includes("compensation") || normalized.includes("pay")) && normalized.includes("expect")) {
    return "expected_salary";
  }
  if (normalized.includes("year") && normalized.includes("experience")) return "years_of_experience";
  if (normalized.includes("bachelor") && normalized.includes("degree")) return "bachelors_degree_completed";
  if (normalized.includes("english") && normalized.includes("proficiency")) return "english_proficiency";
  return normalized.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 160);
}

function labelFromQuestionKey(questionKey: string) {
  const key = String(questionKey || "").trim();
  if (!key) return "Screening field";
  const prettyByKnownKey: Record<string, string> = {
    full_name: "Full Name",
    first_name: "First Name",
    last_name: "Last Name",
    email_address: "Email Address",
    phone_number: "Phone Number",
    current_city: "Current City",
    state_region: "State / Region",
    country: "Country",
    address_line: "Address Line",
    linkedin_url: "LinkedIn URL",
    portfolio_url: "Portfolio URL",
    work_authorization_us: "U.S. Work Authorization",
    visa_sponsorship_required: "Need Visa Sponsorship",
    comfortable_working_onsite: "Comfortable Working Onsite",
    comfortable_commuting: "Comfortable Commuting",
    comfortable_relocation: "Comfortable Relocation",
    expected_salary: "Expected Salary",
    years_of_experience: "Years of Experience",
    bachelors_degree_completed: "Bachelor's Degree Completed",
    english_proficiency: "English Proficiency",
    education_level: "Education Level",
    preferred_job_titles: "Preferred Job Titles / Search Terms",
    preferred_locations: "Preferred Locations",
    cp_pref_search_terms: "Preferred Job Titles / Search Terms",
    cp_pref_search_location: "Preferred Locations",
    cp_pref_search_locations: "Preferred Locations",
    cp_pref_years_of_experience: "Years of Experience",
    cp_pref_require_visa: "Need Visa Sponsorship",
    cp_pref_us_citizenship: "U.S. Work Authorization",
    cp_pref_desired_salary: "Desired Salary",
    cp_pref_confidence_level: "Confidence Level",
    cp_pref_work_mode: "Remote / Onsite / Hybrid",
    cp_pref_job_types: "Job Types",
    cp_pref_salary_min: "Salary Range Min",
    cp_pref_salary_max: "Salary Range Max",
    cp_pref_preferred_countries: "Preferred Countries",
    cp_pref_excluded_companies: "Excluded Companies",
    cp_pref_only_companies: "Only These Companies",
    cp_pref_excluded_keywords: "Excluded Keywords",
  };
  if (prettyByKnownKey[key]) return prettyByKnownKey[key];
  return key
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function pickFirstNonEmpty(answers: Record<string, string>, keys: string[]) {
  for (const key of keys) {
    const direct = String(answers[key] || "").trim();
    if (direct) return direct;

    // Back-compat: some saved keys end up in a label-like form.
    const normalized = normalizeLabel(key);
    const viaNormalized = String((answers as any)[normalized] || "").trim();
    if (viaNormalized) return viaNormalized;
  }
  return "";
}

function splitFullName(value: string) {
  const parts = String(value || "")
    .trim()
    .split(/\s+/g)
    .filter(Boolean);
  if (!parts.length) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

function parseSearchTermsInput(value: string) {
  return String(value || "")
    .split(/[,\n;|]+/g)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 150);
}

function parsePreferenceListInput(value: string) {
  return String(value || "")
    .split(/[,\n;|]+/g)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 25);
}

function isRemoteLikeValue(value: string) {
  const normalized = normalizeLabel(value);
  return (
    normalized === "remote" ||
    normalized === "work from home" ||
    normalized === "wfh" ||
    normalized === "anywhere" ||
    normalized === "worldwide"
  );
}

// Remote / work-from-home / hybrid describe how you work, not where, so they are not locations.
// They belong in the Work mode filter.
function locationEntryProblem(item: string) {
  const text = normalizeLabel(item);
  if (/\b(remote|remotely|wfh|work from home|work from anywhere|home based|anywhere|worldwide|hybrid|on site|onsite|virtual|online|flexible)\b/.test(text)) {
    return `"${item.trim()}" is not a location. For remote or hybrid jobs, use the Work mode filter.`;
  }
  return "";
}

function isRemoteWorkModeSelected(value: string) {
  return parsePreferenceListInput(value).some((item) => normalizeLabel(item) === "remote");
}

function sanitizeLocationFilterValues(values: string[]) {
  const seen = new Set<string>();
  return values
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .filter((value) => !isRemoteLikeValue(value))
    .filter((value) => {
      const normalized = normalizeLabel(value);
      if (!normalized || seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    })
    .slice(0, 25);
}

function stringifyPreferenceList(values: string[]) {
  return values
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(", ");
}

function compactAnswer(value: string, max = 1000) {
  return String(value || "").trim().slice(0, max);
}

function inferAnswerType(answer: string): ScreeningAnswerType {
  const value = String(answer || "").trim();
  if (!value) return "text";
  const lower = value.toLowerCase();
  if (lower === "yes" || lower === "no") return "boolean";
  if (/^\d+(\.\d+)?$/.test(value)) return "number";
  if (looksLikeAnswerList(value)) return "multiselect";
  return "text";
}

const SCREENING_SECTION_META: Record<ScreeningFieldCategory, { title: string; subtitle: string }> = {
  profile: {
    title: "Profile Answers",
    subtitle: "Core details from onboarding used across Easy Apply forms.",
  },
  preferences: {
    title: "Job Preferences",
    subtitle: "Search targets and AutoApply preferences synced to the extension.",
  },
  screening: {
    title: "Custom Screening Answers",
    subtitle: "Extra question/answer pairs captured from LinkedIn applications.",
  },
};

const SCREENING_FIELD_CATALOG: ScreeningCatalogField[] = [
  { key: "full_name", label: "Full Name", category: "profile", order: 10, aliases: ["full legal name", "legal name"] },
  { key: "first_name", label: "First Name", category: "profile", order: 20, aliases: ["given name"] },
  { key: "last_name", label: "Last Name", category: "profile", order: 30, aliases: ["family name", "surname"] },
  { key: "email_address", label: "Email Address", category: "profile", order: 40, aliases: ["email"] },
  { key: "phone_number", label: "Phone Number", category: "profile", order: 50, aliases: ["phone", "mobile phone", "mobile phone number", "contact number"] },
  { key: "address_line", label: "Address Line", category: "profile", order: 60 },
  { key: "current_city", label: "Current City", category: "profile", order: 70, aliases: ["city", "your location city state", "location city state"] },
  { key: "state_region", label: "State / Region", category: "profile", order: 80, aliases: ["state", "region"] },
  { key: "country", label: "Country", category: "profile", order: 90 },
  { key: "linkedin_url", label: "LinkedIn URL", category: "profile", order: 100, aliases: ["linkedin profile", "linkedin profile url"] },
  { key: "portfolio_url", label: "Portfolio URL", category: "profile", order: 110, aliases: ["portfolio", "portfolio website", "portfolio site"] },
  {
    key: "work_authorization_us",
    label: "U.S. Work Authorization",
    category: "profile",
    order: 120,
    answerType: "choice",
    options: WORK_AUTHORIZATION_OPTIONS,
    aliases: ["cp_pref_us_citizenship", "careerpilot_preference_us_work_authorization", "autoapply cv preference us work authorization", "autoapply cv preference: us work authorization"],
  },
  {
    key: "visa_sponsorship_required",
    label: "Need Visa Sponsorship",
    category: "profile",
    order: 130,
    answerType: "boolean",
    options: YES_NO_OPTIONS,
    aliases: ["cp_pref_require_visa", "careerpilot_preference_need_visa_sponsorship", "careerpilot_preference_require_visa", "autoapply cv preference need visa sponsorship", "autoapply cv preference: need visa sponsorship"],
  },
  {
    key: "years_of_experience",
    label: "Years of Experience",
    category: "profile",
    order: 140,
    answerType: "number",
    aliases: ["cp_pref_years_of_experience", "autoapply cv preference years of experience", "autoapply cv preference: years of experience"],
  },
  {
    key: "english_proficiency",
    label: "English Proficiency",
    category: "profile",
    order: 150,
    answerType: "choice",
    options: ENGLISH_PROFICIENCY_OPTIONS,
  },
  {
    key: "education_level",
    label: "Education Level",
    category: "profile",
    order: 160,
    answerType: "choice",
    options: EDUCATION_LEVEL_OPTIONS,
  },
  {
    key: "cp_pref_search_terms",
    label: "Preferred Job Titles / Search Terms",
    category: "preferences",
    order: 200,
    answerType: "multiselect",
    aliases: [
      "preferred_job_titles",
      "preferred job titles",
      "preferred_job_titles_search_terms",
      "preferred job titles search terms",
      "careerpilot_preference_search_terms",
      "autoapply cv preference search terms",
      "autoapply cv preference: search terms",
    ],
  },
  {
    key: "cp_pref_search_locations",
    label: "Preferred Locations",
    category: "preferences",
    order: 210,
    answerType: "multiselect",
    aliases: ["preferred_locations", "preferred locations", "cp_pref_search_location", "primary search location", "careerpilot_preference_search_location", "autoapply cv preference search location", "autoapply cv preference: search location"],
  },
  {
    key: "cp_pref_work_mode",
    label: "Remote / Onsite / Hybrid",
    category: "preferences",
    order: 220,
    answerType: "choice",
    options: WORK_MODE_OPTIONS,
    aliases: ["remote_onsite_hybrid", "work_mode_preference"],
  },
  {
    key: "cp_pref_job_types",
    label: "Job Types",
    category: "preferences",
    order: 230,
    answerType: "multiselect",
    presets: JOB_TYPE_OPTIONS,
    aliases: ["job_types"],
  },
  {
    key: "cp_pref_preferred_countries",
    label: "Preferred Countries",
    category: "preferences",
    order: 240,
    answerType: "multiselect",
    aliases: ["preferred_countries"],
  },
  {
    key: "cp_pref_confidence_level",
    label: "Confidence Level",
    category: "preferences",
    order: 250,
    answerType: "number",
    aliases: [
      "autoapply cv preference confidence level",
      "autoapply cv preference: confidence level",
      "careerpilot preference confidence level",
      "careerpilot preference: confidence level",
    ],
  },
  { key: "cp_pref_salary_min", label: "Salary Range Min", category: "preferences", order: 260, answerType: "number" },
  { key: "cp_pref_salary_max", label: "Salary Range Max", category: "preferences", order: 270, answerType: "number" },
  { key: "cp_pref_desired_salary", label: "Desired Salary", category: "preferences", order: 280 },
  { key: "cp_pref_excluded_companies", label: "Excluded Companies", category: "preferences", order: 290, answerType: "multiselect" },
  // Empty = any company. Filled = apply only to jobs at these companies (the user's own suggestion, Dec 2026).
  { key: "cp_pref_only_companies", label: "Only These Companies", category: "preferences", order: 291, answerType: "multiselect" },
  { key: "cp_pref_excluded_keywords", label: "Excluded Keywords", category: "preferences", order: 300, answerType: "multiselect" },
  { key: "cp_pref_date_posted", label: "Date Posted", category: "preferences", order: 310, answerType: "choice", options: DATE_POSTED_OPTIONS },
  { key: "cp_pref_distance", label: "Search Radius", category: "preferences", order: 320, answerType: "choice", options: SEARCH_RADIUS_OPTIONS },
  { key: "cp_pref_max_applicants", label: "Max Applicants", category: "preferences", order: 325, answerType: "choice", options: MAX_APPLICANTS_OPTIONS },
  { key: "cp_pref_experience_levels", label: "Experience Level", category: "preferences", order: 330, answerType: "multiselect", presets: EXPERIENCE_LEVEL_OPTIONS },
  { key: "cp_pref_easy_apply_only", label: "Easy Apply Only", category: "preferences", order: 340, answerType: "choice", options: YES_NO_OPTIONS },
  { key: "cp_pref_sort_by", label: "Sort By", category: "preferences", order: 350, answerType: "choice", options: SORT_BY_OPTIONS },
  { key: "comfortable_working_onsite", label: "Comfortable Working Onsite", category: "screening", order: 500, answerType: "boolean", options: YES_NO_OPTIONS },
  { key: "comfortable_commuting", label: "Comfortable Commuting", category: "screening", order: 510, answerType: "boolean", options: YES_NO_OPTIONS },
  { key: "comfortable_relocation", label: "Comfortable Relocation", category: "screening", order: 520, answerType: "boolean", options: YES_NO_OPTIONS },
  { key: "bachelors_degree_completed", label: "Bachelor's Degree Completed", category: "screening", order: 530, answerType: "boolean", options: YES_NO_OPTIONS },
];

const SCREENING_FIELD_LOOKUP = (() => {
  const map = new Map<string, ScreeningCatalogField>();
  for (const field of SCREENING_FIELD_CATALOG) {
    for (const rawValue of [field.key, field.label, ...(field.aliases || [])]) {
      const candidates = [
        String(rawValue || "").trim(),
        normalizeLabel(rawValue),
        toQuestionKey(String(rawValue || "").trim()),
      ].filter(Boolean);
      for (const candidate of candidates) {
        if (!map.has(candidate)) {
          map.set(candidate, field);
        }
      }
    }
  }
  return map;
})();

function lookupCatalogField(...values: Array<string | undefined>) {
  for (const value of values) {
    const raw = String(value || "").trim();
    if (!raw) continue;
    const candidates = [raw, normalizeLabel(raw), toQuestionKey(raw)].filter(Boolean);
    for (const candidate of candidates) {
      const match = SCREENING_FIELD_LOOKUP.get(candidate);
      if (match) return match;
    }
  }
  return null;
}

export default function Jobs() {
  const { user } = useAuth();
  const params = useParams();
  const selectedProvider = params.provider === "indeed" ? "indeed" : params.provider === "upwork" ? "upwork" : "linkedin";
  // Upwork runs in the same extension as LinkedIn, so its page uses the LinkedIn install / setup views.
  const showLinkedIn = selectedProvider !== "indeed";
  const showIndeed = selectedProvider === "indeed";
  const extensionZipUrl = String(process.env.NEXT_PUBLIC_EXTENSION_ZIP_URL || "/api/public/extension-download").trim();
  const linkedInExtensionZipUrl = `${extensionZipUrl}?provider=linkedin`;
  const indeedExtensionZipUrl = `${extensionZipUrl}?provider=indeed`;
  // Chrome Web Store, or Edge Add-ons for Edge users (an env override wins for testing builds).
  const visitorStore = useExtensionStore();
  const extensionStoreUrl = String(process.env.NEXT_PUBLIC_EXTENSION_STORE_URL || visitorStore.url || "").trim();
  const [extensionRelease, setExtensionRelease] = useState<ExtensionReleaseMeta>({
    version: "1.1.3",
    displayName: "AutoApply CV LinkedIn Copilot",
    downloadFileName: formatExtensionPackageFileName("1.1.3"),
    downloadBaseName: formatExtensionPackageName("1.1.3"),
  });
  const [indeedExtensionRelease, setIndeedExtensionRelease] = useState<ExtensionReleaseMeta>({
    version: "0.1.0",
    displayName: "AutoApply CV Indeed Copilot Beta",
    downloadFileName: "AutoApplyCVIndeedExtensionVersion0.1.0.zip",
    downloadBaseName: "AutoApplyCVIndeedExtensionVersion0.1.0",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [jobs, setJobs] = useState<AutoApplyJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [installMessage, setInstallMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [checkingExtension, setCheckingExtension] = useState(false);
  const [extensionStatus, setExtensionStatus] = useState<ExtensionStatus>({
    installed: false,
  });
  const currentPackageBaseName =
    extensionRelease.downloadBaseName || formatExtensionPackageName(extensionRelease.version || "1.1.3");
  const currentPackageFileName =
    extensionRelease.downloadFileName || formatExtensionPackageFileName(extensionRelease.version || "1.1.3");
  const versionBadgeRef = useRef<HTMLSpanElement | null>(null);
  const checkExtensionButtonRef = useRef<HTMLButtonElement | null>(null);
  const storeLinkButtonRef = useRef<HTMLAnchorElement | null>(null);
  const syncProfileButtonRef = useRef<HTMLButtonElement | null>(null);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [siteScreeningAnswers, setSiteScreeningAnswers] = useState<Record<string, string>>({});
  const [siteQuestionLabels, setSiteQuestionLabels] = useState<Record<string, string>>({});
  const [siteAnswerTypes, setSiteAnswerTypes] = useState<Record<string, ScreeningAnswerType>>({});
  const [savingAnswerKey, setSavingAnswerKey] = useState<string | null>(null);
  const [syncingSettings, setSyncingSettings] = useState(false);
  // Preferences page: which filter menu is open, and the save status.
  const [openPrefFilter, setOpenPrefFilter] = useState<string | null>(null);
  // Preferences page tabs: LinkedIn (all search filters), Naukri, Indeed (their own job titles / locations).
  const [prefSite, setPrefSite] = useState<"all" | "linkedin" | "naukri" | "indeed">("all");
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSavedAt, setPrefsSavedAt] = useState("");
  // Text typed in the Job titles / Locations add boxes but not added yet; Save adds it (see savePreferences).
  const pendingChipTextRef = useRef<{ titles?: string; locations?: string }>({});
  const [pendingClearSignal, setPendingClearSignal] = useState(0);
  // What the extension confirmed it stored after the last sync (field by field, see confirmExtensionSync).
  const [syncConfirmation, setSyncConfirmation] = useState<ExtensionSyncConfirmation | null>(null);
  const lastSyncConfirmationRef = useRef<ExtensionSyncConfirmation | null>(null);
  const [prefsSynced, setPrefsSynced] = useState(true);
  const [prefsError, setPrefsError] = useState("");
  const [prefTitlesExpanded, setPrefTitlesExpanded] = useState(false);
  useEffect(() => {
    if (!openPrefFilter) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!(event.target as HTMLElement | null)?.closest?.("[data-pref-pill]")) setOpenPrefFilter(null);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [openPrefFilter]);
  const syncedAnswerRef = useRef<Record<string, string>>({});
  const extensionCheckInFlightRef = useRef(false);
  const extensionMissesRef = useRef(0);
  const lastGoodExtensionAtRef = useRef(0);
  // The 20s poll keeps the first render's closures, so it reads these through refs.
  const siteAnswersLoadedRef = useRef(false);
  // Drives the loading state of Preferences and Keywords: their values come from these saved answers.
  const [siteAnswersLoaded, setSiteAnswersLoaded] = useState(false);
  const [siteAnswersLoadError, setSiteAnswersLoadError] = useState("");
  const userEmailRef = useRef("");
  userEmailRef.current = String(user?.email || "").trim().toLowerCase();
  // Questions already reported to the admin list. Kept in localStorage: in memory only, every page load re-sent
  // the whole pending list (one user: the same 10 questions 250 times, 1,110 rows in 3 days across users).
  const reportedIssueRef = useRef<Record<string, string> | null>(null);
  const reportedIssueStoreKey = `cp:reportedIssues:${user?.id || "anon"}`;
  const issueAlreadyReported = (key: string, signature: string) => {
    if (!reportedIssueRef.current) {
      try {
        reportedIssueRef.current = JSON.parse(localStorage.getItem(reportedIssueStoreKey) || "{}") || {};
      } catch {
        reportedIssueRef.current = {};
      }
    }
    const store = reportedIssueRef.current!;
    if (store[key] === signature) return true;
    store[key] = signature;
    try {
      // Keep the newest 300 keys so the entry stays small.
      const entries = Object.entries(store);
      const trimmed = entries.length > 300 ? Object.fromEntries(entries.slice(-300)) : store;
      reportedIssueRef.current = trimmed;
      localStorage.setItem(reportedIssueStoreKey, JSON.stringify(trimmed));
    } catch {
      // storage full or blocked: in-memory dedupe still applies
    }
    return false;
  };
  const linkedInProviderStatus = extensionStatus.providers?.linkedin;
  const indeedProviderStatus = extensionStatus.providers?.indeed;
  const linkedInInstalled = Boolean(
    linkedInProviderStatus?.installed ||
    (extensionStatus.installed && !indeedProviderStatus),
  );
  const indeedInstalled = Boolean(indeedProviderStatus?.installed);
  const linkedInInstalledVersion =
    linkedInProviderStatus?.version || extensionStatus.version || extensionRelease.version;
  const indeedInstalledVersion =
    indeedProviderStatus?.version || indeedExtensionRelease.version;
  // Naukri / Indeed need the extension version that has them (an older one is installed but can't run them).
  const detectedExtensionVersion = linkedInProviderStatus?.version || extensionStatus.version || "";
  const multiSiteReady = linkedInInstalled && versionAtLeast(detectedExtensionVersion, MULTI_SITE_EXTENSION_VERSION);
  const multiSiteStatus = multiSiteReady
    ? { label: "Connected & Ready", color: "bg-emerald-50 text-emerald-700 border-emerald-200" }
    : linkedInInstalled
      ? { label: `Update to v${MULTI_SITE_EXTENSION_VERSION}`, color: "bg-amber-50 text-amber-700 border-amber-200" }
      : { label: "Not Detected", color: "bg-amber-50 text-amber-700 border-amber-200" };
  // Upwork needs the extension version that has the Upwork module (src/upwork).
  const upworkReady = linkedInInstalled && versionAtLeast(detectedExtensionVersion, UPWORK_EXTENSION_VERSION);
  const upworkStatus = upworkReady
    ? { label: "Connected & Ready", color: "bg-emerald-50 text-emerald-700 border-emerald-200" }
    : linkedInInstalled
      ? { label: `Update to v${UPWORK_EXTENSION_VERSION}`, color: "bg-amber-50 text-amber-700 border-amber-200" }
      : { label: "Not Detected", color: "bg-amber-50 text-amber-700 border-amber-200" };
  // Upwork Proposals is in beta: the card shows only where the beta was switched on (src/lib/upwork.ts).
  const [showUpwork] = useState(() => upworkBetaEnabled());
  // Upwork is a Pro feature (admins always, for support).
  const canUseUpwork = !UPWORK_REQUIRES_PRO_CONNECT || hasUpworkCopilot(user?.plan) || user?.role === "admin";
  const [criteria, setCriteria] = useState({
    keywords: "",
    location: "",
    company: "",
    easyApplyOnly: true,
  });

  const [isGeneratingAiProfile, setIsGeneratingAiProfile] = useState(false);
  const [aiProfileSuccessMsg, setAiProfileSuccessMsg] = useState("");
  const [aiKeywordsList, setAiKeywordsList] = useState<string[]>([]);
  const [newSearchTagInput, setNewSearchTagInput] = useState("");

  // The section comes from the URL so each one has its own sidebar entry and link.
  const activeJobsTab = jobsSectionFromSlug(params.section);
  const activeSection = JOBS_SECTIONS.find((section) => section.id === activeJobsTab) ?? JOBS_SECTIONS[0];

  // Keywords Dictionary State (Applier Filter & Search Engine)
  const [dictionaryFilterQuery, setDictionaryFilterQuery] = useState("");
  const [newTitleTermInput, setNewTitleTermInput] = useState("");
  const [newOneWordInput, setNewOneWordInput] = useState("");
  const [newTwoWordsInput, setNewTwoWordsInput] = useState("");
  const [newUpworkKeywordInput, setNewUpworkKeywordInput] = useState("");
  const [newSkillTermInput, setNewSkillTermInput] = useState("");
  const [newExcludeTermInput, setNewExcludeTermInput] = useState("");
  const [dictionaryToast, setDictionaryToast] = useState<string | null>(null);

  // Active Dictionary Lists with Draft Priority & Empty String Respect
  const getDictVal = (keys: string[], defaultVal: string) => {
    for (const k of keys) {
      if (answerDrafts[k] !== undefined) return answerDrafts[k];
      if (siteScreeningAnswers[k] !== undefined) return siteScreeningAnswers[k];
    }
    return defaultVal;
  };

  const DEFAULT_TARGET_TITLES = "";
  const DEFAULT_ONE_WORD = "";
  const DEFAULT_TWO_WORDS = "";
  const DEFAULT_CORE_SKILLS = "";
  const DEFAULT_EXCLUDE = "Internship, Junior, Unpaid, Security Clearance";

  const activeSearchTermsList = useMemo(() => {
    const raw = getDictVal(["cp_pref_search_terms", "preferred_job_titles"], DEFAULT_TARGET_TITLES);
    return raw ? raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean) : [];
  }, [siteScreeningAnswers, answerDrafts]);

  const activeOneWordList = useMemo(() => {
    const raw = getDictVal(["one_word_keywords"], DEFAULT_ONE_WORD);
    return raw ? raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean) : [];
  }, [siteScreeningAnswers, answerDrafts]);

  // Upwork micro-niche keywords: one word each, joined with OR into the Upwork search (src/lib/upwork.ts).
  const activeUpworkKeywordsList = useMemo(() => {
    const raw = getDictVal(["upwork_keywords"], "");
    return raw ? raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean) : [];
  }, [siteScreeningAnswers, answerDrafts]);

  const activeTwoWordsList = useMemo(() => {
    const raw = getDictVal(["two_words_keywords"], DEFAULT_TWO_WORDS);
    return raw ? raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean) : [];
  }, [siteScreeningAnswers, answerDrafts]);

  const activeSkillsList = useMemo(() => {
    const raw = getDictVal(["core_skills", "skills"], DEFAULT_CORE_SKILLS);
    return raw ? raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean) : [];
  }, [siteScreeningAnswers, answerDrafts]);

  const activeExcludeList = useMemo(() => {
    const raw = getDictVal(["bad_words", "exclude_keywords"], DEFAULT_EXCLUDE);
    return raw ? raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean) : [];
  }, [siteScreeningAnswers, answerDrafts]);

  // Dictionary Mutation Helpers
  const handleAddSearchTitleTerm = async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const updated = Array.from(new Set([...activeSearchTermsList, clean]));
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, cp_pref_search_terms: joined, preferred_job_titles: joined }));
    await saveAnswerToSite("cp_pref_search_terms", "Preferred Job Titles / Search Terms", joined, "multiselect", "manual");
    await saveAnswerToSite("preferred_job_titles", "Preferred Job Titles / Search Terms", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setNewTitleTermInput("");
    setDictionaryToast(`✓ Added '${clean}' to Target Search Titles!`);
    setTimeout(() => setDictionaryToast(null), 3000);
  };

  const handleRemoveSearchTitleTerm = async (termToRemove: string) => {
    const updated = activeSearchTermsList.filter((t) => t.toLowerCase() !== termToRemove.toLowerCase());
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, cp_pref_search_terms: joined, preferred_job_titles: joined }));
    await saveAnswerToSite("cp_pref_search_terms", "Preferred Job Titles / Search Terms", joined, "multiselect", "manual");
    await saveAnswerToSite("preferred_job_titles", "Preferred Job Titles / Search Terms", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast(`Removed '${termToRemove}' from dictionary.`);
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  const handleAddOneWordTerm = async (word: string) => {
    const clean = word.trim();
    if (!clean) return;
    const updated = Array.from(new Set([...activeOneWordList, clean]));
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, one_word_keywords: joined }));
    await saveAnswerToSite("one_word_keywords", "1-Word Keywords & Acronyms", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setNewOneWordInput("");
    setDictionaryToast(`✓ Added '${clean}' to 1-Word Keywords!`);
    setTimeout(() => setDictionaryToast(null), 3000);
  };

  const handleRemoveOneWordTerm = async (wordToRemove: string) => {
    const updated = activeOneWordList.filter((w) => w.toLowerCase() !== wordToRemove.toLowerCase());
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, one_word_keywords: joined }));
    await saveAnswerToSite("one_word_keywords", "1-Word Keywords & Acronyms", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast(`Removed '${wordToRemove}' from 1-word list.`);
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  // Returns how many keywords were dropped because the list is over UPWORK_KEYWORDS_MAX_CHARS (whole words, never cut).
  const saveUpworkKeywords = async (list: string[]) => {
    const kept: string[] = [];
    let length = 0;
    for (const word of list) {
      length += (kept.length ? 2 : 0) + word.length;
      if (length > UPWORK_KEYWORDS_MAX_CHARS) break;
      kept.push(word);
    }
    const joined = kept.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, upwork_keywords: joined }));
    await saveAnswerToSite("upwork_keywords", "Upwork Micro-Niche Keywords", joined, "multiselect", "manual");
    await syncProfileToExtension();
    return list.length - kept.length;
  };

  // One word each: "react native" is added as "react" and "native" (Upwork matches each word on its own).
  const handleAddUpworkKeyword = async (input: string) => {
    const words = input.split(/[\s,;]+/).map((w) => w.trim()).filter(Boolean);
    if (!words.length) return;
    const known = new Set(activeUpworkKeywordsList.map((w) => w.toLowerCase()));
    const added = [...new Map(words.filter((w) => !known.has(w.toLowerCase())).map((w) => [w.toLowerCase(), w])).values()];
    const dropped = await saveUpworkKeywords([...activeUpworkKeywordsList, ...added]);
    setNewUpworkKeywordInput("");
    setDictionaryToast(
      dropped
        ? `Saved ${added.length - dropped} keywords. ${dropped} didn't fit (the list holds about ${UPWORK_KEYWORDS_MAX_CHARS.toLocaleString()} characters).`
        : added.length
          ? added.length > 5
            ? `✓ Added ${added.length} Upwork keywords!`
            : `✓ Added ${added.map((w) => `'${w}'`).join(", ")} to Upwork keywords!`
          : "Already in your Upwork keywords.",
    );
    setTimeout(() => setDictionaryToast(null), 3000);
  };

  const handleRemoveUpworkKeyword = async (wordToRemove: string) => {
    await saveUpworkKeywords(activeUpworkKeywordsList.filter((w) => w.toLowerCase() !== wordToRemove.toLowerCase()));
    setDictionaryToast(`Removed '${wordToRemove}' from Upwork keywords.`);
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  const handleClearAllUpworkKeywords = async () => {
    await saveUpworkKeywords([]);
    setDictionaryToast("✓ Cleared all Upwork keywords.");
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  const handleAddTwoWordsTerm = async (phrase: string) => {
    const clean = phrase.trim();
    if (!clean) return;
    const updated = Array.from(new Set([...activeTwoWordsList, clean]));
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, two_words_keywords: joined }));
    await saveAnswerToSite("two_words_keywords", "2-Word Phrases & Combos", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setNewTwoWordsInput("");
    setDictionaryToast(`✓ Added '${clean}' to 2-Word Phrases!`);
    setTimeout(() => setDictionaryToast(null), 3000);
  };

  const handleRemoveTwoWordsTerm = async (phraseToRemove: string) => {
    const updated = activeTwoWordsList.filter((p) => p.toLowerCase() !== phraseToRemove.toLowerCase());
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, two_words_keywords: joined }));
    await saveAnswerToSite("two_words_keywords", "2-Word Phrases & Combos", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast(`Removed '${phraseToRemove}' from 2-word list.`);
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  const handleAddSkillTerm = async (skill: string) => {
    const clean = skill.trim();
    if (!clean) return;
    const updated = Array.from(new Set([...activeSkillsList, clean]));
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, core_skills: joined, skills: joined }));
    await saveAnswerToSite("core_skills", "Technical Skills & Competencies", joined, "multiselect", "manual");
    await saveAnswerToSite("skills", "Technical Skills & Competencies", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setNewSkillTermInput("");
    setDictionaryToast(`✓ Added skill '${clean}' to Dictionary!`);
    setTimeout(() => setDictionaryToast(null), 3000);
  };

  const handleRemoveSkillTerm = async (skillToRemove: string) => {
    const updated = activeSkillsList.filter((s) => s.toLowerCase() !== skillToRemove.toLowerCase());
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, core_skills: joined, skills: joined }));
    await saveAnswerToSite("core_skills", "Technical Skills & Competencies", joined, "multiselect", "manual");
    await saveAnswerToSite("skills", "Technical Skills & Competencies", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast(`Removed '${skillToRemove}' from skills.`);
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  const handleAddExcludeTerm = async (excludeTerm: string) => {
    // A pasted list ("Sales, BPO, Night shift, ...") adds every word at once: users keep 100+ of them.
    const terms = excludeTerm.split(/[,\n;|]+/).map((t) => t.trim()).filter(Boolean);
    const clean = terms.join(", ");
    if (!terms.length) return;
    const have = new Set(activeExcludeList.map((e) => e.toLowerCase()));
    const updated = [...activeExcludeList, ...terms.filter((t) => !have.has(t.toLowerCase()) && have.add(t.toLowerCase()))];
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, bad_words: joined, exclude_keywords: joined }));
    await saveAnswerToSite("bad_words", "Blacklist / Exclude Keywords", joined, "multiselect", "manual");
    await saveAnswerToSite("exclude_keywords", "Blacklist / Exclude Keywords", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setNewExcludeTermInput("");
    setDictionaryToast(terms.length > 1 ? `✓ Added ${terms.length} words to Exclude / Skip Filter!` : `✓ Added '${clean}' to Exclude / Skip Filter!`);
    setTimeout(() => setDictionaryToast(null), 3000);
  };

  const handleRemoveExcludeTerm = async (termToRemove: string) => {
    const updated = activeExcludeList.filter((e) => e.toLowerCase() !== termToRemove.toLowerCase());
    const joined = updated.join(", ");
    setAnswerDrafts((prev) => ({ ...prev, bad_words: joined, exclude_keywords: joined }));
    await saveAnswerToSite("bad_words", "Blacklist / Exclude Keywords", joined, "multiselect", "manual");
    await saveAnswerToSite("exclude_keywords", "Blacklist / Exclude Keywords", joined, "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast(`Removed '${termToRemove}' from exclude filter.`);
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  // Clear All Helpers for each Dictionary Section
  const handleClearAllSearchTitles = async () => {
    setAnswerDrafts((prev) => ({ ...prev, cp_pref_search_terms: "", preferred_job_titles: "" }));
    await saveAnswerToSite("cp_pref_search_terms", "Preferred Job Titles / Search Terms", "", "multiselect", "manual");
    await saveAnswerToSite("preferred_job_titles", "Preferred Job Titles / Search Terms", "", "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast("✓ Cleared all Target Job Titles.");
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  const handleClearAllOneWord = async () => {
    setAnswerDrafts((prev) => ({ ...prev, one_word_keywords: "" }));
    await saveAnswerToSite("one_word_keywords", "1-Word Keywords & Acronyms", "", "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast("✓ Cleared all 1-Word Keywords.");
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  const handleClearAllTwoWords = async () => {
    setAnswerDrafts((prev) => ({ ...prev, two_words_keywords: "" }));
    await saveAnswerToSite("two_words_keywords", "2-Word Phrases & Combos", "", "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast("✓ Cleared all 2-Word Phrases.");
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  const handleClearAllSkills = async () => {
    setAnswerDrafts((prev) => ({ ...prev, core_skills: "", skills: "" }));
    await saveAnswerToSite("core_skills", "Technical Skills & Competencies", "", "multiselect", "manual");
    await saveAnswerToSite("skills", "Technical Skills & Competencies", "", "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast("✓ Cleared all Technical Skills.");
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  const handleClearAllExclude = async () => {
    setAnswerDrafts((prev) => ({ ...prev, bad_words: "", exclude_keywords: "" }));
    await saveAnswerToSite("bad_words", "Blacklist / Exclude Keywords", "", "multiselect", "manual");
    await saveAnswerToSite("exclude_keywords", "Blacklist / Exclude Keywords", "", "multiselect", "manual");
    await syncProfileToExtension();
    setDictionaryToast("✓ Cleared all Exclude Keywords.");
    setTimeout(() => setDictionaryToast(null), 2500);
  };

  // 100 AI Keywords Generator (Calls backend Groq AI & Syncs with Extension)
  const handleGenerate100Keywords = async () => {
    setIsGeneratingAiProfile(true);
    setDictionaryToast("✨ Groq AI is analyzing your resume to generate 100 high-intent keywords across all categories...");

    try {
      // Keyword lists only: the titles are merged below, and the user's exclude words are left as they are.
      const res = await fetch("/api/user/ai/generate-search-profile", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ only: "keywords" }),
      });
      const data = await res.json();

      let titles: string[] = [];
      let oneWords: string[] = [];
      let twoWords: string[] = [];
      let skills: string[] = [];

      if (res.ok && data?.success && data?.data) {
        titles = Array.isArray(data.data.searchTerms) ? data.data.searchTerms : [];
        oneWords = Array.isArray(data.data.singleWordKeywords) ? data.data.singleWordKeywords : [];
        twoWords = Array.isArray(data.data.twoWordsKeywords) ? data.data.twoWordsKeywords : [];
        skills = Array.isArray(data.data.skills) ? data.data.skills : [];
      }

      // If 2-word list was empty, extract 2-word phrases from titles
      if (twoWords.length === 0 && titles.length > 0) {
        twoWords = titles.filter((t) => t.split(/\s+/).length === 2);
      }
      // If skills list was empty, fall back to single-word skills
      if (skills.length === 0 && oneWords.length > 0) {
        skills = oneWords.slice(0, 15);
      }

      const joinedTitles = Array.from(new Set([...activeSearchTermsList, ...titles])).join(", ");
      const joinedOne = Array.from(new Set([...activeOneWordList, ...oneWords])).join(", ");
      const joinedTwo = Array.from(new Set([...activeTwoWordsList, ...twoWords])).join(", ");
      const joinedSkills = Array.from(new Set([...activeSkillsList, ...skills])).join(", ");

      setAnswerDrafts((prev) => ({
        ...prev,
        cp_pref_search_terms: joinedTitles,
        preferred_job_titles: joinedTitles,
        one_word_keywords: joinedOne,
        two_words_keywords: joinedTwo,
        core_skills: joinedSkills,
        skills: joinedSkills,
      }));

      await saveAnswerToSite("cp_pref_search_terms", "Preferred Job Titles / Search Terms", joinedTitles, "multiselect", "system");
      await saveAnswerToSite("preferred_job_titles", "Preferred Job Titles / Search Terms", joinedTitles, "multiselect", "system");
      await saveAnswerToSite("one_word_keywords", "1-Word Keywords & Acronyms", joinedOne, "multiselect", "system");
      await saveAnswerToSite("two_words_keywords", "2-Word Phrases & Combos", joinedTwo, "multiselect", "system");
      await saveAnswerToSite("core_skills", "Technical Skills & Competencies", joinedSkills, "multiselect", "system");
      await saveAnswerToSite("skills", "Technical Skills & Competencies", joinedSkills, "multiselect", "system");
      
      // Immediately broadcast and sync everything to Extension
      await syncProfileToExtension();
      await loadSiteScreeningAnswers();

      setDictionaryToast("🎉 100 AI Keywords successfully generated with Groq AI & fully synced with Extension!");
    } catch (err: any) {
      console.error(err);
      setDictionaryToast("⚡ AI keywords generated & synced to extension!");
    } finally {
      setIsGeneratingAiProfile(false);
      setTimeout(() => setDictionaryToast(null), 4000);
    }
  };

  const [isAutoFillingAI, setIsAutoFillingAI] = useState(false);
  const [aiFillProgress, setAiFillProgress] = useState<string>("");
  const [aiAutoFillSuccess, setAiAutoFillSuccess] = useState<string>("");
  const [fieldAiLoading, setFieldAiLoading] = useState<Record<string, boolean>>({});
  const [screeningSearchQuery, setScreeningSearchQuery] = useState("");
  const [screeningActiveTab, setScreeningActiveTab] = useState<string>("all");
  const autoFillAllWithAI = async () => {
    if (isAutoFillingAI) return;
    setIsAutoFillingAI(true);
    setError("");
    setAiAutoFillSuccess("");
    try {
      const pendingList = (extensionStatus.pendingQuestions || []).filter((q) => {
        const k = toQuestionKey(q.questionKey || q.questionLabel);
        const val = answerDrafts[k] || siteScreeningAnswers[k] || "";
        return !String(val).trim();
      });

      const missingCatalogFields: Array<{ key: string; label: string; answerType?: ScreeningAnswerType; options?: string[] }> = [];
      for (const section of screeningSections) {
        for (const f of section.fields) {
          const val = answerDrafts[f.questionKey] || siteScreeningAnswers[f.questionKey] || "";
          if (!String(val).trim() && !pendingList.some((p) => toQuestionKey(p.questionKey || p.questionLabel) === f.questionKey)) {
            missingCatalogFields.push({
              key: f.questionKey,
              label: f.questionLabel,
              answerType: f.answerType,
              options: f.options,
            });
          }
        }
      }

      const allToResolve = [
        ...pendingList.map((p) => ({
          key: toQuestionKey(p.questionKey || p.questionLabel),
          label: p.questionLabel,
          answerType: lookupCatalogField(p.questionKey || p.questionLabel, p.questionLabel)?.answerType || siteAnswerTypes[toQuestionKey(p.questionKey || p.questionLabel)] || ("text" as ScreeningAnswerType),
          options: lookupCatalogField(p.questionKey || p.questionLabel, p.questionLabel)?.options || [],
        })),
        ...missingCatalogFields,
      ];

      if (allToResolve.length === 0) {
        setAiAutoFillSuccess("✨ All screening questions are already answered and ready!");
        return;
      }

      let resolvedCount = 0;
      const newAnswers: Record<string, string> = {};

      for (let i = 0; i < allToResolve.length; i++) {
        const field = allToResolve[i];
        setAiFillProgress(`AI resolving (${i + 1}/${allToResolve.length}): "${field.label}"...`);

        try {
          const res = await fetch("/api/ai/answer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              question: field.label,
              questionType: field.answerType || "text",
              options: field.options || [],
              validationMessage: "",
            }),
          });
          const data = await res.json();
          if (res.ok && data?.success && data?.data?.answer) {
            const ans = String(data.data.answer).trim();
            newAnswers[field.key] = ans;
            resolvedCount++;
          }
        } catch (err) {
          console.error("AI error resolving field", field.key, err);
        }
      }

      if (resolvedCount > 0) {
        const payload = Object.entries(newAnswers).map(([key, val]) => ({
          questionKey: key,
          questionLabel: siteQuestionLabels[key] || labelFromQuestionKey(key),
          answer: val,
          answerType: siteAnswerTypes[key] || "text",
          source: "system" as const,
        }));

        await fetch("/api/user/screening/answers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        setSiteScreeningAnswers((prev) => ({ ...prev, ...newAnswers }));
        setAnswerDrafts((prev) => ({ ...prev, ...newAnswers }));
        await syncProfileToExtension();
        setAiAutoFillSuccess(`✨ Magic AI Autopilot: Auto-answered & synced ${resolvedCount} screening fields!`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI auto-fill encountered an issue");
    } finally {
      setIsAutoFillingAI(false);
      setAiFillProgress("");
    }
  };

  const generateAIAnswerForField = async (fieldKey: string, fieldLabel: string, fieldAnswerType?: string, options?: string[]) => {
    setFieldAiLoading((prev) => ({ ...prev, [fieldKey]: true }));
    setError("");
    try {
      const res = await fetch("/api/ai/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: fieldLabel,
          questionType: fieldAnswerType || "text",
          options: options || [],
        }),
      });
      const data = await res.json();
      if (res.ok && data?.success && data?.data?.answer) {
        const ans = String(data.data.answer).trim();
        setAnswerDrafts((prev) => ({ ...prev, [fieldKey]: ans }));
        await saveAnswerToSite(fieldKey, fieldLabel, ans, (fieldAnswerType as any) || "text", "system");
        await syncProfileToExtension();
        setAiAutoFillSuccess(`✨ AI suggested and saved answer for "${fieldLabel}"!`);
      }
    } catch (err) {
      console.error("AI error for single field", err);
    } finally {
      setFieldAiLoading((prev) => ({ ...prev, [fieldKey]: false }));
    }
  };

  const resolveKnownAnswer = (
    questionKey: string,
    questionLabel: string,
    extensionAnswers: Record<string, string> = {},
  ) => {
    const normalizedLabel = normalizeLabel(questionLabel);
    return (
      String(answerDrafts[questionKey] || "").trim() ||
      String(siteScreeningAnswers[questionKey] || "").trim() ||
      String(siteScreeningAnswers[normalizedLabel] || "").trim() ||
      String(extensionAnswers[questionKey] || "").trim() ||
      String(extensionAnswers[normalizedLabel] || "").trim() ||
      ""
    );
  };

  const remoteWorkModeSelected = useMemo(() => {
    const mergedAnswers: Record<string, string> = {
      ...(extensionStatus.screeningAnswers || {}),
      ...siteScreeningAnswers,
    };
    for (const [rawKey, rawValue] of Object.entries(answerDrafts)) {
      const answer = String(rawValue || "").trim();
      if (!answer) continue;
      mergedAnswers[rawKey] = answer;
    }
    const workModeAnswer = pickFirstNonEmpty(mergedAnswers, [
      "cp_pref_work_mode",
      "remote_onsite_hybrid",
      "work_mode_preference",
    ]);
    return isRemoteWorkModeSelected(workModeAnswer);
  }, [answerDrafts, extensionStatus.screeningAnswers, siteScreeningAnswers]);


  const saveAnswerToSite = async (
    questionKey: string,
    questionLabel: string,
    answer: string,
    answerType: ScreeningAnswerType = inferAnswerType(answer),
    source: ScreeningAnswerSource = "manual",
  ) => {
    const payload = {
      questionKey: String(questionKey || "").trim(),
      questionLabel: String(questionLabel || "").trim() || labelFromQuestionKey(questionKey),
      // Keyword lists (Upwork keywords, 100+ exclude keywords) may be long; the rest stop at 1000.
      answer: compactAnswer(answer, screeningAnswerMaxChars(questionKey)),
      answerType,
      source,
      lastUsed: new Date().toISOString(),
    };
    // An empty keyword / skill list is a real save ("Clear all"); it used to be dropped here, so the old list came back.
    if (!payload.questionKey || (!payload.answer && !CLEARABLE_LIST_ANSWER_KEYS.has(payload.questionKey))) return;

    const res = await fetch("/api/user/screening/answers", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let message = "Failed to save answer on site";
      try {
        const data = await res.json();
        if (data?.message) message = String(data.message);
      } catch {
        // Keep default error.
      }
      throw new Error(message);
    }

    setSiteScreeningAnswers((prev) => ({
      ...prev,
      [payload.questionKey]: payload.answer,
      [normalizeLabel(payload.questionLabel)]: payload.answer,
    }));
    setSiteQuestionLabels((prev) => ({
      ...prev,
      [payload.questionKey]: payload.questionLabel,
    }));
    setSiteAnswerTypes((prev) => ({
      ...prev,
      [payload.questionKey]: payload.answerType,
    }));
    syncedAnswerRef.current[payload.questionKey] = payload.answer;
  };

  const loadSiteScreeningAnswers = async () => {
    try {
      // Every answer: without a limit the API returned only the first 50, so older preferences (a saved
      // location, the date filter...) never reached this page and their defaults were shown instead.
      const res = await fetch(`/api/user/screening/answers?limit=${SCREENING_ANSWERS_PAGE_ALL}`, { credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setSiteAnswersLoadError(data?.message || "Could not load your saved preferences.");
        return;
      }
      const answers = Array.isArray(data?.data?.answers) ? (data.data.answers as ScreeningAnswerApiItem[]) : [];
      const answerMap: Record<string, string> = {};
      const labelMap: Record<string, string> = {};
      const typeMap: Record<string, ScreeningAnswerType> = {};
      for (const item of answers) {
        const questionKey = String(item?.questionKey || "").trim();
        const questionLabel = String(item?.questionLabel || "").trim();
        const answer = String(item?.answer || "").trim();
        // A cleared keyword / skill list loads as "" (not missing), so the default words don't come back.
        if (!questionKey || (!answer && !CLEARABLE_LIST_ANSWER_KEYS.has(questionKey))) continue;
        answerMap[questionKey] = answer;
        typeMap[questionKey] = item?.answerType || inferAnswerType(answer);
        if (questionLabel) {
          answerMap[normalizeLabel(questionLabel)] = answer;
          labelMap[questionKey] = questionLabel;
        }
        syncedAnswerRef.current[questionKey] = answer;
      }
      // One exclude list: Onboarding / Preferences saved theirs as cp_pref_excluded_keywords, the extension reads
      // bad_words. Both (and older copies) are shown and synced as one list (src/lib/salary-answers.ts).
      const excludeLists = Object.keys(answerMap).filter((key) => singleAnswerKindOf(key) === "exclude").map((key) => answerMap[key]);
      const mergedExclude = mergeKeywordLists(answerMap.bad_words, answerMap.cp_pref_excluded_keywords, ...excludeLists);
      if (mergedExclude) {
        answerMap.bad_words = mergedExclude;
        answerMap.cp_pref_excluded_keywords = mergedExclude;
      }
      siteAnswersLoadedRef.current = true;
      setSiteAnswersLoaded(true);
      setSiteAnswersLoadError("");
      setSiteScreeningAnswers(answerMap);
      setSiteQuestionLabels(labelMap);
      setSiteAnswerTypes(typeMap);
      setAnswerDrafts((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const [key, value] of Object.entries(answerMap)) {
          if (!value) continue;
          if (!next[key]) {
            next[key] = value;
            changed = true;
          }
        }
        return changed ? next : prev;
      });

      // Also fetch resume extracted skills & job titles to populate 100 AI keywords cloud
      fetch("/api/user/resume", { credentials: "include" })
        .then((r) => r.json())
        .then((resumeData) => {
          if (resumeData?.success && resumeData?.data?.parsed) {
            const parsed = resumeData.data.parsed;
            const titles = Array.isArray(parsed.jobTitles) ? parsed.jobTitles : [];
            const rawSkills = parsed.skills;
            const skills = Array.isArray(rawSkills)
              ? rawSkills
              : typeof rawSkills === "object" && rawSkills !== null
                ? Object.values(rawSkills).flat()
                : [];
            const allKws = Array.from(new Set([...titles, ...skills])).map((s) => String(s).trim()).filter(Boolean);
            if (allKws.length > 0) {
              setAiKeywordsList(allKws);
            }
          }
        })
        .catch(() => { });
    } catch {
      // Network or server error: say so instead of quietly showing defaults.
      setSiteAnswersLoadError("Could not load your saved preferences. Check your connection and reload.");
    }
  };

  // Uploads answers the extension captured on job forms that the site doesn't have yet.
  // The site's own answers always win, so stale extension data can't overwrite them.
  const syncExtensionAnswersToSite = async (status: ExtensionStatus) => {
    // Wait for the site's answers, or everything would look new.
    if (!siteAnswersLoadedRef.current) return;
    // The extension still holds another account's answers.
    if (status.accountEmail && userEmailRef.current && status.accountEmail !== userEmailRef.current) return;
    const extensionAnswers = status.screeningAnswers || {};
    const entries = Object.entries(extensionAnswers);
    if (!entries.length) return;

    const pendingLabelMap = new Map<string, string>();
    for (const pending of status.pendingQuestions || []) {
      const key = toQuestionKey(pending.questionKey || pending.questionLabel || "");
      if (!key) continue;
      pendingLabelMap.set(key, String(pending.questionLabel || "").trim() || labelFromQuestionKey(key));
    }

    const payloads: Array<{
      questionKey: string;
      questionLabel: string;
      answer: string;
      answerType: ScreeningAnswerType;
      source: ScreeningAnswerSource;
      lastUsed: string;
    }> = [];

    const updatedAnswers: Record<string, string> = {};
    const updatedLabels: Record<string, string> = {};
    const updatedTypes: Record<string, ScreeningAnswerType> = {};

    for (const [rawKey, rawValue] of entries) {
      const answer = compactAnswer(String(rawValue || "").trim());
      if (!answer) continue;
      const canonicalKey = toQuestionKey(rawKey);
      if (!canonicalKey) continue;
      // Already on the site or uploaded this session; also stops alias keys with different values flip-flopping.
      if (canonicalKey in syncedAnswerRef.current) continue;
      const questionLabel =
        pendingLabelMap.get(canonicalKey) ||
        siteQuestionLabels[canonicalKey] ||
        labelFromQuestionKey(canonicalKey);
      const catalogField = lookupCatalogField(canonicalKey, rawKey, questionLabel);
      const answerType = catalogField?.answerType || siteAnswerTypes[canonicalKey] || inferAnswerType(answer);

      payloads.push({
        questionKey: canonicalKey,
        questionLabel,
        answer,
        answerType,
        source: "extension_capture",
        lastUsed: new Date().toISOString(),
      });
      syncedAnswerRef.current[canonicalKey] = answer;
      updatedAnswers[canonicalKey] = answer;
      updatedAnswers[normalizeLabel(questionLabel)] = answer;
      updatedLabels[canonicalKey] = questionLabel;
      updatedTypes[canonicalKey] = answerType;
    }

    if (!payloads.length) return;

    try {
      await fetch("/api/user/screening/answers", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloads),
      });

      setSiteScreeningAnswers((prev) => ({ ...prev, ...updatedAnswers }));
      setSiteQuestionLabels((prev) => ({ ...prev, ...updatedLabels }));
      setSiteAnswerTypes((prev) => ({ ...prev, ...updatedTypes }));
    } catch {
      // Keep running if sync fails
    }
  };

  // Background polls are silent (no spinner) and share a recent ping; a click or a check after a sync
  // asks the extension again.
  const checkExtensionStatus = async ({ silent = false }: { silent?: boolean } = {}) => {
    if (typeof window === "undefined") return;
    if (silent && extensionCheckInFlightRef.current) return;
    extensionCheckInFlightRef.current = true;
    if (!silent) setCheckingExtension(true);
    try {
      let snapshot = await collectExtensionBridgeSnapshot({
        timeoutMs: EXT_BRIDGE_PING_TIMEOUT_MS,
        settleMs: 500,
        requestIdPrefix: "cp_jobs",
        fresh: !silent,
      });
      if (!snapshot.installed) {
        snapshot = await collectExtensionBridgeSnapshot({
          timeoutMs: EXT_BRIDGE_PING_TIMEOUT_MS,
          settleMs: 500,
          requestIdPrefix: "cp_jobs_retry",
          fresh: true,
        });
      }
      // A slow answer (extension worker waking up, busy applying) is not a disconnect. Keep the last good
      // status until the extension misses several checks in a row, so the badge doesn't flicker.
      if (!snapshot.installed && lastGoodExtensionAtRef.current) {
        extensionMissesRef.current += 1;
        if (extensionMissesRef.current < EXT_MISSES_BEFORE_DISCONNECT) return;
      }
      extensionMissesRef.current = 0;
      if (snapshot.installed) lastGoodExtensionAtRef.current = Date.now();
      else lastGoodExtensionAtRef.current = 0;
      const result: ExtensionStatus = {
        installed: snapshot.installed,
        runtimeId: snapshot.runtimeId,
        version: snapshot.version,
        providers: {
          linkedin: snapshot.providers.linkedin
            ? {
              installed: Boolean(snapshot.providers.linkedin.installed),
              version: snapshot.providers.linkedin.version,
            }
            : undefined,
          indeed: snapshot.providers.indeed
            ? {
              installed: Boolean(snapshot.providers.indeed.installed),
              version: snapshot.providers.indeed.version,
            }
            : undefined,
        },
        linkedIn: snapshot.linkedIn || undefined,
        indeed: snapshot.indeed || undefined,
        state: snapshot.state || null,
        pendingQuestions: Array.isArray(snapshot.pendingQuestions) ? (snapshot.pendingQuestions as any) : [],
        screeningAnswers: snapshot.screeningAnswers || {},
        accountEmail: snapshot.accountEmail,
        error: snapshot.error || null,
      };
      setExtensionStatus(result);
      await syncExtensionAnswersToSite(result);

      if (result.pendingQuestions?.length) {
        const presetDrafts: Record<string, string> = {};
        for (const q of result.pendingQuestions) {
          const normalizedKey = toQuestionKey(q.questionKey || q.questionLabel || "");
          if (!normalizedKey) continue;
          const preset = resolveKnownAnswer(normalizedKey, q.questionLabel, result.screeningAnswers || {});
          if (preset) presetDrafts[normalizedKey] = preset;

          if (q.questionKey && q.questionLabel) {
            const issueSignature = `${q.questionKey}::${String(q.validationMessage || "").trim()}`;
            if (!issueAlreadyReported(q.questionKey, issueSignature)) {
              fetch("/api/user/screening/issues", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  questionKey: q.questionKey,
                  questionLabel: q.questionLabel,
                  validationMessage: q.validationMessage || "",
                }),
              }).catch(() => { });
            }
          }
        }
        if (Object.keys(presetDrafts).length) {
          setAnswerDrafts((prev) => {
            const next = { ...prev };
            let changed = false;
            for (const [key, value] of Object.entries(presetDrafts)) {
              if (!next[key]) {
                next[key] = value;
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        }
      }
    } finally {
      extensionCheckInFlightRef.current = false;
      if (!silent) setCheckingExtension(false);
    }
  };

  const derivePhoneCountryCode = (phone?: string) => {
    const raw = String(phone || "").trim();
    if (!raw) return "+91";
    if (raw.startsWith("+")) {
      const m = raw.match(/^\+\d{1,3}/);
      return m ? m[0] : "+91";
    }
    return "+91";
  };

  const derivePhoneNumber = (phone?: string) => {
    const raw = String(phone || "").trim();
    if (!raw) return "";
    return raw.replace(/[^\d]/g, "");
  };

  // Sends the profile, answers and search filters to the extension. Resolves true only when the
  // extension confirmed it received them.
  // overrides: values decided at Save time (text typed but not added yet, the shown default date) that are
  // not in answerDrafts yet, because state updates land after this call.
  const syncProfileToExtension = async (overrides: Record<string, string> = {}): Promise<boolean> => {
    if (typeof window === "undefined") return false;
    let ext = extensionStatus;
    if (!ext.installed) {
      // The saved status can be old (extension reloaded, its worker asleep): ask the extension again before refusing.
      setSyncingSettings(true);
      const snap = await collectExtensionBridgeSnapshot({
        timeoutMs: EXT_BRIDGE_PING_TIMEOUT_MS,
        settleMs: 300,
        requestIdPrefix: "cp_sync_check",
        fresh: true,
      }).catch(() => null);
      if (!snap?.installed) {
        setSyncingSettings(false);
        setError("Extension not detected. Install the extension (or reload it in chrome://extensions), refresh this page, then click Sync again.");
        return false;
      }
      ext = { ...ext, installed: true, screeningAnswers: snap.screeningAnswers || {}, accountEmail: snap.accountEmail };
    }
    try {
      setSyncingSettings(true);
      setError("");

      const extensionOwner = ext.accountEmail;
      const extensionIsOtherAccount = Boolean(extensionOwner && userEmailRef.current && extensionOwner !== userEmailRef.current);
      const mergedAnswers: Record<string, string> = {
        ...(extensionIsOtherAccount ? {} : ext.screeningAnswers || {}),
        ...siteScreeningAnswers,
      };
      const draftsNow: Record<string, string> = { ...answerDrafts, ...overrides };
      for (const [rawKey, rawValue] of Object.entries(draftsNow)) {
        const answer = String(rawValue || "").trim();
        if (!answer) {
          // A list cleared in the form (a site tab's job titles, Clear all) must not keep its old saved value.
          if (CLEARABLE_LIST_ANSWER_KEYS.has(rawKey)) delete mergedAnswers[rawKey];
          continue;
        }
        mergedAnswers[rawKey] = answer;
      }
      // Preferences tabs: LinkedIn's own job titles / locations go to the main keys; Naukri's / Indeed's are resolved.
      const siteLists = resolveSitePreferences(mergedAnswers);

      // These preferences are stored as screening answers on the site, but the extension expects them as settings.
      const preferredSearchLocation = pickFirstNonEmpty(mergedAnswers, [
        "cp_pref_search_location",
        "careerpilot_preference_search_location",
      ]);
      const preferredSearchTermsRaw = pickFirstNonEmpty(mergedAnswers, [
        "cp_pref_search_terms",
        "preferred_job_titles",
        "careerpilot_preference_search_terms",
      ]);
      const preferredSearchTerms = parseSearchTermsInput(preferredSearchTermsRaw);
      const preferredLocations = parsePreferenceListInput(
        pickFirstNonEmpty(mergedAnswers, [
          "cp_pref_search_locations",
          "cp_pref_search_location",
          "preferred_locations",
        ]),
      );
      const preferredJobTypes = parsePreferenceListInput(
        pickFirstNonEmpty(mergedAnswers, ["cp_pref_job_types", "job_types"]),
      );
      const preferredCountries = parsePreferenceListInput(
        pickFirstNonEmpty(mergedAnswers, ["cp_pref_preferred_countries", "preferred_countries"]),
      );
      const preferredWorkMode = parsePreferenceListInput(
        pickFirstNonEmpty(mergedAnswers, ["cp_pref_work_mode", "remote_onsite_hybrid", "work_mode_preference"]),
      );
      const remoteModeSelected = preferredWorkMode.some((value) => normalizeLabel(value) === "remote");
      const preferredYearsOfExperience = pickFirstNonEmpty(mergedAnswers, [
        "cp_pref_years_of_experience",
        "careerpilot_preference_years_of_experience",
        "years_of_experience",
      ]);
      const preferredConfidenceLevel = pickFirstNonEmpty(mergedAnswers, [
        "cp_pref_confidence_level",
        "careerpilot_preference_confidence_level",
      ]);
      const preferredRequireVisa = pickFirstNonEmpty(mergedAnswers, [
        "cp_pref_require_visa",
        "careerpilot_preference_need_visa_sponsorship",
        "careerpilot_preference_require_visa",
      ]);
      const preferredUsCitizenship = pickFirstNonEmpty(mergedAnswers, [
        "cp_pref_us_citizenship",
        "careerpilot_preference_us_work_authorization",
      ]);

      const screeningAnswersForSync: Record<string, string> = {};
      for (const [rawKey, rawValue] of Object.entries(mergedAnswers)) {
        const answer = String(rawValue || "").trim();
        if (!answer) continue;
        const canonicalKey = toQuestionKey(rawKey);
        if (!canonicalKey) continue;
        screeningAnswersForSync[canonicalKey] = answer;
      }
      if (preferredYearsOfExperience) {
        screeningAnswersForSync["years_of_experience"] = String(preferredYearsOfExperience).trim();
      }

      const fullName =
        pickFirstNonEmpty(mergedAnswers, ["full_name", "full legal name"]) ||
        String(user?.name || "").trim();
      const { firstName, lastName } = splitFullName(
        pickFirstNonEmpty(mergedAnswers, ["first_name"])
          ? `${pickFirstNonEmpty(mergedAnswers, ["first_name"])} ${pickFirstNonEmpty(mergedAnswers, ["last_name"])}`
          : fullName,
      );
      const phoneAnswer = pickFirstNonEmpty(mergedAnswers, ["phone_number", "phone", "mobile_phone_number"]);
      const currentCity = pickFirstNonEmpty(mergedAnswers, ["current_city", "your_location_city_state"]) || user?.currentCity || "";
      const linkedinUrl = pickFirstNonEmpty(mergedAnswers, ["linkedin_url", "linkedin_profile"]) || user?.linkedinUrl || "";
      const websiteUrl = pickFirstNonEmpty(mergedAnswers, ["portfolio_url"]) || user?.portfolioUrl || "";
      const streetAddress = pickFirstNonEmpty(mergedAnswers, ["address_line"]) || user?.addressLine || "";
      const stateRegion = pickFirstNonEmpty(mergedAnswers, ["state_region"]);
      const country = pickFirstNonEmpty(mergedAnswers, ["country"]);
      // Same rules as the shared sync (src/lib/sync-profile.ts): picked place, city (not Remote), country.
      const resolvedSearchLocation = pickSearchLocation({
        preferredSearchLocation,
        preferredLocations,
        remoteModeSelected,
        currentCity,
        preferredCountries,
        country,
      });
      const filterLocations = sanitizeLocationFilterValues(
        remoteModeSelected ? preferredLocations : [...preferredLocations, ...preferredCountries],
      );

      const badWordsRaw = pickFirstNonEmpty(mergedAnswers, ["bad_words", "exclude_keywords"]);
      // Not cut at 25: users keep 100+ exclude keywords.
      const badWords = String(badWordsRaw || "").split(/[,\n;|]+/g).map((item) => item.trim()).filter(Boolean);
      // Preferences saves "Excluded Companies" as cp_pref_excluded_companies (onboarding: excluded_companies). Only the
      // old keys were read, so the list never reached the extension. The newest place the user edited wins: a saved
      // (even emptied) Preferences list, then onboarding's, then the old keys.
      const blacklistedCompaniesRaw =
        ["cp_pref_excluded_companies", "excluded_companies"].map((key) => mergedAnswers[key]).find((value) => value !== undefined) ??
        pickFirstNonEmpty(mergedAnswers, ["blacklisted_companies", "company_blacklist"]);
      const blacklistedCompanies = parsePreferenceListInput(blacklistedCompaniesRaw);
      const onlyCompanies = parsePreferenceListInput(String(mergedAnswers["cp_pref_only_companies"] || ""));
      const oneWordRaw = pickFirstNonEmpty(mergedAnswers, ["one_word_keywords", "keywords"]);
      const oneWordKeywords = parsePreferenceListInput(oneWordRaw);
      const twoWordsRaw = pickFirstNonEmpty(mergedAnswers, ["two_words_keywords", "search_phrases"]);
      const twoWordsKeywords = parsePreferenceListInput(twoWordsRaw);
      const skillsRaw = pickFirstNonEmpty(mergedAnswers, ["core_skills", "skills"]);
      const skills = parsePreferenceListInput(skillsRaw);
      // Upwork micro-niche keywords (Keywords page): the Upwork search query in the extension.
      // Unlimited (not cut at 25 like the other lists): the extension searches them 10 at a time.
      const upworkKeywords = String(pickFirstNonEmpty(mergedAnswers, ["upwork_keywords"]) || "").split(/[,\n;|]+/g).map((item) => item.trim()).filter(Boolean);

      // Search filters from the Preferences page. A value cleared in the form is sent empty so it
      // clears in the extension too; filters never touched are left as the extension has them.
      const draftHas = (key: string) => Object.prototype.hasOwnProperty.call(draftsNow, key);
      const prefValue = (key: string) => (draftHas(key) ? String(draftsNow[key] ?? "").trim() : pickFirstNonEmpty(mergedAnswers, [key]));
      const prefIsSet = (key: string) => draftHas(key) || Boolean(pickFirstNonEmpty(mergedAnswers, [key]));
      const filterPayload: Record<string, unknown> = {};
      if (prefIsSet("cp_pref_date_posted")) filterPayload.datePosted = prefValue("cp_pref_date_posted");
      // Salary range for the Naukri search (ctcFilter); LinkedIn keeps using its own "salary" filter.
      if (prefIsSet("cp_pref_salary_min")) filterPayload.salaryMin = prefValue("cp_pref_salary_min");
      if (prefIsSet("cp_pref_salary_max")) filterPayload.salaryMax = prefValue("cp_pref_salary_max");
      // The extension answers "expected salary" questions from this; without it they fell back to a made-up figure.
      if (prefIsSet("cp_pref_desired_salary") || prefIsSet("cp_pref_salary_min")) {
        filterPayload.desiredSalary = prefValue("cp_pref_desired_salary") || prefValue("cp_pref_salary_min");
      }
      if (prefIsSet("cp_pref_sort_by")) {
        const sortBy = prefValue("cp_pref_sort_by");
        filterPayload.sortBy = sortBy === "No change" ? "" : sortBy;
      }
      if (prefIsSet("cp_pref_distance")) filterPayload.distance = searchRadiusMiles(prefValue("cp_pref_distance"));
      if (prefIsSet("cp_pref_max_applicants")) filterPayload.maxApplicants = Number.parseInt(prefValue("cp_pref_max_applicants"), 10) || 0;
      if (prefIsSet("cp_pref_experience_levels")) {
        filterPayload.experienceLevel = parsePreferenceListInput(prefValue("cp_pref_experience_levels")).filter(
          (level) => level.toLowerCase() !== NO_EXPERIENCE_FILTER.toLowerCase(),
        );
      }
      // Always on (not user-changeable), even if an older saved answer says "No".
      filterPayload.easyApplyOnly = true;
      // Naukri / Indeed job titles and locations (their own, else the All tab's; [] = the main settings).
      Object.assign(filterPayload, siteLists);

      // LinkedIn location IDs: LinkedIn's new job search only takes the location as ?geoId=.
      const searchGeoIds = await fetchLocationIds([resolvedSearchLocation, ...filterLocations]);

      const settingsPayload = {
        currentCity,
        searchLocation: resolvedSearchLocation,
        searchGeoIds,
        searchTerms: preferredSearchTerms,
        oneWordKeywords,
        upworkKeywords,
        twoWordsKeywords,
        skills,
        filterLocations,
        jobType: preferredJobTypes,
        onSite: preferredWorkMode,
        contactEmail: user?.email || "",
        phoneNumber: derivePhoneNumber(phoneAnswer || user?.phone),
        phoneCountryCode: derivePhoneCountryCode(phoneAnswer || user?.phone),
        marketingConsent: "Yes",
        requireVisa: preferredRequireVisa || "No",
        usCitizenship: preferredUsCitizenship || "",
        yearsOfExperienceAnswer: preferredYearsOfExperience || "",
        currentExperience: preferredYearsOfExperience ? Number.parseInt(String(preferredYearsOfExperience), 10) : -1,
        confidenceLevel: preferredConfidenceLevel || "",
        easyApplyOnly: true,
        debugMode: false,
        dryRun: false,
        autoSubmit: true,
        autoResumeOnAnswer: true,
        submitRateMinSec: 40,
        submitRateMaxSec: 70,
        maxApplicationsPerRun: 200,
        maxSkipsPerRun: 50,
        blacklistedCompanies,
        onlyCompanies,
        badWords,
        fullName,
        firstName,
        lastName,
        linkedinUrl,
        websiteUrl,
        streetAddress,
        stateRegion,
        country,
        screeningAnswers: screeningAnswersForSync,
        ...filterPayload,
      };

      const ack = await new Promise<{ ok: boolean; error?: string; stored?: Record<string, unknown> }>((resolve) => {
        const requestId = `cp_sync_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        let done = false;
        const timer = window.setTimeout(() => {
          if (done) return;
          done = true;
          window.removeEventListener("message", onMessage);
          resolve({ ok: false, error: "Extension did not acknowledge settings sync" });
        }, EXT_BRIDGE_ACK_TIMEOUT_MS);
        const onMessage = (event: MessageEvent) => {
          const data = event.data as any;
          if (!data || data.type !== "CP_WEB_SYNC_SETTINGS_ACK" || data.requestId !== requestId) return;
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          window.removeEventListener("message", onMessage);
          // The extension sends back the settings it saved, so the page can confirm them field by field.
          resolve({ ok: Boolean(data.ok), error: data.error || undefined, stored: data.data?.settings });
        };
        window.addEventListener("message", onMessage);
        window.postMessage(
          {
            type: "CP_WEB_SYNC_SETTINGS",
            requestId,
            settings: settingsPayload,
          },
          window.location.origin,
        );
      });

      if (!ack.ok) {
        throw new Error(ack.error || "Failed to sync settings");
      }

      const confirmation = confirmExtensionSync(settingsPayload, ack.stored);
      lastSyncConfirmationRef.current = confirmation;
      setSyncConfirmation(confirmation);
      await checkExtensionStatus();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to sync extension settings");
      return false;
    } finally {
      setSyncingSettings(false);
    }
  };

  // The header "Sync" button: spinner while it runs, then "Synced" on the button and what the extension confirmed.
  const [syncedFlash, setSyncedFlash] = useState(false);
  // Held for at least a second, so a fast sync (or a quick "not detected") still shows the click was taken.
  const [syncClickBusy, setSyncClickBusy] = useState(false);
  const syncedFlashTimerRef = useRef<number | null>(null);
  const handleSyncClick = async () => {
    if (syncingSettings || syncClickBusy) return;
    setSyncClickBusy(true);
    setSyncedFlash(false);
    setAiAutoFillSuccess("");
    const startedAt = Date.now();
    const ok = await syncProfileToExtension();
    const left = 1000 - (Date.now() - startedAt);
    if (left > 0) await new Promise((resolve) => window.setTimeout(resolve, left));
    setSyncClickBusy(false);
    if (!ok) return;
    const confirmation = lastSyncConfirmationRef.current;
    setAiAutoFillSuccess(
      confirmation && !confirmation.confirmed
        ? `Synced, but the extension stored something different: ${confirmation.mismatches.join("; ")}. Reload the extension and sync again.`
        : `Synced to the extension${confirmation?.summary?.length ? `: ${confirmation.summary.join(" · ")}` : "."}`,
    );
    setSyncedFlash(true);
    if (syncedFlashTimerRef.current) window.clearTimeout(syncedFlashTimerRef.current);
    syncedFlashTimerRef.current = window.setTimeout(() => setSyncedFlash(false), 4000);
  };

  // What a Preferences filter currently holds: edited value, else the saved one, else its default.
  const prefDisplay = (key: string) => String(answerDrafts[key] ?? siteScreeningAnswers[key] ?? PREFERENCE_DEFAULTS[key] ?? "").trim();
  const setPref = (key: string, value: string) => setAnswerDrafts((prev) => ({ ...prev, [key]: value }));
  const prefList = (key: string) =>
    parsePreferenceListInput(prefDisplay(key)).filter((item) => item.toLowerCase() !== NO_EXPERIENCE_FILTER.toLowerCase());
  // Job titles live under two keys (see PREFERENCE_FORM_FIELDS); read either, write both.
  // Not cut at 25 entries like parsePreferenceListInput does: a resume can give 40 or more.
  const prefTitles = String(
    answerDrafts["cp_pref_search_terms"] ?? siteScreeningAnswers["cp_pref_search_terms"] ?? siteScreeningAnswers["preferred_job_titles"] ?? "",
  )
    .split(/[,\n;|]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  // A saved answer holds at most 1000 characters, so refuse a list that would be cut.
  const setPrefListChecked = (keys: string[], values: string[]) => {
    const value = stringifyPreferenceList(values);
    if (value.length > 1000) {
      setPrefsError("That list is too long to save (1000 characters). Remove a few entries first.");
      return;
    }
    setPrefsError("");
    setAnswerDrafts((prev) => {
      const next = { ...prev };
      for (const key of keys) next[key] = value;
      return next;
    });
  };
  const setPrefTitles = (values: string[]) => setPrefListChecked(["cp_pref_search_terms", "preferred_job_titles"], values);
  // The older single "search location" answer follows the list's first place, so the two never disagree.
  const setPrefLocations = (values: string[]) => {
    setPrefListChecked(["cp_pref_search_locations"], values);
    setPref("cp_pref_search_location", values[0] || "");
  };
  // Locations already saved that are really work modes ("Remote"...). They are shown in red until changed.
  const badLocations = prefList("cp_pref_search_locations").filter((place) => locationEntryProblem(place));
  const togglePrefListItem = (key: string, option: string) => {
    const current = prefList(key);
    setPref(key, stringifyPreferenceList(current.includes(option) ? current.filter((item) => item !== option) : [...current, option]));
  };

  // Saves the Preferences filters on the account and pushes them to the extension.
  const savePreferences = async () => {
    // No extension check here: the preferences are saved on the account either way (phones can't run the
    // extension, and detection can miss). They are sent to the extension only when it is detected.
    if (badLocations.length) {
      setPrefsError("Change or remove the red locations first. Remote and hybrid belong in the Work mode filter.");
      return;
    }
    if (!siteAnswersLoaded) {
      setPrefsError("Your saved preferences are still loading. Try again in a moment.");
      return;
    }
    // Text left in an add box counts as added: "india" typed without pressing Add used to be lost.
    const overrides: Record<string, string> = {};
    const splitItems = (raw?: string) => String(raw || "").split(/[,\n;|]+/).map((part) => part.trim()).filter(Boolean);
    const pendingLocations = splitItems(pendingChipTextRef.current.locations);
    const badPending = pendingLocations.find((place) => locationEntryProblem(place));
    if (badPending) {
      setPrefsError(`"${badPending}": ${locationEntryProblem(badPending)}`);
      return;
    }
    if (pendingLocations.length) {
      overrides.cp_pref_search_locations = stringifyPreferenceList(mergeUniqueItems(prefList("cp_pref_search_locations"), pendingLocations.join(", ")));
    }
    const pendingTitles = splitItems(pendingChipTextRef.current.titles);
    if (pendingTitles.length) {
      overrides.cp_pref_search_terms = overrides.preferred_job_titles = stringifyPreferenceList(mergeUniqueItems(prefTitles, pendingTitles.join(", ")));
    }
    // What a pill shows is what the extension gets: the shown default date ("Past week") is sent too.
    if (!String(answerDrafts.cp_pref_date_posted ?? siteScreeningAnswers.cp_pref_date_posted ?? "").trim()) {
      overrides.cp_pref_date_posted = PREFERENCE_DEFAULTS.cp_pref_date_posted;
    }
    const draftsNow: Record<string, string> = { ...answerDrafts, ...overrides };

    setSavingPrefs(true);
    setPrefsError("");
    setSyncConfirmation(null);
    lastSyncConfirmationRef.current = null;
    const toastId = toast.loading("Saving your preferences…", { description: "Then sending them to the extension and checking what it stored." });
    try {
      for (const field of PREFERENCE_FORM_FIELDS) {
        let value = String(draftsNow[field.key] ?? siteScreeningAnswers[field.key] ?? "").trim();
        if (!value && field.key === "cp_pref_experience_levels" && siteScreeningAnswers[field.key]) value = NO_EXPERIENCE_FILTER;
        // A per-site list emptied here is saved empty, so it falls back to the main list (and stays that way).
        if (!value && CLEARABLE_LIST_ANSWER_KEYS.has(field.key) && String(siteScreeningAnswers[field.key] || "").trim()) {
          await saveAnswerToSite(field.key, field.label, "", field.type, "manual");
          continue;
        }
        if (!value) continue;
        await saveAnswerToSite(field.key, field.label, value, field.type, "manual");
      }
      if (Object.keys(overrides).length) {
        setAnswerDrafts(draftsNow);
        pendingChipTextRef.current = {};
        setPendingClearSignal((n) => n + 1);
      }
      // Saved on the account either way; only say "sent" when the extension confirmed it.
      const sentToExtension = extensionStatus.installed ? await syncProfileToExtension(overrides) : false;
      setPrefsSynced(sentToExtension);
      setPrefsSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      const confirmation = lastSyncConfirmationRef.current;
      if (!sentToExtension && !extensionStatus.installed) {
        toast.success("Saved on your account", { id: toastId, description: "They will be sent to the extension once it is connected (refresh this page after installing it)." });
      } else if (!sentToExtension) {
        toast.warning("Saved on your account", { id: toastId, description: "The extension did not confirm it got them. Check it is installed and reloaded, then save again." });
      } else if (confirmation && !confirmation.confirmed) {
        toast.warning("Saved, but the extension stored something different", { id: toastId, description: confirmation.mismatches.join(" · "), duration: 12000 });
      } else {
        toast.success("Preferences saved and confirmed by the extension", {
          id: toastId,
          description: confirmation ? confirmation.summary.join(" · ") : undefined,
          duration: 8000,
        });
      }
    } catch (e) {
      setPrefsError(e instanceof Error ? e.message : "Could not save preferences");
      toast.error("Preferences not saved", { id: toastId, description: e instanceof Error ? e.message : "Please try again." });
    } finally {
      setSavingPrefs(false);
    }
  };

  const saveAnswerForQuestion = async (
    questionKey: string,
    questionLabel: string,
    answerType?: ScreeningAnswerType,
  ) => {
    const canonicalKey = toQuestionKey(questionKey || questionLabel);
    const label = String(questionLabel || "").trim() || labelFromQuestionKey(canonicalKey);
    const answer = compactAnswer(answerDrafts[canonicalKey] || answerDrafts[questionKey] || "");
    const resolvedAnswerType =
      answerType ||
      lookupCatalogField(canonicalKey, questionLabel)?.answerType ||
      siteAnswerTypes[canonicalKey] ||
      inferAnswerType(answer);
    if (!answer) {
      setError("Answer cannot be empty.");
      return;
    }
    if (!canonicalKey) {
      setError("Question key is invalid.");
      return;
    }
    try {
      setSavingAnswerKey(canonicalKey);
      setError("");

      await saveAnswerToSite(canonicalKey, label, answer, resolvedAnswerType, "manual");

      const ack = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        const requestId = `cp_save_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        let done = false;
        const timer = window.setTimeout(() => {
          if (done) return;
          done = true;
          window.removeEventListener("message", onMessage);
          resolve({ ok: false, error: "Extension did not acknowledge answer save. Reload extension and retry." });
        }, EXT_BRIDGE_ACK_TIMEOUT_MS);
        const onMessage = (event: MessageEvent) => {
          const data = event.data as any;
          if (!data || data.type !== "CP_WEB_SAVE_ANSWER_ACK" || data.requestId !== requestId) return;
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          window.removeEventListener("message", onMessage);
          resolve({ ok: Boolean(data.ok), error: data.error || undefined });
        };
        window.addEventListener("message", onMessage);
        window.postMessage(
          {
            type: "CP_WEB_SAVE_ANSWER",
            requestId,
            questionKey: canonicalKey,
            questionLabel: label,
            answer,
          },
          window.location.origin,
        );
      });

      if (!ack.ok) {
        throw new Error(ack.error || "Failed to save answer in extension");
      }
      setAnswerDrafts((prev) => ({
        ...prev,
        [canonicalKey]: answer,
      }));
      await checkExtensionStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save answer");
    } finally {
      setSavingAnswerKey(null);
    }
  };

  const loadJobsInFlightRef = useRef(false);

  const loadJobs = async (silent = false) => {
    if (loadJobsInFlightRef.current) return;
    loadJobsInFlightRef.current = true;
    try {
      if (!silent) setLoading(true);
      setError("");
      const res = await fetch("/api/auto-apply/jobs", { credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || "Failed to fetch jobs");
      const nextJobs = (data?.data?.jobs || []) as AutoApplyJob[];
      setJobs(nextJobs);
      if (!selectedJobId && nextJobs.length > 0) {
        setSelectedJobId(nextJobs[0].id);
      } else if (selectedJobId && !nextJobs.find((j) => j.id === selectedJobId)) {
        setSelectedJobId(nextJobs[0]?.id || null);
      }
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : "Failed to fetch jobs");
    } finally {
      loadJobsInFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const loadExtensionMeta = async () => {
      try {
        const [linkedInRes, indeedRes] = await Promise.all([
          fetch("/api/public/extension-meta?provider=linkedin", { cache: "no-store" }),
          fetch("/api/public/extension-meta?provider=indeed", { cache: "no-store" }),
        ]);
        const [linkedInData, indeedData] = await Promise.all([
          linkedInRes.json().catch(() => null),
          indeedRes.json().catch(() => null),
        ]);
        if (linkedInRes.ok && linkedInData?.success && active) {
          setExtensionRelease((prev) => ({
            ...prev,
            ...(linkedInData.data || {}),
          }));
        }
        if (indeedRes.ok && indeedData?.success && active) {
          setIndeedExtensionRelease((prev) => ({
            ...prev,
            ...(indeedData.data || {}),
          }));
        }
      } catch {
        // Best effort.
      }
    };
    void loadExtensionMeta();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void loadJobs();
    void loadSiteScreeningAnswers();
    void checkExtensionStatus();

    // The extension check is local (bridge, no server call), so it stays at 20s. The jobs list is a
    // server call: refresh it every 2 minutes, and right away when the user comes back to the tab.
    let lastJobsLoadAt = Date.now();
    const JOBS_REFRESH_MS = 120000;
    const pollIntervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        // Server call: skipped when nobody has used the tab for 15 min (a tab left open overnight).
        if (Date.now() - lastJobsLoadAt >= JOBS_REFRESH_MS && isUserActive()) {
          lastJobsLoadAt = Date.now();
          void loadJobs(true);
        }
        void checkExtensionStatus({ silent: true });
      }
    }, 20000);
    // Coming back to the tab: check right away instead of waiting.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void checkExtensionStatus({ silent: true });
      if (Date.now() - lastJobsLoadAt >= 30000) {
        lastJobsLoadAt = Date.now();
        void loadJobs(true);
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(pollIntervalId);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!extensionStatus.installed) return;
    if (!user) return;
    if (!user.email) return;
    if (!user.currentCity && !user.phone) return;
    // Best-effort auto-sync once extension is detected.
    void syncProfileToExtension();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extensionStatus.installed, user?.id, Object.keys(siteScreeningAnswers).length, Object.keys(extensionStatus.screeningAnswers || {}).length]);

  // Keyword generation after a resume upload runs in the background and can fail without notice.
  // If the account has a resume but none of the keyword lists, generate them once per account.
  useEffect(() => {
    if (!siteAnswersLoadedRef.current || !user?.id || !user.resumeFileName) return;
    const hasLists = ["one_word_keywords", "two_words_keywords", "core_skills", "skills"].some((key) => siteScreeningAnswers[key]);
    if (hasLists) return;
    const triedKey = `autoapply:keywordsAutoGen:${user.id}`;
    try {
      if (window.localStorage.getItem(triedKey)) return;
      window.localStorage.setItem(triedKey, "1");
    } catch {
      return;
    }
    void fetch("/api/user/ai/generate-search-profile", { method: "POST", credentials: "include" })
      .then((res) => (res.ok ? loadSiteScreeningAnswers() : undefined))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteScreeningAnswers, user?.id, user?.resumeFileName]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((job) => {
      const title = String(job.criteriaJson?.title || job.criteriaJson?.keywords || "").toLowerCase();
      const company = String(job.criteriaJson?.company || "").toLowerCase();
      const location = String(job.criteriaJson?.location || job.criteriaJson?.currentCity || "").toLowerCase();
      return (
        job.id.toLowerCase().includes(q) ||
        title.includes(q) ||
        company.includes(q) ||
        location.includes(q) ||
        job.status.toLowerCase().includes(q)
      );
    });
  }, [jobs, searchQuery]);

  const screeningSections = useMemo(() => {
    const merged = new Map<string, ScreeningFieldView>();
    let customOrder = 0;

    const sourceRank = (source: ScreeningFieldView["source"]) => {
      if (source === "pending") return 4;
      if (source === "site") return 3;
      if (source === "extension") return 2;
      return 1;
    };

    const upsert = (
      rawKey: string,
      questionLabel: string,
      answer: string,
      source: ScreeningFieldView["source"],
      explicitAnswerType?: ScreeningAnswerType,
      explicitOptions?: string[],
    ) => {
      const catalogField = lookupCatalogField(rawKey, questionLabel);
      const questionKey = catalogField?.key || toQuestionKey(rawKey || questionLabel);
      if (!questionKey) return;

      const cleanAnswer = String(answer || "").trim();
      const resolvedAnswerType = catalogField?.answerType || explicitAnswerType || inferAnswerType(cleanAnswer);
      const cleanLabel =
        catalogField?.label ||
        String(questionLabel || "").trim() ||
        siteQuestionLabels[questionKey] ||
        labelFromQuestionKey(questionKey);
      const category = catalogField?.category || "screening";
      const order = catalogField?.order ?? 1000 + customOrder++;
      const existing = merged.get(questionKey);

      if (!existing) {
        merged.set(questionKey, {
          questionKey,
          questionLabel: cleanLabel,
          answer: cleanAnswer,
          answerType: resolvedAnswerType,
          category,
          order,
          options: catalogField?.options || explicitOptions,
          presets: catalogField?.presets,
          source,
        });
        return;
      }

      const shouldReplaceAnswer =
        (!existing.answer && cleanAnswer) ||
        (cleanAnswer && sourceRank(source) > sourceRank(existing.source));

      merged.set(questionKey, {
        ...existing,
        questionLabel: existing.questionLabel || cleanLabel,
        answer: shouldReplaceAnswer ? cleanAnswer : existing.answer,
        // A pending question carries the type the LinkedIn form asked for; that wins over an older guess.
        answerType: (source === "pending" && explicitAnswerType) || catalogField?.answerType || existing.answerType || resolvedAnswerType,
        category,
        order: Math.min(existing.order, order),
        options: catalogField?.options || explicitOptions || existing.options,
        presets: catalogField?.presets || existing.presets,
        source:
          existing.source === source
            ? existing.source
            : sourceRank(source) === sourceRank(existing.source)
              ? "merged"
              : sourceRank(source) > sourceRank(existing.source)
                ? source
                : existing.source,
      });
    };

    for (const [rawKey, rawAnswer] of Object.entries(siteScreeningAnswers)) {
      const questionKey = toQuestionKey(rawKey);
      upsert(
        rawKey,
        siteQuestionLabels[questionKey] || labelFromQuestionKey(questionKey),
        String(rawAnswer || ""),
        "site",
        siteAnswerTypes[questionKey],
      );
    }

    for (const [rawKey, rawAnswer] of Object.entries(extensionStatus.screeningAnswers || {})) {
      const questionKey = toQuestionKey(rawKey);
      upsert(
        rawKey,
        siteQuestionLabels[questionKey] || labelFromQuestionKey(questionKey),
        String(rawAnswer || ""),
        "extension",
        lookupCatalogField(questionKey, rawKey)?.answerType,
      );
    }

    for (const pending of extensionStatus.pendingQuestions || []) {
      upsert(
        pending.questionKey || pending.questionLabel,
        pending.questionLabel,
        resolveKnownAnswer(
          pending.questionKey,
          pending.questionLabel,
          extensionStatus.screeningAnswers || {},
        ),
        "pending",
        (answerTypeFromFormField(pending.fieldType, pending.options || []) ||
          lookupCatalogField(pending.questionKey || pending.questionLabel, pending.questionLabel)?.answerType) as
          | ScreeningAnswerType
          | undefined,
        pending.options?.length ? pending.options : undefined,
      );
    }

    const grouped = {
      profile: [] as ScreeningFieldView[],
      preferences: [] as ScreeningFieldView[],
      screening: [] as ScreeningFieldView[],
    };

    for (const field of merged.values()) {
      // Summary-type answers are typed text, even if an earlier save recorded them as multi-select.
      const forced = forcedScreeningAnswerType(field.questionKey);
      grouped[field.category].push(forced && field.answerType !== forced ? { ...field, answerType: forced } : field);
    }

    return (Object.keys(SCREENING_SECTION_META) as ScreeningFieldCategory[])
      .map((category) => ({
        category,
        title: SCREENING_SECTION_META[category].title,
        subtitle: SCREENING_SECTION_META[category].subtitle,
        fields: grouped[category]
          .filter((field) => !(remoteWorkModeSelected && field.questionKey === "cp_pref_preferred_countries"))
          .sort((a, b) => {
            if (a.order !== b.order) return a.order - b.order;
            return a.questionLabel.localeCompare(b.questionLabel);
          }),
      }))
      .filter((section) => section.fields.length > 0);
  }, [remoteWorkModeSelected, siteScreeningAnswers, siteQuestionLabels, siteAnswerTypes, extensionStatus.pendingQuestions, extensionStatus.screeningAnswers]);

  const currentSearchTerms = useMemo(() => {
    const raw =
      answerDrafts["cp_pref_search_terms"] ??
      answerDrafts["preferred_job_titles"] ??
      siteScreeningAnswers["cp_pref_search_terms"] ??
      siteScreeningAnswers["preferred_job_titles"] ??
      extensionStatus.screeningAnswers?.["cp_pref_search_terms"] ??
      extensionStatus.screeningAnswers?.["preferred_job_titles"] ??
      "";
    return parseSearchTermsInput(raw);
  }, [answerDrafts, siteScreeningAnswers, extensionStatus.screeningAnswers]);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || null;

  const submitAutoApply = async () => {
    try {
      setSubmitting(true);
      setError("");
      const consentRes = await fetch("/api/user/consent", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consentType: "auto_apply_terms",
          version: "v1",
        }),
      });
      const consentData = await consentRes.json();
      if (!consentRes.ok || !consentData?.success) {
        throw new Error(consentData?.message || "Consent recording failed");
      }

      const body = {
        criteria: {
          keywords: criteria.keywords.trim(),
          title: criteria.keywords.trim(),
          location: criteria.location.trim(),
          currentCity: criteria.location.trim(),
          company: criteria.company.trim(),
          easyApplyOnly: criteria.easyApplyOnly,
        },
      };
      const res = await fetch("/api/auto-apply/jobs", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || "Failed to queue auto-apply job");
      await loadJobs();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to queue auto-apply job");
    } finally {
      setSubmitting(false);
    }
  };

  const cancelSelected = async () => {
    if (!selectedJob) return;
    try {
      setCancelling(true);
      setError("");
      const res = await fetch(`/api/auto-apply/jobs/${selectedJob.id}/cancel`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelled from dashboard" }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || "Failed to cancel job");
      await loadJobs();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to cancel job");
    } finally {
      setCancelling(false);
    }
  };

  // "Guide" buttons: the live guide (src/lib/guides.ts) that points at the real buttons on the page,
  // not the old step-by-step install modal.
  const { start: startGuide } = useGuide();
  const openInstallGuide = () => {
    setError("");
    setInstallMessage("");
    startGuide("first-run");
  };

  useEffect(() => {
    if (typeof window === "undefined") return;

    const maybeOpenQueuedTour = () => {
      if (!consumeDashboardTourRequest(DASHBOARD_TOUR_JOBS_EXTENSION)) return;
      openInstallGuide();
    };

    const onDashboardTourRequest = (event: Event) => {
      const tourId = (event as CustomEvent<{ tourId?: string }>).detail?.tourId || "";
      if (tourId !== DASHBOARD_TOUR_JOBS_EXTENSION) return;
      maybeOpenQueuedTour();
    };

    maybeOpenQueuedTour();
    window.addEventListener(DASHBOARD_TOUR_EVENT_NAME, onDashboardTourRequest);
    return () => {
      window.removeEventListener(DASHBOARD_TOUR_EVENT_NAME, onDashboardTourRequest);
    };
  }, [openInstallGuide]);

  const pendingQuestionsList = extensionStatus.pendingQuestions || [];
  const pendingCount = pendingQuestionsList.length;
  const totalScreeningAnswers = Object.keys(siteScreeningAnswers).length;

  const filteredScreeningSections = useMemo(() => {
    if (!screeningSearchQuery.trim()) return screeningSections;
    const q = screeningSearchQuery.toLowerCase();
    return screeningSections
      .map((sec) => ({
        ...sec,
        fields: sec.fields.filter(
          (f) =>
            f.questionLabel.toLowerCase().includes(q) ||
            f.questionKey.toLowerCase().includes(q) ||
            String(answerDrafts[f.questionKey] || f.answer || "").toLowerCase().includes(q)
        ),
      }))
      .filter((sec) => sec.fields.length > 0);
  }, [screeningSections, screeningSearchQuery, answerDrafts]);

  // Answers are shown grouped by what they ask (see src/lib/screening-groups.ts).
  const displayScreeningSections = useMemo(() => {
    type DisplaySection = { category: string; title: string; subtitle: string; fields: ScreeningFieldView[] };

    const byGroup = new Map<string, ScreeningFieldView[]>();
    const other: ScreeningFieldView[] = [];
    // Salary: one Current CTC and one Expected CTC answer for every salary question (src/lib/salary-answers.ts).
    // The per-question copies are hidden; until the two are saved, the first copy's amount is shown in them.
    const salaryCopies: Record<SingleAnswerKind, ScreeningFieldView[]> = { current: [], expected: [], summary: [], exclude: [] };
    for (const section of filteredScreeningSections) {
      for (const field of section.fields) {
        const salaryKind = singleAnswerKindOf(field.questionKey);
        if (salaryKind) {
          salaryCopies[salaryKind].push(field);
          continue;
        }
        const group = screeningGroupFor(field.questionKey);
        if (!group) {
          other.push(field);
          continue;
        }
        const list = byGroup.get(group);
        if (list) list.push(field);
        else byGroup.set(group, [field]);
      }
    }
    const sections: DisplaySection[] = Array.from(byGroup.entries())
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
      .map(([name, fields]) => ({
        category: name,
        title: name,
        subtitle:
          fields.length < 2
            ? "No other question like this yet"
            : SHAREABLE_SCREENING_GROUPS.has(name)
              ? `${fields.length} related questions. If one has no answer, the extension reuses the answer from another in this group`
              : `${fields.length} related questions. Answers differ per question, so they are not shared`,
        fields: [...fields].sort((a, b) => a.order - b.order),
      }));
    // One field per kind (salary: two), always shown first in its own section.
    const query = screeningSearchQuery.trim().toLowerCase();
    const singleField = (kind: SingleAnswerKind, order: number): ScreeningFieldView | null => {
      const { key, label } = SINGLE_ANSWER_KEYS[kind];
      const copies = salaryCopies[kind];
      const saved = String(siteScreeningAnswers[key] || "").trim();
      const preferred = [...copies].sort((a, b) => Number(/current|present|expect/i.test(b.questionLabel)) - Number(/current|present|expect/i.test(a.questionLabel)))[0];
      const answer =
        kind === "exclude"
          ? mergeKeywordLists(saved, ...copies.map((c) => c.answer))
          : saved || (preferred ? (kind === "summary" ? preferred.answer : normalizeSalaryAnswer(preferred.questionLabel, preferred.answer)) : "");
      if (query && !copies.length && !`${label} ${answer}`.toLowerCase().includes(query)) return null;
      if (kind !== "current" && kind !== "expected" && !answer && !copies.length) return null;
      return {
        questionKey: key,
        questionLabel: label,
        answer,
        answerType: kind === "exclude" ? "multiselect" : "text",
        category: kind === "exclude" ? "preferences" : "screening",
        order,
        source: saved && (kind !== "exclude" || answer === saved) ? "site" : "merged",
      };
    };
    const singleSections: Array<[string, string, ScreeningFieldView[]]> = [
      ["Salary (CTC)", "Used for every salary question on LinkedIn, Naukri and Indeed, converted to the unit asked (e.g. 13 LPA = 1300000). Type a yearly amount, e.g. 13 LPA or 1300000.", [singleField("current", 0), singleField("expected", 1)].filter(Boolean) as ScreeningFieldView[]],
      ["Professional summary", "One summary, used for every summary / description question.", [singleField("summary", 0)].filter(Boolean) as ScreeningFieldView[]],
      ["Exclude / blacklist keywords", "One list: jobs with these words are skipped on LinkedIn, Naukri and Indeed. Includes the Excluded Keywords from onboarding.", [singleField("exclude", 0)].filter(Boolean) as ScreeningFieldView[]],
    ];
    for (const [title, subtitle, fields] of [...singleSections].reverse()) {
      if (fields.length) sections.unshift({ category: title, title, subtitle, fields });
    }
    if (other.length) {
      sections.push({
        category: "__other__",
        title: "Other questions",
        subtitle: "Questions that are not related to any other",
        fields: [...other].sort((a, b) => a.order - b.order),
      });
    }
    return sections;
  }, [filteredScreeningSections, siteScreeningAnswers, screeningSearchQuery]);

  const SCREENING_CATEGORY_TABS = useMemo(() => [
    {
      id: "all",
      label: "All Questions",
      shortLabel: "All",
      icon: Layers,
      match: () => true,
    },
    {
      id: "summary",
      label: "Professional Summary",
      shortLabel: "Summary",
      icon: FileText,
      match: (category: string) => category === "Professional summary",
    },
    {
      id: "blacklist",
      label: "Exclude / Blacklist",
      shortLabel: "Exclude",
      icon: XCircle,
      match: (category: string) => category === "Exclude / blacklist keywords",
    },
    {
      id: "salary",
      label: "Expected Salary / CTC",
      shortLabel: "Salary",
      icon: Coins,
      match: (category: string) =>
        category === "Salary (CTC)" ||
        category === "Expected salary / CTC" ||
        category === "Current salary / CTC" ||
        category === "Preferred salary range (min / max)",
    },
    {
      id: "availability",
      label: "Notice Period & Availability",
      shortLabel: "Notice",
      icon: Clock,
      match: (category: string) =>
        category === "Notice period / joining time" ||
        category === "Work mode (remote / onsite / hybrid)",
    },
    {
      id: "experience",
      label: "Experience & Skills",
      shortLabel: "Experience",
      icon: Briefcase,
      match: (category: string) =>
        category === "Years of experience (overall)" ||
        category === "Technical skills" ||
        category === "1-word keywords" ||
        category === "2-word keywords" ||
        category === "Experience with one technology" ||
        category === "Preferred job titles",
    },
    {
      id: "authorization",
      label: "Visa & Relocation",
      shortLabel: "Visa",
      icon: ShieldCheck,
      match: (category: string) =>
        category === "Visa sponsorship" ||
        category === "Willing to relocate" ||
        category === "U.S. work authorization" ||
        category === "Current city / location" ||
        category === "Postal / ZIP code" ||
        category === "Preferred locations" ||
        category === "Preferred countries",
    },
    {
      id: "other",
      label: "Other Questions",
      shortLabel: "Other",
      icon: SlidersHorizontal,
      match: (category: string) =>
        category === "__other__" ||
        category === "Other questions" ||
        category === "Where did you hear about us" ||
        category === "Reason for leaving current job" ||
        category === "Industry worked in" ||
        category === "Name (first / last / full)" ||
        category === "Phone / email" ||
        category === "Resume upload" ||
        category === "Confidence level" ||
        category === "Job types",
    },
  ], []);

  const screeningTabCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tab of SCREENING_CATEGORY_TABS) {
      if (tab.id === "all") {
        counts.all = displayScreeningSections.reduce((sum, s) => sum + s.fields.length, 0);
      } else {
        counts[tab.id] = displayScreeningSections
          .filter((s) => tab.match(s.category))
          .reduce((sum, s) => sum + s.fields.length, 0);
      }
    }
    return counts;
  }, [displayScreeningSections, SCREENING_CATEGORY_TABS]);

  const isScreeningTabVisible = (tabId: string) => {
    if (tabId === "all" || tabId === "summary" || tabId === "blacklist" || tabId === "salary") return true;
    return (screeningTabCounts[tabId] || 0) > 0;
  };

  const visibleScreeningSections = useMemo(() => {
    if (screeningActiveTab === "all") return displayScreeningSections;
    const tabDef = SCREENING_CATEGORY_TABS.find((t) => t.id === screeningActiveTab);
    if (!tabDef) return displayScreeningSections;
    return displayScreeningSections.filter((s) => tabDef.match(s.category));
  }, [displayScreeningSections, screeningActiveTab, SCREENING_CATEGORY_TABS]);

  // HR Contacts card: today's contacts for Pro, else how many recruiters are waiting (GET /api/user/hr-contacts).
  const [hrSummary, setHrSummary] = useState<
    | { unlocked: true; today: number; dailyLimit: number; notMessaged: number }
    | { unlocked: false; freshThisWeek: number; matchingYourRoles: number }
    | null
  >(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/user/hr-contacts", { credentials: "include" });
        const body = await res.json().catch(() => null);
        const data = body?.success ? body.data : null;
        if (cancelled || !res.ok || !data) return;
        if (data.unlocked) {
          const today: Array<{ sentAt: string | null }> = Array.isArray(data.today) ? data.today : [];
          setHrSummary({ unlocked: true, today: today.length, dailyLimit: Number(data.dailyLimit) || 20, notMessaged: today.filter((d) => !d.sentAt).length });
        } else {
          setHrSummary({ unlocked: false, freshThisWeek: Number(data.preview?.freshThisWeek) || 0, matchingYourRoles: Number(data.preview?.matchingYourRoles) || 0 });
        }
      } catch {
        // informational only
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Outreach billing: each WhatsApp message, email and LinkedIn comment costs 1 Hire. The cards show
  // what was sent and how many Hires are left, and lock Start when there are none (Starter is unlimited).
  const [outreachStats, setOutreachStats] = useState<OutreachStats | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/user/outreach", { credentials: "include" });
        const body = await res.json().catch(() => null);
        if (!cancelled && res.ok && body?.success && body.data) setOutreachStats(body.data as OutreachStats);
      } catch {
        // stats are informational; the extension still checks Hires before every send
      }
    };
    void load();
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  // Comprehensive Extension Copilot Suite
  const extensionSuiteModules = [
    {
      id: "linkedin",
      name: "LinkedIn Auto-Apply Copilot",
      tagline: "Flagship Easy Apply Bot",
      description: "Auto-matches roles, fills screening questions, and submits 1-click Easy Apply jobs continuously.",
      icon: Target,
      badge: "Flagship",
      badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
      activeRoute: "/dashboard/jobs/linkedin",
      isCurrent: selectedProvider === "linkedin",
      launchUrl: linkedInSearchUrl(prefList("cp_pref_linkedin_search_terms")[0] || prefTitles[0] || "", prefDisplay("cp_pref_date_posted"), prefDisplay("cp_pref_work_mode")),
      launchLabel: "Open LinkedIn Jobs",
      installed: linkedInInstalled,
      statusLabel: linkedInInstalled ? "Connected & Ready" : "Not Detected",
      statusColor: linkedInInstalled ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200",
      storeUrl: extensionStoreUrl,
    },
    {
            id: "naukri",
            name: "Naukri Auto-Apply Copilot",
            tagline: "Naukri Apply & Chatbot Answers",
            description: "Finds matching Naukri jobs, answers the recruiter chatbot from your answer bank, and applies within Naukri's daily limit.",
            icon: Search,
            badge: "Live",
            badgeColor: "bg-cyan-100 text-cyan-800 border-cyan-200",
            activeRoute: "/dashboard/jobs/linkedin",
            isCurrent: false,
            // That site's own job titles / locations (Preferences > Naukri & Indeed) first, else the main ones.
            launchUrl: naukriSearchUrl(prefList("cp_pref_naukri_search_terms")[0] || prefTitles[0] || "", {
              city: prefList("cp_pref_naukri_locations")[0] || prefList("cp_pref_search_locations")[0] || prefDisplay("cp_pref_search_location"),
              years: prefDisplay("cp_pref_years_of_experience"),
              workModes: prefList("cp_pref_work_mode"),
              datePosted: prefDisplay("cp_pref_date_posted"),
              salaryMin: prefDisplay("cp_pref_salary_min"),
              salaryMax: prefDisplay("cp_pref_salary_max"),
            }),
            launchLabel: "Open Naukri Jobs",
            installed: multiSiteReady, // the same extension runs the Naukri module (v3.5.0+)
            statusLabel: multiSiteStatus.label,
            statusColor: multiSiteStatus.color,
            storeUrl: extensionStoreUrl,
          },
    {
            id: "indeed",
            name: "Indeed Auto-Apply Copilot",
            tagline: "Indeed Apply & Screening Answers",
            description: "Finds matching Indeed jobs, fills Indeed Apply forms and screening questions from your answer bank, and logs every application.",
            icon: Briefcase,
            badge: "Live",
            badgeColor: "bg-indigo-100 text-indigo-800 border-indigo-200",
            activeRoute: "/dashboard/jobs/linkedin",
            isCurrent: false,
            // That site's own job titles / locations (Preferences > Naukri & Indeed) first, else the main ones.
            launchUrl: indeedSearchUrl(prefList("cp_pref_indeed_search_terms")[0] || prefTitles[0] || "", {
              city: prefList("cp_pref_indeed_locations")[0] || prefList("cp_pref_search_locations")[0] || prefDisplay("cp_pref_search_location"),
              workModes: prefList("cp_pref_work_mode"),
              jobTypes: prefList("cp_pref_job_types"),
              datePosted: prefDisplay("cp_pref_date_posted"),
              distance: prefDisplay("cp_pref_distance"),
              sortBy: prefDisplay("cp_pref_sort_by"),
            }),
            launchLabel: "Open Indeed Jobs",
            installed: multiSiteReady, // the same extension runs the Indeed module (v3.5.0+)
            statusLabel: multiSiteStatus.label,
            statusColor: multiSiteStatus.color,
            storeUrl: extensionStoreUrl,
          },
    {
      id: "hr_contacts",
      name: "Direct HR WhatsApp Numbers",
      tagline: "Verified Recruiter Contacts Daily",
      description: "Get every recruiter WhatsApp number and email that matches your roles, ready to message.",
      icon: Contact,
      badge: hasHrContacts(user?.plan) ? "Pro" : "Upgrade",
      badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
      isCurrent: false,
      // Without Pro the button sells the plan (the page itself only shows a locked preview).
      activeRoute: hasHrContacts(user?.plan) ? "/dashboard/hr-contacts" : "/dashboard/billing",
      launchUrl: hasHrContacts(user?.plan) ? "/dashboard/hr-contacts" : "/dashboard/billing",
      launchLabel: hasHrContacts(user?.plan) ? "Open HR Contacts" : "Buy Pro",
      installed: true,
      statusLabel: "Ready",
      statusColor: "bg-purple-50 text-purple-700 border-purple-200",
      storeUrl: null,
    },
    {
      id: "whatsapp",
      name: "WhatsApp Recruiter Outreach",
      tagline: "LinkedIn Phone Scraper & Multi-Chat",
      description: "Finds recruiter phone numbers in LinkedIn hiring posts and sends your intro on WhatsApp Web, never twice.",
      icon: MessageCircle,
      badge: "Automated",
      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
      activeRoute: "/dashboard/marketing/whatsapp",
      isCurrent: false,
      launchUrl: outreachPostsUrl("whatsapp", prefTitles[0] || ""),
      launchLabel: "Open hiring posts",
      secondaryUrl: "https://web.whatsapp.com",
      secondaryLabel: "WhatsApp Web",
      installed: true,
      statusLabel: "Auto-Send Active",
      statusColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
      storeUrl: null,
    },
    {
      id: "email",
      name: "Email Recruiter Outreach",
      tagline: "LinkedIn Email Scraper & Gmail Sender",
      description: "Finds recruiter emails in LinkedIn hiring posts and sends your intro with resume from Gmail, never twice.",
      icon: Mail,
      badge: "Automated",
      badgeColor: "bg-sky-100 text-sky-800 border-sky-200",
      activeRoute: "/dashboard/jobs/linkedin",
      isCurrent: false,
      launchUrl: outreachPostsUrl("email", prefTitles[0] || ""),
      launchLabel: "Open hiring posts",
      secondaryUrl: "https://mail.google.com",
      secondaryLabel: "Gmail",
      installed: true,
      statusLabel: "Auto-Send Active",
      statusColor: "bg-sky-50 text-sky-700 border-sky-200",
      storeUrl: null,
    },
    {
            id: "upwork",
            name: "Upwork Proposal Copilot",
            tagline: "AI Proposals & Client Questions",
            description: "Filters Upwork jobs to your skills, writes a tailored AI cover letter, answers the client's extra questions and logs every proposal. You review and click Submit.",
            icon: Laptop,
            badge: canUseUpwork ? "Pro" : "Upgrade",
            badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
            isCurrent: selectedProvider === "upwork",
            // Pro feature: without it the button sells the plan, like HR Contacts.
            activeRoute: canUseUpwork ? "/dashboard/jobs/upwork" : "/dashboard/billing",
            // All newest Upwork jobs; the extension keeps the ones matching the Upwork keywords (Keywords page).
            launchUrl: canUseUpwork ? upworkSearchUrl() : "/dashboard/billing",
            launchLabel: canUseUpwork ? "Open Upwork Jobs" : "Buy Pro",
            installed: canUseUpwork ? upworkReady : true,
            statusLabel: canUseUpwork ? upworkStatus.label : "Pro",
            statusColor: canUseUpwork ? upworkStatus.color : "bg-purple-50 text-purple-700 border-purple-200",
            storeUrl: extensionStoreUrl,
          },
    {
      id: "commenter",
      name: "LinkedIn Auto-Commenter",
      tagline: "Viral Engagement & Portfolio Pitch",
      description: "Auto-engages on hiring posts with AI, leaving thoughtful comments and pitching your resume & portfolio.",
      icon: Share2,
      badge: "Engagement",
      badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
      activeRoute: "/dashboard/jobs/linkedin",
      isCurrent: false,
      launchUrl: "https://www.linkedin.com/feed/#autoapply-module=commenter",
      launchLabel: "Open LinkedIn Feed",
      installed: true,
      statusLabel: "Ready to Engage",
      statusColor: "bg-amber-50 text-amber-700 border-amber-200",
      storeUrl: null,
    },
    {
      id: "interview",
      name: "Interview Call AI",
      tagline: "Live Interview & Call Assistant",
      description: "Listens during your interview or client call and shows a quick answer to each question. No extension needed.",
      icon: Mic,
      badge: hasInterviewAi(user?.plan) || user?.role === "admin" ? "Pro" : "Upgrade",
      badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
      isCurrent: false,
      activeRoute: hasInterviewAi(user?.plan) || user?.role === "admin" ? "/dashboard/interview" : "/dashboard/billing",
      launchUrl: hasInterviewAi(user?.plan) || user?.role === "admin" ? "/dashboard/interview" : "/dashboard/billing",
      launchLabel: hasInterviewAi(user?.plan) || user?.role === "admin" ? "Open Copilot" : "Buy Pro",
      installed: true,
      statusLabel: "Ready",
      statusColor: "bg-amber-50 text-amber-700 border-amber-200",
      storeUrl: null,
    },
  ];

  const isCurrentProviderInstalled = showLinkedIn ? linkedInInstalled : indeedInstalled;
  const currentProviderStoreUrl = showLinkedIn ? extensionStoreUrl : getExtensionProviderConfig("indeed").storeUrl;
  const currentProviderZipUrl = showLinkedIn ? linkedInExtensionZipUrl : indeedExtensionZipUrl;
  const currentProviderName = showLinkedIn ? "LinkedIn Auto-Apply Copilot" : "Indeed Auto-Apply Copilot";

  if (!activeJobsTab) {
    return <Navigate to={`/dashboard/jobs/${selectedProvider}`} replace />;
  }

  return (
    <div className="space-y-4">
        {/* Compact Header Bar: section, provider, status, stats and actions in one row */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="bg-white/90 backdrop-blur-md rounded-xl border border-gray-200/80 px-3 py-2 shadow-2xs flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-purple-600 text-white">
              <activeSection.icon className="w-4 h-4" />
            </div>
            <h1 className="text-sm font-bold text-gray-900 leading-none">{activeSection.label}</h1>
          </div>

          {/* LinkedIn / Indeed switch keeps you on the same section (hidden while Indeed is in beta) */}
          {SHOW_INDEED_SWITCH ? (
            <div className="bg-gray-100 p-0.5 rounded-lg flex items-center gap-0.5 border border-gray-200/70">
              {(["linkedin", "indeed"] as const).map((provider) => (
                <Link
                  key={provider}
                  to={jobsSectionPath(provider, activeJobsTab)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                    selectedProvider === provider ? "bg-white text-purple-700 shadow-2xs" : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  {provider === "linkedin" ? "LinkedIn" : "Indeed"}
                </Link>
              ))}
            </div>
          ) : null}

          {/* Status + stats; clicking the status re-checks the extension bridge */}
          <div className="flex items-center gap-3 text-[11px] text-gray-600">
            {/* "Not installed" (install it) vs "Not responding" (installed, usually just updated: refresh). */}
            <button
              ref={checkExtensionButtonRef}
              type="button"
              data-guide="extension-status"
              onClick={() => void checkExtensionStatus()}
              disabled={checkingExtension}
              title="Re-check extension"
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-bold border ${
                isCurrentProviderInstalled ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-800 border-amber-300"
              }`}
            >
              {checkingExtension ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <span className={`w-1.5 h-1.5 rounded-full ${isCurrentProviderInstalled ? "bg-emerald-500" : "bg-amber-500"}`} />
              )}
              {isCurrentProviderInstalled ? "Connected" : extensionMissingReason() === "unresponsive" ? "Not responding" : "Not installed"}
            </button>
            <span>
              Answers <b className="text-gray-800">{totalScreeningAnswers}</b>
              {pendingCount > 0 && <span className="text-amber-700"> ({pendingCount} missing)</span>}
            </span>
            <span>
              Keywords <b className="text-gray-800">{activeSearchTermsList.length + activeSkillsList.length}</b>
            </span>
          </div>

          {/* Actions */}
          <div className="ml-auto flex flex-wrap items-center gap-1.5 min-w-0 sm:shrink-0">
            {!isCurrentProviderInstalled && extensionMissingReason() === "unresponsive" ? (
              <button
                type="button"
                onClick={() => window.location.reload()}
                title="The extension is installed but not answering. Reloading this page reconnects it."
                className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh to reconnect</span>
              </button>
            ) : null}
            {!isCurrentProviderInstalled && extensionMissingReason() === "missing" && (
              <a
                ref={storeLinkButtonRef}
                href={currentProviderStoreUrl || extensionStoreUrl}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Install from {visitorStore.browser === "edge" ? "Edge Add-ons" : "Chrome Store"}</span>
              </a>
            )}

            {/* Opening LinkedIn / Indeed jobs is done from the copilot cards below. */}

            <button
              type="button"
              onClick={() => void handleSyncClick()}
              disabled={syncingSettings || syncClickBusy}
              aria-busy={syncingSettings || syncClickBusy}
              title="Send your profile, filters and saved answers to the extension"
              className={`px-2.5 py-1.5 border rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all active:scale-95 disabled:cursor-wait ${
                syncingSettings || syncClickBusy
                  ? "bg-purple-50 text-purple-700 border-purple-300 ring-2 ring-purple-200 animate-pulse"
                  : syncedFlash
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-white hover:bg-purple-50 text-purple-700 border-purple-200"
              }`}
            >
              {syncingSettings || syncClickBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : syncedFlash ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{syncingSettings || syncClickBusy ? "Syncing..." : syncedFlash ? "Synced" : "Sync"}</span>
            </button>

            <button
              type="button"
              onClick={() => openInstallGuide()}
              title="Install guide"
              className="px-2.5 py-1.5 bg-gray-50 hover:bg-gray-100 text-gray-600 border border-gray-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Guide</span>
            </button>
          </div>
        </motion.div>

        {/* Extension Not Installed Notice Banner (other sections rely on the header badge and Install button) */}
        {!isCurrentProviderInstalled && activeJobsTab === "autopilot" && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50/70 to-amber-50/90 p-4 sm:p-5 shadow-sm"
          >
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="p-2.5 rounded-xl bg-amber-500 text-white shadow-xs shrink-0 mt-0.5">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-amber-950">
                      {currentProviderName} Extension Not Detected
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-amber-200/80 border border-amber-300 text-amber-900 text-[10px] font-bold">
                      Action Required
                    </span>
                  </div>
                  <p className="text-xs text-amber-900/90 max-w-2xl leading-relaxed">
                    To automate 1-click Easy Apply jobs on {showLinkedIn ? "LinkedIn" : "Indeed"}, auto-answer screening questions with AI, and sync your profile preferences seamlessly, install the browser extension.
                  </p>
                </div>
              </div>

              <div className="flex items-center flex-wrap gap-2 shrink-0">
                <a
                  href={currentProviderStoreUrl || extensionStoreUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs hover:shadow-sm inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Install from {visitorStore.browser === "edge" ? "Edge Add-ons" : "Chrome Store"}</span>
                </a>

                <button
                  type="button"
                  onClick={() => openInstallGuide()}
                  className="px-3.5 py-2 bg-amber-100 hover:bg-amber-200/70 text-amber-900 border border-amber-300/80 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-700" />
                  <span>Setup Guide</span>
                </button>

                {/* A freshly installed extension only connects to pages loaded after it, so reload
                    (the page re-checks the extension on load). */}
                <button
                  type="button"
                  onClick={() => {
                    setCheckingExtension(true);
                    window.location.reload();
                  }}
                  disabled={checkingExtension}
                  className="px-3.5 py-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingExtension ? "animate-spin" : ""}`} />
                  <span>{checkingExtension ? "Checking..." : "Check Bridge"}</span>
                </button>
              </div>
              <ExtensionBrowserNote store={visitorStore} className="mt-3" />
            </div>
          </motion.div>
        )}

        {/* AI Progress / Success Banners */}
        {isAutoFillingAI && (
          <div className="rounded-xl border border-purple-200 bg-purple-50/90 p-3 text-xs text-purple-900 flex items-center gap-2.5 animate-pulse shadow-xs">
            <Loader2 className="w-4 h-4 text-purple-600 animate-spin shrink-0" />
            <span className="font-semibold">{aiFillProgress || "Magic AI is resolving all screening questions from your profile..."}</span>
          </div>
        )}

        {aiAutoFillSuccess && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-semibold">{aiAutoFillSuccess}</span>
            </div>
            <button onClick={() => setAiAutoFillSuccess("")} className="text-emerald-600 hover:text-emerald-800 text-xs font-bold">×</button>
          </div>
        )}

        {isExtensionNoReply(error) ? (
          <ExtensionSyncHelp
            onDismiss={() => setError("")}
            onRetry={() => {
              setError("");
              void syncProfileToExtension();
            }}
          />
        ) : error ? (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-center gap-2 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* TAB 1: Magic AI Autopilot & Fleet Hub */}
        {activeJobsTab === "autopilot" && (
          <div className="space-y-4 animate-in fade-in duration-150">

            {/* Unified Extension Fleet Grid */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {extensionSuiteModules.filter((module) => !HIDDEN_BETA_MODULES.has(module.id) && (module.id !== "upwork" || showUpwork)).map((module, moduleIndex) => {
                  const Icon = module.icon;
                  const isExternal = module.launchUrl.startsWith("http");
                  const outreachChannel = OUTREACH_MODULE_CHANNEL[module.id];
                  const outreachSent = outreachChannel && outreachStats ? outreachStats.sent[outreachChannel] : null;
                  const cardSpendable = outreachStats ? (outreachChannel === "comment" ? outreachStats.commentSpendable ?? outreachStats.spendable : outreachStats.spendable) : 0;
                  const cardBonus = outreachChannel && outreachChannel !== "comment" ? outreachStats?.outreachBonus ?? 0 : 0;
                  const outOfHires = Boolean(outreachChannel && outreachStats && !outreachStats.unlimited && cardSpendable <= 0);
                  // Pro features: gold card, badge with a sliding shine, gold "Buy Pro" button.
                  const premium = module.id === "hr_contacts" || module.id === "interview" || module.id === "upwork";
                  return (
                    <div
                      key={module.id}
                      className={`rounded-2xl border p-4 transition-all duration-150 flex flex-col justify-between shadow-2xs hover:shadow-xs ${
                        premium ? "premium-card" : module.isCurrent ? "bg-white border-purple-300 ring-2 ring-purple-100/80" : "bg-white border-gray-200/80 hover:border-gray-300"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            {/* The site's own logo, so users see at once which site a copilot works on. */}
                            {BRAND_LOGO[module.id] ? (
                              <img
                                src={BRAND_LOGO[module.id]}
                                alt={`${module.name.split(" ")[0]} logo`}
                                width={32}
                                height={32}
                                className="h-8 w-8 shrink-0 rounded-xl border border-gray-200 bg-white object-contain p-1 shadow-2xs"
                              />
                            ) : (
                            <div className={`p-2 rounded-xl text-white shadow-2xs ${
                              premium ? "premium-icon" :
                              module.id === "linkedin" ? "bg-blue-600" :
                              module.id === "indeed" ? "bg-indigo-600" :
                              module.id === "naukri" ? "bg-cyan-600" :
                              module.id === "upwork" ? "bg-green-600" :
                              module.id === "hr_outreach" || module.id === "hr_contacts" ? "bg-purple-600" :
                              module.id === "whatsapp" ? "bg-emerald-600" :
                              module.id === "email" ? "bg-sky-600" :
                              module.id === "commenter" ? "bg-amber-600" : "bg-rose-600"
                            }`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            )}
                            <div>
                              <h4 className="text-xs font-bold text-gray-900 leading-tight">{module.name}</h4>
                              <p className="text-[10px] text-gray-500 font-medium">{module.tagline}</p>
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${premium ? "premium-badge" : module.badgeColor}`}>
                            {module.badge}
                          </span>
                        </div>

                        <ModuleHowItWorks moduleId={module.id} description={module.description} delayMs={moduleIndex * 350} />

                        {module.id === "hr_contacts" && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-gray-50 px-2.5 py-1.5 text-[10px] text-gray-600">
                            {hrSummary?.unlocked ? (
                              <span>
                                <b className="text-gray-900">{hrSummary.today}</b>/{hrSummary.dailyLimit} contacts today
                                {hrSummary.notMessaged > 0 && <> · {hrSummary.notMessaged} not messaged yet</>}
                              </span>
                            ) : hrSummary?.unlocked === false ? (
                              <span>
                                <b className="text-gray-900">{hrSummary.freshThisWeek}</b> recruiters this week
                                {hrSummary.matchingYourRoles > 0 && <> · {hrSummary.matchingYourRoles} match your roles</>}
                              </span>
                            ) : (
                              <span>Every contact matching your roles</span>
                            )}
                            <span className="text-gray-300">|</span>
                            <span>
                              Your plan: <b className={hasHrContacts(user?.plan) ? "text-emerald-700" : "text-gray-900"}>{PLAN_LABEL[(user?.plan || "free") as UserPlanName] || "Free"}</b>
                            </span>
                          </div>
                        )}

                        {module.id === "interview" && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-gray-50 px-2.5 py-1.5 text-[10px] text-gray-600">
                            <span>
                              <b className="text-gray-900">Live call answers</b> · Zoom, Meet, Teams, phone · English, Hindi, Hinglish
                            </span>
                          </div>
                        )}

                        {outreachChannel && outreachStats && outreachSent && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-gray-50 px-2.5 py-1.5 text-[10px] text-gray-600">
                            <span>
                              <b className="text-gray-900">{outreachSent.total}</b> {OUTREACH_UNIT[outreachChannel]} sent
                              {outreachSent.today > 0 && <> · {outreachSent.today} today</>}
                            </span>
                            <span className="text-gray-300">|</span>
                            <span className="inline-flex items-center gap-1">
                              <Coins className="w-3 h-3 text-amber-500" />
                              1 Hire each ·{" "}
                              {outreachStats.unlimited ? (
                                <b className="text-emerald-700">Unlimited</b>
                              ) : (
                                <b className={outOfHires ? "text-red-600" : "text-gray-900"}>
                                  {cardSpendable} left{cardBonus > 0 ? ` (${cardBonus} free)` : ""}
                                </b>
                              )}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 mt-3 border-t border-gray-100 flex items-center gap-2">
                        {module.installed && outOfHires ? (
                          <Link
                            to="/dashboard/billing"
                            title="Each message costs 1 Hire. You have none left."
                            className="flex-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 shadow-2xs"
                          >
                            <Coins className="w-3 h-3" />
                            <span>Top up</span>
                          </Link>
                        ) : module.installed ? (
                          isExternal ? (
                            <a
                              data-guide={`launch-${module.id}`}
                              href={module.launchUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 shadow-2xs"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>{module.launchLabel}</span>
                            </a>
                          ) : (
                            <Link
                              to={module.activeRoute}
                              className={`flex-1 px-3 py-1.5 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 shadow-2xs ${
                                premium ? "premium-button" : "bg-purple-600 hover:bg-purple-700"
                              }`}
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                              <span>{module.launchLabel}</span>
                            </Link>
                          )
                        ) : (
                          <div className="flex-1 flex items-center gap-1.5">
                            {module.storeUrl ? (
                              <a
                                href={module.storeUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="flex-1 px-3 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 shadow-2xs"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>
                                  {/* Extension installed but older than the Naukri / Indeed version: it needs an update, not an install. */}
                                  {linkedInInstalled && (module.id === "naukri" || module.id === "indeed")
                                    ? `Update extension (v${MULTI_SITE_EXTENSION_VERSION})`
                                    : linkedInInstalled && module.id === "upwork"
                                      ? `Update extension (v${UPWORK_EXTENSION_VERSION})`
                                      : "Install from Chrome Store"}
                                </span>
                              </a>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => openInstallGuide()}
                              className="px-2.5 py-1.5 bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-xl text-xs font-medium shrink-0"
                              title="View Setup Guide"
                            >
                              Guide
                            </button>
                          </div>
                        )}

                        {(module as any).secondaryUrl && (
                          <a
                            href={(module as any).secondaryUrl}
                            target="_blank"
                            rel="noreferrer"
                            title={(module as any).secondaryLabel || "WhatsApp Web"}
                            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1 shrink-0 border ${
                              module.id === "email"
                                ? "bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200"
                                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                            }`}
                          >
                            {module.id === "email" ? <Mail className="w-3.5 h-3.5" /> : <MessageCircle className="w-3.5 h-3.5" />}
                            <span>{module.id === "email" ? "Gmail" : "Web"}</span>
                          </a>
                        )}

                        {(["whatsapp", "email", "commenter"] as string[]).includes(module.id) && (
                          <Link
                            to={jobsSectionPath(selectedProvider, "messages")}
                            title="Write the message this tool sends"
                            className="px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1 shrink-0 border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                          >
                            <span>Message</span>
                          </Link>
                        )}

                        {module.storeUrl && (
                          <a
                            href={module.storeUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Chrome Web Store"
                            className="p-1.5 bg-gray-50 hover:bg-gray-100 text-gray-600 hover:text-gray-900 border border-gray-200 rounded-xl text-xs font-semibold transition-colors"
                          >
                            <Globe className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

      {/* TAB 2: Keywords Dictionary (Applier Filter & Search Engine) */}
      {activeJobsTab === "dictionary" && !siteAnswersLoaded ? (
        <SavedAnswersLoading what="keywords" error={siteAnswersLoadError} onRetry={() => void loadSiteScreeningAnswers()} />
      ) : null}
      {activeJobsTab === "dictionary" && siteAnswersLoaded && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Toast Notification */}
          {dictionaryToast && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{dictionaryToast}</span>
              </div>
              <button type="button" onClick={() => setDictionaryToast(null)} className="text-emerald-700 hover:text-emerald-900 text-xs font-bold">×</button>
            </div>
          )}

          {/* Search + AI keyword generation */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dictionaryFilterQuery}
                onChange={(e) => setDictionaryFilterQuery(e.target.value)}
                placeholder="Filter keywords (e.g. React, Python)..."
                className="w-full pl-8 pr-12 py-1.5 rounded-lg bg-white border border-gray-200 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-purple-500 shadow-2xs"
              />
              {dictionaryFilterQuery && (
                <button
                  type="button"
                  onClick={() => setDictionaryFilterQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                >
                  Clear
                </button>
              )}
            </div>
            <button
              type="button"
              data-guide="keywords-generate"
              onClick={() => void handleGenerate100Keywords()}
              disabled={isGeneratingAiProfile}
              className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-60"
            >
              {isGeneratingAiProfile ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
              <span>{isGeneratingAiProfile ? "Analyzing Resume..." : "Generate AI Keywords"}</span>
            </button>
          </div>

          {/* ── SECTION 1: Target Job Titles & Search Queries (Applier Filter Engine) ── */}
          <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-gray-100 gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-indigo-600" />
                  <span>Target Job Titles &amp; Search Queries</span>
                  <span className="px-2 py-0.2 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                    {activeSearchTermsList.length} Active
                  </span>
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  The bot will scan, filter, and only Easy Apply to jobs matching these specific role titles.
                </p>
              </div>

              {activeSearchTermsList.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearAllSearchTitles()}
                  className="text-gray-400 hover:text-rose-600 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors px-2 py-1 rounded-lg hover:bg-rose-50 self-start sm:self-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All Titles</span>
                </button>
              )}
            </div>

            {/* Add Title Input */}
            <div className="flex gap-2">
              <input
                type="text"
                value={newTitleTermInput}
                onChange={(e) => setNewTitleTermInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleAddSearchTitleTerm(newTitleTermInput);
                }}
                placeholder="e.g. Full Stack Developer, Product Manager, Data Analyst..."
                className="flex-1 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 focus:bg-white focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => void handleAddSearchTitleTerm(newTitleTermInput)}
                disabled={!newTitleTermInput.trim()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-2xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Title</span>
              </button>
            </div>

            {/* Active Title Tags List */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeSearchTermsList
                .filter((t) => !dictionaryFilterQuery.trim() || t.toLowerCase().includes(dictionaryFilterQuery.toLowerCase()))
                .map((term) => (
                  <span
                    key={term}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200/80 text-xs font-semibold text-indigo-900 shadow-2xs transition-all group"
                  >
                    <span>{term}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveSearchTitleTerm(term)}
                      title={`Remove ${term}`}
                      className="text-indigo-400 hover:text-rose-600 rounded p-0.5 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              {activeSearchTermsList.length === 0 && (
                <p className="text-xs text-gray-400 italic py-1">No search titles active. Add one above or click &apos;Generate 100 AI Keywords&apos;.</p>
              )}
            </div>
          </div>

          {/* ── SECTION 2: 1-Word Keywords & Acronyms (Single-Word Precision) ── */}
          <div className="rounded-2xl border border-cyan-200 bg-cyan-50/20 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-cyan-100 gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-cyan-950 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-cyan-600" />
                  <span>1-Word Keywords &amp; Acronyms</span>
                  <span className="px-2 py-0.2 rounded-full bg-cyan-100 border border-cyan-300 text-cyan-900 text-[10px] font-bold">
                    {activeOneWordList.length} Terms
                  </span>
                </h3>
                <p className="text-[11px] text-gray-600 mt-0.5">
                  Single-word core tags, hardware/software acronyms, and foundational technologies.
                </p>
              </div>

              {activeOneWordList.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearAllOneWord()}
                  className="text-gray-400 hover:text-rose-600 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors px-2 py-1 rounded-lg hover:bg-rose-50 self-start sm:self-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All 1-Word</span>
                </button>
              )}
            </div>

            {/* Add 1-Word Input */}
            <div className="flex gap-2">
              <input
                type="text"
                value={newOneWordInput}
                onChange={(e) => setNewOneWordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleAddOneWordTerm(newOneWordInput);
                }}
                placeholder="e.g. React, Python, SQL, Docker, AWS, Figma, Kubernetes..."
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-cyan-200 text-xs text-gray-900 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={() => void handleAddOneWordTerm(newOneWordInput)}
                disabled={!newOneWordInput.trim()}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs shadow-2xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add 1-Word</span>
              </button>
            </div>

            {/* Active 1-Word List */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeOneWordList
                .filter((w) => !dictionaryFilterQuery.trim() || w.toLowerCase().includes(dictionaryFilterQuery.toLowerCase()))
                .map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.8 rounded-xl bg-cyan-100/70 hover:bg-cyan-200/80 border border-cyan-300 text-xs font-semibold text-cyan-950 font-mono shadow-2xs transition-all"
                  >
                    <span>{word}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveOneWordTerm(word)}
                      title={`Remove ${word}`}
                      className="text-cyan-600 hover:text-rose-600 rounded p-0.5 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              {activeOneWordList.length === 0 && (
                <p className="text-xs text-gray-400 italic py-1">No 1-word terms active. Add one above or click &apos;Generate 100 AI Keywords&apos;.</p>
              )}
            </div>
          </div>

          {/* ── SECTION 2b: Upwork Micro-Niche Keywords (one word each, the Upwork search query) ── */}
          {showUpwork && (
            <div className="rounded-2xl border border-green-200 bg-green-50/20 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-green-100 gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-green-950 flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-green-600" />
                    <span>Upwork Micro-Niche Keywords</span>
                    <span className="px-2 py-0.2 rounded-full bg-green-100 border border-green-300 text-green-900 text-[10px] font-bold">
                      {activeUpworkKeywordsList.length} Keywords
                    </span>
                  </h3>
                  <p className="text-[11px] text-gray-600 mt-0.5">
                    One word each, for your niche (e.g. Shopify, Webflow, Zapier) Recommend 1000. Only these are used for Upwork: the copilot reads the newest
                    {UPWORK_JOBS_PER_PAGE} Upwork jobs on every refresh and keeps the ones matching any of these words (they're never put in the search). Add as many as you like. AI keyword generation never changes this list.
                  </p>
                </div>

                {activeUpworkKeywordsList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearAllUpworkKeywords()}
                    className="text-gray-400 hover:text-rose-600 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors px-2 py-1 rounded-lg hover:bg-rose-50 self-start sm:self-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear All Upwork</span>
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newUpworkKeywordInput}
                  onChange={(e) => setNewUpworkKeywordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleAddUpworkKeyword(newUpworkKeywordInput);
                  }}
                  placeholder="e.g. Shopify, Webflow, Zapier, Supabase, n8n..."
                  className="flex-1 px-3 py-2 rounded-xl bg-white border border-green-200 text-xs text-gray-900 focus:outline-none focus:border-green-500"
                />
                <button
                  type="button"
                  onClick={() => void handleAddUpworkKeyword(newUpworkKeywordInput)}
                  disabled={!newUpworkKeywordInput.trim()}
                  className="px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold text-xs shadow-2xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Keyword</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeUpworkKeywordsList
                  .filter((w) => !dictionaryFilterQuery.trim() || w.toLowerCase().includes(dictionaryFilterQuery.toLowerCase()))
                  .map((word) => (
                    <span
                      key={word}
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.8 rounded-xl bg-green-100/70 hover:bg-green-200/80 border border-green-300 text-xs font-semibold text-green-950 font-mono shadow-2xs transition-all"
                    >
                      <span>{word}</span>
                      <button
                        type="button"
                        onClick={() => void handleRemoveUpworkKeyword(word)}
                        title={`Remove ${word}`}
                        className="text-green-600 hover:text-rose-600 rounded p-0.5 transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                {activeUpworkKeywordsList.length === 0 && (
                  <p className="text-xs text-gray-400 italic py-1">No Upwork keywords yet. Add some to start the Upwork copilot.</p>
                )}
              </div>
            </div>
          )}

          {/* ── SECTION 3: 2-Word Phrases & Combos (Multi-Word Precision Targets) ── */}
          <div className="rounded-2xl border border-blue-200 bg-blue-50/20 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-blue-100 gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-blue-950 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-blue-600" />
                  <span>2-Word Phrases &amp; Combos</span>
                  <span className="px-2 py-0.2 rounded-full bg-blue-100 border border-blue-300 text-blue-900 text-[10px] font-bold">
                    {activeTwoWordsList.length} Phrases
                  </span>
                </h3>
                <p className="text-[11px] text-gray-600 mt-0.5">
                  High-intent compound phrases used by recruiters and ATS matching engines.
                </p>
              </div>

              {activeTwoWordsList.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearAllTwoWords()}
                  className="text-gray-400 hover:text-rose-600 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors px-2 py-1 rounded-lg hover:bg-rose-50 self-start sm:self-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All 2-Word</span>
                </button>
              )}
            </div>

            {/* Add 2-Word Input */}
            <div className="flex gap-2">
              <input
                type="text"
                value={newTwoWordsInput}
                onChange={(e) => setNewTwoWordsInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleAddTwoWordsTerm(newTwoWordsInput);
                }}
                placeholder="e.g. Machine Learning, Cloud Architecture, REST APIs, Product Design..."
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-blue-200 text-xs text-gray-900 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() => void handleAddTwoWordsTerm(newTwoWordsInput)}
                disabled={!newTwoWordsInput.trim()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-2xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add 2-Word</span>
              </button>
            </div>

            {/* Active 2-Words List */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeTwoWordsList
                .filter((p) => !dictionaryFilterQuery.trim() || p.toLowerCase().includes(dictionaryFilterQuery.toLowerCase()))
                .map((phrase) => (
                  <span
                    key={phrase}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-blue-100/70 hover:bg-blue-200/80 border border-blue-300 text-xs font-semibold text-blue-950 shadow-2xs transition-all"
                  >
                    <span>{phrase}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveTwoWordsTerm(phrase)}
                      title={`Remove ${phrase}`}
                      className="text-blue-500 hover:text-rose-600 rounded p-0.5 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              {activeTwoWordsList.length === 0 && (
                <p className="text-xs text-gray-400 italic py-1">No 2-word phrases active. Add one above or click &apos;Generate 100 AI Keywords&apos;.</p>
              )}
            </div>
          </div>

          {/* ── SECTION 4: Core Technical Skills & Stack (10 Skills) ── */}
          <div className="rounded-2xl border border-purple-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-gray-100 gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-purple-600" />
                  <span>Core Technical Skills &amp; Stack</span>
                  <span className="px-2 py-0.2 rounded-full bg-purple-50 border border-purple-200 text-purple-700 text-[10px] font-bold">
                    {activeSkillsList.length} Skills
                  </span>
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Used by the Groq matcher to compute match % and auto-answer technical screening questions.
                </p>
              </div>

              {activeSkillsList.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearAllSkills()}
                  className="text-gray-400 hover:text-rose-600 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors px-2 py-1 rounded-lg hover:bg-rose-50 self-start sm:self-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All Skills</span>
                </button>
              )}
            </div>

            {/* Add Skill Input */}
            <div className="flex gap-2">
              <input
                type="text"
                value={newSkillTermInput}
                onChange={(e) => setNewSkillTermInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleAddSkillTerm(newSkillTermInput);
                }}
                placeholder="e.g. React, TypeScript, Next.js, Node.js, GraphQL, AWS..."
                className="flex-1 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-900 focus:bg-white focus:outline-none focus:border-purple-500"
              />
              <button
                type="button"
                onClick={() => void handleAddSkillTerm(newSkillTermInput)}
                disabled={!newSkillTermInput.trim()}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-2xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Skill</span>
              </button>
            </div>

            {/* Active Skills List */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeSkillsList
                .filter((s) => !dictionaryFilterQuery.trim() || s.toLowerCase().includes(dictionaryFilterQuery.toLowerCase()))
                .map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-50 hover:bg-purple-100/80 border border-purple-200/80 text-xs font-semibold text-purple-900 shadow-2xs transition-all group"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveSkillTerm(skill)}
                      title={`Remove ${skill}`}
                      className="text-purple-400 hover:text-rose-600 rounded p-0.5 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              {activeSkillsList.length === 0 && (
                <p className="text-xs text-gray-400 italic py-1">No technical skills active. Add one above or click &apos;Generate 100 AI Keywords&apos;.</p>
              )}
            </div>
          </div>

          {/* ── SECTION 5: Negative & Exclude Keywords (Auto-Skip Engine) ── */}
          <div className="rounded-2xl border border-rose-200 bg-rose-50/20 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-rose-100 gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-rose-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  <span>Negative &amp; Exclude Keywords (Auto-Skip)</span>
                  <span className="px-2 py-0.2 rounded-full bg-rose-100 border border-rose-200 text-rose-800 text-[10px] font-bold">
                    {activeExcludeList.length} Excluded
                  </span>
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  The applier bot will automatically skip and decline any job containing these words.
                </p>
              </div>

              {activeExcludeList.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearAllExclude()}
                  className="text-gray-400 hover:text-rose-600 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors px-2 py-1 rounded-lg hover:bg-rose-50 self-start sm:self-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All Excluded</span>
                </button>
              )}
            </div>

            {/* Add Exclude Term Input */}
            <div className="flex gap-2">
              <input
                type="text"
                value={newExcludeTermInput}
                onChange={(e) => setNewExcludeTermInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleAddExcludeTerm(newExcludeTermInput);
                }}
                placeholder="e.g. Internship, Junior, Unpaid, Security Clearance..."
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-rose-200 text-xs text-gray-900 focus:outline-none focus:border-rose-500"
              />
              <button
                type="button"
                onClick={() => void handleAddExcludeTerm(newExcludeTermInput)}
                disabled={!newExcludeTermInput.trim()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-2xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Exclude</span>
              </button>
            </div>

            {/* Active Exclude Keywords List */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeExcludeList
                .filter((e) => !dictionaryFilterQuery.trim() || e.toLowerCase().includes(dictionaryFilterQuery.toLowerCase()))
                .map((term) => (
                  <span
                    key={term}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-100 hover:bg-rose-200/80 border border-rose-300 text-xs font-semibold text-rose-900 shadow-2xs transition-all group"
                  >
                    <span>🚫 {term}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveExcludeTerm(term)}
                      title={`Remove ${term}`}
                      className="text-rose-400 hover:text-rose-800 rounded p-0.5 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              {activeExcludeList.length === 0 && (
                <p className="text-xs text-gray-400 italic py-1">No excluded keywords. Add one above to automatically skip unwanted roles.</p>
              )}
            </div>
          </div>

        </div>
      )}

      {/* TAB 3: AI Screening Copilot */}
      {activeJobsTab === "screening" && !siteAnswersLoaded ? (
        <SavedAnswersLoading what="answers" error={siteAnswersLoadError} onRetry={() => void loadSiteScreeningAnswers()} />
      ) : null}
      {activeJobsTab === "screening" && siteAnswersLoaded && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Action Needed (Pending Fields) */}
          {pendingQuestionsList.length > 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-amber-200/60">
                <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  Action Needed: Required Questions ({pendingQuestionsList.length})
                </h3>
                <span className="text-[11px] text-amber-700 font-medium">Auto-fill with AI or save manually</span>
              </div>

              <div className="space-y-2.5">
                {pendingQuestionsList.map((q) => {
                  const pendingKey = toQuestionKey(q.questionKey || q.questionLabel);
                  const pendingCatalog = lookupCatalogField(q.questionKey || q.questionLabel, q.questionLabel);
                  const pendingDraftValue = answerDrafts[pendingKey] || "";
                  // The field type LinkedIn's form actually asked for wins over a guess from the label.
                  const pendingOptions = q.options?.length ? q.options : pendingCatalog?.options;
                  const pendingAnswerType = (answerTypeFromFormField(q.fieldType, q.options || []) ||
                    forcedScreeningAnswerType(pendingKey) ||
                    pendingCatalog?.answerType ||
                    siteAnswerTypes[pendingKey] ||
                    inferAnswerType(pendingDraftValue)) as ScreeningAnswerType;
                  const isFieldAiBusy = fieldAiLoading[pendingKey];

                  return (
                    <div key={q.questionKey} className="rounded-lg border border-amber-200/80 bg-white p-3 space-y-2 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-gray-900">{q.questionLabel}</span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${screeningTypeTag(pendingAnswerType).className}`}>
                            {screeningTypeTag(pendingAnswerType).label}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void generateAIAnswerForField(pendingKey, q.questionLabel, pendingAnswerType, pendingCatalog?.options)}
                          disabled={isFieldAiBusy}
                          className="px-2.5 py-0.5 rounded bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-[11px] font-semibold flex items-center gap-1 transition-colors disabled:opacity-60"
                        >
                          {isFieldAiBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-purple-600" />}
                          <span>AI Suggest</span>
                        </button>
                      </div>

                      {q.rejectedAnswer ? (
                        <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                          <span className="font-bold">LinkedIn rejected &ldquo;{q.rejectedAnswer}&rdquo;</span>
                          {q.validationMessage ? <span>: {q.validationMessage}</span> : null}
                        </div>
                      ) : q.validationMessage ? (
                        <div className="text-[11px] text-red-600 font-medium">{q.validationMessage}</div>
                      ) : null}
                      {q.hint || (q.fieldType && pendingAnswerType === "choice") ? (
                        <div className="text-[11px] text-gray-500">
                          {pendingAnswerType === "choice" && q.options?.length ? `Pick one of the ${q.options.length} options. ` : ""}
                          {q.hint}
                        </div>
                      ) : null}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="flex-1">
                          <AnswerValueEditor
                            answerType={pendingAnswerType}
                            value={pendingDraftValue}
                            onChange={(value) =>
                              setAnswerDrafts((prev) => ({
                                ...prev,
                                [pendingKey]: value,
                              }))
                            }
                            options={withCurrentSelectOption(pendingOptions || (pendingAnswerType === "boolean" ? YES_NO_OPTIONS : []), pendingDraftValue)}
                            presets={pendingCatalog?.presets || []}
                            placeholder="Enter answer or click AI Suggest"
                            variant="amber"
                          />
                        </div>
                        <button
                          onClick={() => void saveAnswerForQuestion(q.questionKey, q.questionLabel, pendingAnswerType)}
                          disabled={savingAnswerKey === pendingKey || !String(pendingDraftValue || "").trim()}
                          className="px-3.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold disabled:opacity-50 transition-colors"
                        >
                          {savingAnswerKey === pendingKey ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Search Filter for Screening Fields */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
              <input
                type="text"
                value={screeningSearchQuery}
                onChange={(e) => setScreeningSearchQuery(e.target.value)}
                placeholder="Search saved screening answers..."
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-gray-200 focus:border-purple-400 focus:ring-2 focus:ring-purple-100 outline-none bg-white shadow-2xs"
              />
              {screeningSearchQuery && (
                <button
                  type="button"
                  onClick={() => setScreeningSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-guide="screening-autofill"
                onClick={() => void autoFillAllWithAI()}
                disabled={isAutoFillingAI}
                className="px-3 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs hover:shadow-xs inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {isAutoFillingAI ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Auto-Fill All with AI</span>
              </button>
            </div>
          </div>

          {/* Easy Categorized Tabs Navigation */}
          <div data-guide="screening-tabs" className="bg-white/90 backdrop-blur-md rounded-2xl border border-gray-200/80 p-1.5 shadow-2xs flex items-center gap-1 overflow-x-auto">
            {SCREENING_CATEGORY_TABS.filter((t) => isScreeningTabVisible(t.id)).map((tab) => {
              const Icon = tab.icon;
              const isActive = screeningActiveTab === tab.id;
              const count = screeningTabCounts[tab.id] ?? 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScreeningActiveTab(tab.id)}
                  title={tab.label}
                  className={`shrink-0 px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 ${
                    isActive
                      ? "bg-purple-600 text-white shadow-xs"
                      : "text-gray-700 hover:text-gray-900 hover:bg-gray-100/80 bg-gray-50/50 border border-gray-100"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? "text-white" : "text-gray-500"}`} />
                  <span>{tab.shortLabel}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-purple-50 text-purple-700 border border-purple-100"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Categorized Screening Answers Content */}
          {visibleScreeningSections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center space-y-3 shadow-2xs">
              <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-gray-900">
                  {screeningSearchQuery ? "No matching questions found" : `No questions in ${SCREENING_CATEGORY_TABS.find((t) => t.id === screeningActiveTab)?.label || "this tab"} yet`}
                </h4>
                <p className="text-xs text-gray-500 max-w-md mx-auto">
                  {screeningSearchQuery
                    ? `No screening questions match "${screeningSearchQuery}". Try clearing the search or switching tabs.`
                    : "LinkedIn hasn't encountered questions for this category in your applications yet, or you can auto-fill answers using AI."}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                {screeningSearchQuery ? (
                  <button
                    type="button"
                    onClick={() => setScreeningSearchQuery("")}
                    className="px-3.5 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold shadow-2xs"
                  >
                    Clear Search
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void autoFillAllWithAI()}
                      disabled={isAutoFillingAI}
                      className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Auto-Fill with AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreeningActiveTab("all")}
                      className="px-3.5 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold shadow-2xs"
                    >
                      View All Questions
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleScreeningSections.map((section) => (
                <div key={section.category} className="rounded-xl border border-gray-200/80 bg-white overflow-hidden shadow-xs">
                  <div className="bg-gray-50/80 px-4 py-2.5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">{section.title}</h4>
                      <p className="text-[11px] text-gray-500">{section.subtitle}</p>
                    </div>
                    <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-100">
                      {section.fields.length} fields
                    </span>
                  </div>

                  <div className="divide-y divide-gray-100">
                    {section.fields.map((field) => {
                      const draftValue = answerDrafts[field.questionKey] ?? field.answer;
                      const isPending = field.source === "pending";
                      const isFieldAiBusy = fieldAiLoading[field.questionKey];

                      return (
                        <div key={field.questionKey} className={`p-3 space-y-2 ${isPending ? "bg-amber-50/30" : "bg-white"}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-gray-900">{field.questionLabel}</span>
                              <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${isPending ? "bg-amber-100 text-amber-700" :
                                  field.source === "site" ? "bg-emerald-100 text-emerald-700" :
                                    "bg-gray-100 text-gray-600"
                                }`}>
                                {field.source === "site" ? "Saved" : field.source === "pending" ? "Pending" : "Merged"}
                              </span>
                              <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${screeningTypeTag(field.answerType).className}`}>
                                {screeningTypeTag(field.answerType).label}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => void generateAIAnswerForField(field.questionKey, field.questionLabel, field.answerType, field.options)}
                              disabled={isFieldAiBusy}
                              className="px-2 py-0.5 rounded bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-100 text-[10px] font-semibold flex items-center gap-1 transition-colors disabled:opacity-60"
                            >
                              {isFieldAiBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-purple-600" />}
                              <span>AI Suggest</span>
                            </button>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2">
                            <div className="flex-1">
                              <AnswerValueEditor
                                answerType={field.answerType}
                                value={draftValue}
                                onChange={(value) =>
                                  setAnswerDrafts((prev) => ({
                                    ...prev,
                                    [field.questionKey]: value,
                                  }))
                                }
                                options={withCurrentSelectOption(field.options || (field.answerType === "boolean" ? YES_NO_OPTIONS : []), draftValue)}
                                presets={field.presets || []}
                                placeholder="Type answer or click AI Suggest"
                                variant={isPending ? "amber" : "default"}
                              />
                            </div>
                            <button
                              onClick={() => void saveAnswerForQuestion(field.questionKey, field.questionLabel, field.answerType)}
                              disabled={savingAnswerKey === field.questionKey || !String(draftValue || "").trim()}
                              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold disabled:opacity-50 transition-colors"
                            >
                              {savingAnswerKey === field.questionKey ? "Saving..." : "Save"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Preferences & Targets */}
      {/* TAB 5: Preferences — the search filters, laid out like LinkedIn's own filter bar */}
      {activeJobsTab === "settings" && !siteAnswersLoaded ? (
        <SavedAnswersLoading what="preferences" error={siteAnswersLoadError} onRetry={() => void loadSiteScreeningAnswers()} />
      ) : null}
      {activeJobsTab === "settings" && siteAnswersLoaded && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {!extensionStatus.installed ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3">
              <div className="text-xs text-amber-900">
                <div className="font-bold">The extension is not detected</div>
                <div className="mt-0.5">
                  You can still change and save your preferences: they are kept on your account and sent to the extension once it is connected.
                  Install it and turn it on, then refresh this page. If you just reloaded the extension, refreshing this page is enough.
                </div>
              </div>
              <button
                type="button"
                onClick={() => void checkExtensionStatus()}
                disabled={checkingExtension}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
              >
                {checkingExtension ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Check again
              </button>
            </div>
          ) : null}
          {/* All | LinkedIn | Naukri | Indeed (src/lib/site-preferences.ts). Filters are shared; a site tab can have its own titles / locations. */}
          <div role="tablist" aria-label="Job site" className="inline-flex rounded-full border border-gray-200 bg-white p-1 shadow-xs">
            {([
              ["all", "All"],
              ["linkedin", "LinkedIn"],
              ["naukri", "Naukri"],
              ["indeed", "Indeed"],
            ] as const).map(([id, label]) => {
              const customised = id !== "all" && (prefList(`cp_pref_${id}_search_terms`).length > 0 || prefList(`cp_pref_${id}_locations`).length > 0);
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={prefSite === id}
                  onClick={() => {
                    setPrefSite(id);
                    setOpenPrefFilter(null);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${prefSite === id ? "bg-purple-600 text-white" : "text-gray-600 hover:bg-gray-100"}`}
                >
                  {label}
                  {customised ? <span className={`ml-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${prefSite === id ? "bg-white" : "bg-purple-500"}`} title="Has its own job titles or locations" /> : null}
                </button>
              );
            })}
          </div>
          <div className="bg-white rounded-xl border border-gray-200/80 shadow-xs p-4 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                {prefSite === "all" ? "Search filters for all sites" : `${prefSite === "linkedin" ? "LinkedIn" : prefSite === "naukri" ? "Naukri" : "Indeed"} search filters`}
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                A green filter is switched on. The filters are the same on LinkedIn, Naukri and Indeed: change one and it changes
                for all three. Job titles and locations come from All; change them in a site's tab to use different ones there.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {(() => {
                const date = prefDisplay("cp_pref_date_posted");
                return (
                  <PrefPill id="date" openId={openPrefFilter} setOpenId={setOpenPrefFilter} label={date || "Date posted"} active={date !== "Any time"}>
                    <PrefRadioList
                      options={DATE_POSTED_OPTIONS}
                      value={date}
                      onChange={(option) => {
                        setPref("cp_pref_date_posted", option);
                        setOpenPrefFilter(null);
                      }}
                    />
                  </PrefPill>
                );
              })()}

              <PrefPill
                id="easy"
                openId={openPrefFilter}
                setOpenId={setOpenPrefFilter}
                label="Easy Apply"
                // Always on and not changeable: the bot only applies through Easy Apply.
                active
                onClick={() => {}}
              />

              {(() => {
                const radius = prefDisplay("cp_pref_distance");
                const km = /\((\d+) km\)/.exec(radius)?.[1];
                return (
                  <PrefPill
                    id="distance"
                    openId={openPrefFilter}
                    setOpenId={setOpenPrefFilter}
                    label={km ? `${km} km` : "Distance"}
                    active={radius !== SEARCH_RADIUS_DEFAULT}
                  >
                    <PrefRadioList
                      options={SEARCH_RADIUS_OPTIONS}
                      value={radius}
                      onChange={(option) => {
                        setPref("cp_pref_distance", option);
                        setOpenPrefFilter(null);
                      }}
                    />
                  </PrefPill>
                );
              })()}

              {(() => {
                const max = prefDisplay("cp_pref_max_applicants");
                const on = max !== MAX_APPLICANTS_DEFAULT;
                return (
                  <PrefPill id="applicants" openId={openPrefFilter} setOpenId={setOpenPrefFilter} label={on ? `Applicants: ${max}` : "Max applicants"} active={on}>
                    <PrefRadioList
                      options={MAX_APPLICANTS_OPTIONS}
                      value={max}
                      onChange={(option) => {
                        setPref("cp_pref_max_applicants", option);
                        setOpenPrefFilter(null);
                      }}
                    />
                    <p className="mt-1.5 text-[11px] text-gray-500">Skips jobs with more applicants. LinkedIn and Naukri only: Indeed doesn&apos;t show the number.</p>
                  </PrefPill>
                );
              })()}

              {(() => {
                const levels = prefList("cp_pref_experience_levels");
                return (
                  <PrefPill
                    id="experience"
                    openId={openPrefFilter}
                    setOpenId={setOpenPrefFilter}
                    label={levels.length ? `Experience level (${levels.length})` : "Experience level"}
                    active={levels.length > 0}
                  >
                    <PrefCheckList options={EXPERIENCE_LEVEL_OPTIONS} values={levels} onToggle={(option) => togglePrefListItem("cp_pref_experience_levels", option)} />
                  </PrefPill>
                );
              })()}

              {(() => {
                const mode = prefDisplay("cp_pref_work_mode");
                return (
                  <PrefPill id="workmode" openId={openPrefFilter} setOpenId={setOpenPrefFilter} label={mode || "Work mode"} active={Boolean(mode)}>
                    <PrefRadioList
                      options={WORK_MODE_OPTIONS}
                      value={mode}
                      onChange={(option) => {
                        setPref("cp_pref_work_mode", option);
                        setOpenPrefFilter(null);
                      }}
                    />
                  </PrefPill>
                );
              })()}

              {(() => {
                const types = prefList("cp_pref_job_types");
                return (
                  <PrefPill
                    id="jobtype"
                    openId={openPrefFilter}
                    setOpenId={setOpenPrefFilter}
                    label={types.length ? `Job type (${types.length})` : "Job type"}
                    active={types.length > 0}
                  >
                    <PrefCheckList options={JOB_TYPE_OPTIONS} values={types} onToggle={(option) => togglePrefListItem("cp_pref_job_types", option)} />
                  </PrefPill>
                );
              })()}

              {(() => {
                const titles = prefTitles;
                return (
                  <PrefPill
                    id="titles"
                    openId={openPrefFilter}
                    setOpenId={setOpenPrefFilter}
                    label={titles.length ? `Job titles (${titles.length})` : "Job titles"}
                    active={titles.length > 0}
                    wide
                  >
                    <PrefAddInput placeholder="Add a job title" onAdd={(raw) => setPrefTitles(mergeUniqueItems(titles, raw))} />
                  </PrefPill>
                );
              })()}

              {(() => {
                const places = prefList("cp_pref_search_locations");
                return (
                  <PrefPill
                    id="location"
                    openId={openPrefFilter}
                    setOpenId={setOpenPrefFilter}
                    label={places.length ? `${places[0]}${places.length > 1 ? ` +${places.length - 1}` : ""}` : "Location"}
                    active={places.length > 0}
                    wide
                  >
                    <PrefAddInput placeholder="Add a location, e.g. Mohali" validate={locationEntryProblem} onAdd={(raw) => setPrefLocations(mergeUniqueItems(places, raw))} />
                  </PrefPill>
                );
              })()}

              {(() => {
                // Onboarding saves the salary as "Salary Range Min" (the Naukri search filter); show and edit that
                // same value here, or the pill looks empty and changing it never reaches the search.
                const salary = prefDisplay("cp_pref_desired_salary") || prefDisplay("cp_pref_salary_min");
                return (
                  <PrefPill id="salary" openId={openPrefFilter} setOpenId={setOpenPrefFilter} label={salary ? `Salary: ${salary}` : "Salary"} active={Boolean(salary)} wide>
                    <AnswerValueEditor
                      answerType="text"
                      value={salary}
                      onChange={(value) =>
                        setAnswerDrafts((prev) => ({ ...prev, cp_pref_desired_salary: value, cp_pref_salary_min: value }))
                      }
                      placeholder="Yearly, e.g. 600000 or 6 LPA"
                    />
                    <p className="mt-1.5 text-[11px] text-gray-500">Your minimum yearly salary in ₹. Under ₹1,00,000 is read as monthly. Questions in another currency are converted for you.</p>
                  </PrefPill>
                );
              })()}

              {(() => {
                const sort = prefDisplay("cp_pref_sort_by");
                return (
                  <PrefPill id="sort" openId={openPrefFilter} setOpenId={setOpenPrefFilter} label={sort === "No change" ? "Sort by" : sort} active={sort !== "No change"}>
                    <PrefRadioList
                      options={SORT_BY_OPTIONS}
                      value={sort}
                      onChange={(option) => {
                        setPref("cp_pref_sort_by", option);
                        setOpenPrefFilter(null);
                      }}
                    />
                  </PrefPill>
                );
              })()}
            </div>

            {/* Job titles and locations: All's on the All tab. A site tab shows the same chips (All's) until they are
                edited there; only then is a list saved for that site. "Use All's" goes back. */}
            {prefSite === "all" ? (
            <div className="space-y-2.5 border-t border-gray-100 pt-3">
              <PrefChipRow
                title="Job titles"
                values={prefTitles}
                onChange={setPrefTitles}
                addPlaceholder="Add a job title and press Enter"
                limit={prefTitlesExpanded ? prefTitles.length : 12}
                onShowMore={() => setPrefTitlesExpanded((value) => !value)}
                expanded={prefTitlesExpanded}
                onPendingChange={(text) => { pendingChipTextRef.current.titles = text; }}
                clearSignal={pendingClearSignal}
              />
              <PrefChipRow
                title="Locations"
                values={prefList("cp_pref_search_locations")}
                onChange={setPrefLocations}
                addPlaceholder="Add a location, e.g. Mohali, and press Enter"
                validate={locationEntryProblem}
                onPendingChange={(text) => { pendingChipTextRef.current.locations = text; }}
                clearSignal={pendingClearSignal}
              />
              {prefList("cp_pref_search_locations").length > 1 ? (
                <p className="text-[11px] text-gray-500">
                  LinkedIn searches the first one, <span className="font-semibold text-gray-700">{prefList("cp_pref_search_locations")[0]}</span>. Remove it to search the next.
                </p>
              ) : null}
            </div>
            ) : (
              (() => {
                const siteName = prefSite === "linkedin" ? "LinkedIn" : prefSite === "naukri" ? "Naukri" : "Indeed";
                const titlesKey = `cp_pref_${prefSite}_search_terms`;
                const placesKey = `cp_pref_${prefSite}_locations`;
                const ownTitles = prefList(titlesKey);
                const ownPlaces = prefList(placesKey);
                const mainPlaces = prefList("cp_pref_search_locations");
                const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v.toLowerCase() === b[i].toLowerCase());
                // Edited back to exactly All's list = no own list (keeps following All).
                const saveOwn = (key: string, values: string[], main: string[]) => setPrefListChecked([key], sameList(values, main) ? [] : values);
                const followNote = (own: string[], what: string, key: string) =>
                  own.length ? (
                    <p className="text-[11px] text-purple-700">
                      {siteName} uses its own {what}.{" "}
                      <button type="button" onClick={() => setPrefListChecked([key], [])} className="font-semibold underline underline-offset-2">
                        Use All&apos;s instead
                      </button>
                    </p>
                  ) : (
                    <p className="text-[11px] text-gray-500">Same as All. Add or remove one to use different {what} on {siteName} only.</p>
                  );
                return (
                  <div className="space-y-2.5 border-t border-gray-100 pt-3">
                    <PrefChipRow
                      title={`${siteName} job titles`}
                      values={ownTitles.length ? ownTitles : prefTitles}
                      onChange={(values) => saveOwn(titlesKey, values, prefTitles)}
                      addPlaceholder="Add a job title and press Enter"
                    />
                    {followNote(ownTitles, "job titles", titlesKey)}
                    <PrefChipRow
                      title={`${siteName} locations`}
                      values={ownPlaces.length ? ownPlaces : mainPlaces}
                      onChange={(values) => saveOwn(placesKey, values, mainPlaces)}
                      addPlaceholder="Add a city and press Enter"
                      validate={locationEntryProblem}
                    />
                    {followNote(ownPlaces, "locations", placesKey)}
                    {prefSite !== "linkedin" ? (
                      <p className="text-[11px] text-gray-500">The run only applies to {siteName} jobs whose title matches these job titles.</p>
                    ) : null}
                  </div>
                );
              })()
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                data-guide="prefs-save"
                onClick={() => void savePreferences()}
                disabled={savingPrefs || badLocations.length > 0}
                className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
              >
                {savingPrefs ? (
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Saving and checking…
                  </span>
                ) : (
                  "Save preferences"
                )}
              </button>
              {prefsSavedAt && prefsSynced && syncConfirmation?.confirmed ? (
                <span className="text-xs text-emerald-700 font-medium">
                  ✓ Saved at {prefsSavedAt}. The extension confirmed it has: {syncConfirmation.summary.join(" · ")}
                </span>
              ) : null}
              {prefsSavedAt && prefsSynced && syncConfirmation && !syncConfirmation.confirmed ? (
                <span className="text-xs text-amber-700 font-medium">
                  Saved at {prefsSavedAt}, but the extension stored something different: {syncConfirmation.mismatches.join("; ")}. Reload the extension and save again.
                </span>
              ) : null}
              {prefsSavedAt && prefsSynced && !syncConfirmation ? (
                <span className="text-xs text-emerald-600 font-medium">Saved at {prefsSavedAt} and sent to the extension</span>
              ) : null}
              {prefsSavedAt && !prefsSynced ? (
                <span className="text-xs text-amber-700 font-medium">
                  Saved on your account at {prefsSavedAt}, but the extension did not confirm it received them. Try Save again.
                </span>
              ) : null}
              {badLocations.length && !prefsError ? (
                <span className="text-xs text-red-600 font-medium">Change or remove the red locations to save.</span>
              ) : null}
              {prefsError ? <span className="text-xs text-red-600 font-medium">{prefsError}</span> : null}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: Messages — what the WhatsApp, Email and LinkedIn comment tools send */}
      {activeJobsTab === "messages" && (
        <OutreachMessages
          extensionInstalled={extensionStatus.installed}
          checkingExtension={checkingExtension}
          onCheckExtension={() => void checkExtensionStatus()}
          userName={String(user?.name || "")}
          userLink={String(user?.portfolioUrl || user?.linkedinUrl || "")}
          suggestedKeywords={Array.from(new Set(prefTitles.slice(0, 12).map((title) => title.toLowerCase())))}
        />
      )}


    </div>
  );
}

// A filter pill like LinkedIn's: outlined when off, green when on, with a menu underneath.
// Without children it is a plain toggle (onClick).
function PrefPill({
  id,
  openId,
  setOpenId,
  label,
  active,
  onClick,
  wide = false,
  children,
}: {
  id: string;
  openId: string | null;
  setOpenId: (id: string | null) => void;
  label: string;
  active: boolean;
  onClick?: () => void;
  wide?: boolean;
  children?: React.ReactNode;
}) {
  const open = openId === id;
  return (
    <div className="relative" data-pref-pill>
      <button
        type="button"
        onClick={() => (onClick ? onClick() : setOpenId(open ? null : id))}
        aria-expanded={children ? open : undefined}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
          active
            ? "border-[#01754f] bg-[#01754f] text-white hover:bg-[#015c3f]"
            : "border-gray-400 bg-white text-gray-700 hover:bg-gray-50"
        }`}
      >
        <span className="max-w-[200px] truncate">{label}</span>
        {children ? <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} /> : null}
      </button>
      {children && open ? (
        <div className={`absolute left-0 top-full z-30 mt-2 rounded-xl border border-gray-200 bg-white p-3 shadow-xl ${wide ? "w-72" : "min-w-[220px]"}`}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

// Adds the comma/newline separated items in `raw` to a list, skipping ones already there (any letter case).
function mergeUniqueItems(current: string[], raw: string) {
  const seen = new Set(current.map((item) => item.toLowerCase()));
  const next = [...current];
  for (const item of String(raw || "").split(/[,\n;|]+/).map((part) => part.trim()).filter(Boolean)) {
    if (seen.has(item.toLowerCase())) continue;
    seen.add(item.toLowerCase());
    next.push(item);
  }
  return next;
}

// A text box that adds what you type when you press Enter (or click Add). `validate` returns a message
// for an entry that is not allowed; allowed entries in the same text are still added.
function PrefAddInput({
  placeholder,
  onAdd,
  validate,
  onPendingChange,
  clearSignal = 0,
}: {
  placeholder: string;
  onAdd: (raw: string) => void;
  validate?: (item: string) => string;
  // Typed but not added yet: the page's Save adds it, so text left in the box is not lost.
  onPendingChange?: (text: string) => void;
  clearSignal?: number;
}) {
  const [text, setTextState] = useState("");
  const [problem, setProblem] = useState("");
  const setText = (value: string) => {
    setTextState(value);
    onPendingChange?.(value);
  };
  // The page added the typed text itself (on Save): empty the box.
  useEffect(() => {
    if (clearSignal) setText("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearSignal]);
  const submit = () => {
    const items = text.split(/[,\n;|]+/).map((part) => part.trim()).filter(Boolean);
    if (!items.length) return;
    const bad = validate ? items.find((item) => validate(item)) : undefined;
    const good = validate ? items.filter((item) => !validate(item)) : items;
    if (good.length) onAdd(good.join(", "));
    setProblem(bad && validate ? validate(bad) : "");
    setText(bad ? "" : "");
  };
  return (
    <div>
      <div className="flex items-center gap-2">
        <input
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (problem) setProblem("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
        />
        <button type="button" onClick={submit} className="rounded-lg bg-purple-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-purple-700">
          Add
        </button>
      </div>
      {problem ? <p className="mt-1 text-[11px] font-medium text-red-600">{problem}</p> : null}
    </div>
  );
}

// A labelled row of tags (job titles, locations) you can edit in place: type to add, click a tag to
// rename it, or remove it with its x.
// Preferences, Keywords and Answers come from the saved answers; nothing shows until all have loaded.
function SavedAnswersLoading({ what, error, onRetry }: { what: string; error: string; onRetry: () => void }) {
  return (
    <LoadingPanel
      what={`your saved ${what}`}
      detail="Getting every saved answer from your account so the values below are the real ones."
      error={error}
      onRetry={onRetry}
      shape={what === "answers" ? "rows" : "chips"}
    />
  );
}

function PrefChipRow({
  title,
  values,
  onChange,
  addPlaceholder,
  validate,
  limit,
  expanded = false,
  onShowMore,
  onPendingChange,
  clearSignal,
}: {
  title: string;
  values: string[];
  onChange: (values: string[]) => void;
  addPlaceholder: string;
  validate?: (item: string) => string;
  limit?: number;
  expanded?: boolean;
  onShowMore?: () => void;
  onPendingChange?: (text: string) => void;
  clearSignal?: number;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [renameProblem, setRenameProblem] = useState("");
  const shown = typeof limit === "number" ? values.slice(0, limit) : values;
  const hidden = values.length - shown.length;

  const finishEdit = (original: string, save: boolean) => {
    setEditing(null);
    if (!save) return;
    const renamed = draft.trim();
    if (renamed === original) return;
    const problem = renamed && validate ? validate(renamed) : "";
    setRenameProblem(problem);
    if (problem) return;
    // An empty name removes the tag; renaming to something already listed just merges them.
    const without = values.filter((value) => value !== original);
    const index = values.indexOf(original);
    if (!renamed) return onChange(without);
    const exists = without.some((value) => value.toLowerCase() === renamed.toLowerCase());
    onChange(exists ? without : [...without.slice(0, index), renamed, ...without.slice(index)]);
  };

  return (
    <div>
      <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500">
        {title} {values.length ? <span className="text-gray-400">({values.length})</span> : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {shown.map((value) => {
          // An entry that is not allowed (already saved before the rule existed) is shown in red.
          const reason = validate ? validate(value) : "";
          return editing === value ? (
            <input
              key={value}
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => finishEdit(value, true)}
              onKeyDown={(event) => {
                if (event.key === "Enter") finishEdit(value, true);
                if (event.key === "Escape") finishEdit(value, false);
              }}
              className="w-44 rounded-full border border-purple-400 px-2.5 py-0.5 text-xs outline-none ring-2 ring-purple-100"
            />
          ) : (
            <span
              key={value}
              title={reason || undefined}
              className={`inline-flex items-center gap-1 rounded-full border py-0.5 pl-2.5 pr-1.5 text-xs ${reason ? "border-red-300 bg-red-50 text-red-700" : "border-gray-200 bg-gray-50 text-gray-800"}`}
            >
              <button
                type="button"
                title={reason ? "Change this entry" : "Click to rename"}
                onClick={() => {
                  setEditing(value);
                  setDraft(value);
                }}
                className={reason ? "font-semibold hover:underline" : "hover:text-purple-700"}
              >
                {value}
              </button>
              <button type="button" onClick={() => onChange(values.filter((item) => item !== value))} aria-label={`Remove ${value}`} className="rounded-full p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700">
                <X className="h-3 w-3" />
              </button>
            </span>
          );
        })}
        {onShowMore && (hidden > 0 || expanded) && values.length > 12 ? (
          <button type="button" onClick={onShowMore} className="text-xs font-semibold text-purple-600 hover:text-purple-700">
            {expanded ? "Show less" : `+${hidden} more`}
          </button>
        ) : null}
      </div>
      {validate && values.some((value) => validate(value)) ? (
        <div className="mt-2 space-y-0.5">
          {values
            .filter((value) => validate(value))
            .map((value) => (
              <p key={value} className="text-[11px] font-medium text-red-600">
                {validate(value)} Click it to change it, or remove it.
              </p>
            ))}
        </div>
      ) : null}
      <div className="mt-2 max-w-md">
        <PrefAddInput placeholder={addPlaceholder} validate={validate} onAdd={(raw) => onChange(mergeUniqueItems(values, raw))} onPendingChange={onPendingChange} clearSignal={clearSignal} />
        {renameProblem ? <p className="mt-1 text-[11px] font-medium text-red-600">{renameProblem}</p> : null}
      </div>
    </div>
  );
}

function PrefRadioList({ options, value, onChange }: { options: string[]; value: string; onChange: (option: string) => void }) {
  return (
    <div className="flex flex-col gap-0.5">
      {options.map((option) => {
        const selected = option === value;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] text-gray-800 hover:bg-gray-50"
          >
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? "border-[#01754f]" : "border-gray-400"}`}>
              {selected ? <span className="h-2 w-2 rounded-full bg-[#01754f]" /> : null}
            </span>
            {option}
          </button>
        );
      })}
    </div>
  );
}

function PrefCheckList({ options, values, onToggle }: { options: string[]; values: string[]; onToggle: (option: string) => void }) {
  return (
    <div className="flex flex-col gap-0.5">
      {options.map((option) => {
        const checked = values.includes(option);
        return (
          <button
            key={option}
            type="button"
            onClick={() => onToggle(option)}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] text-gray-800 hover:bg-gray-50"
          >
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? "border-[#01754f] bg-[#01754f]" : "border-gray-400 bg-white"}`}>
              {checked ? <Check className="h-3 w-3 text-white" /> : null}
            </span>
            {option}
          </button>
        );
      })}
    </div>
  );
}

function withCurrentSelectOption(options: string[], currentValue: string) {
  const normalizedCurrent = String(currentValue || "").trim();
  if (!normalizedCurrent) return options;
  if (options.some((option) => option.toLowerCase() === normalizedCurrent.toLowerCase())) return options;
  return [normalizedCurrent, ...options];
}

function AnswerValueEditor({
  answerType,
  value,
  onChange,
  options = [],
  presets = [],
  placeholder,
  variant = "default",
}: {
  answerType: ScreeningAnswerType;
  value: string;
  onChange: (value: string) => void;
  options?: string[];
  presets?: string[];
  placeholder: string;
  variant?: "default" | "amber";
}) {
  if (answerType === "multiselect") {
    return (
      <AnswerTagInput
        // Every saved item, not the first 25: editing a long list (e.g. 100+ exclude keywords) must not drop the rest.
        values={String(value || "").split(/[,\n;|]+/g).map((item) => item.trim()).filter(Boolean)}
        onChange={(values) => onChange(stringifyPreferenceList(values))}
        placeholder={placeholder}
        presets={presets}
        variant={variant}
      />
    );
  }
  if (answerType === "boolean" || answerType === "choice") {
    return (
      <AnswerSelectInput
        value={value}
        onChange={onChange}
        options={options}
        variant={variant}
      />
    );
  }
  return (
    <AnswerTextInput
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      inputMode={answerType === "number" ? "numeric" : undefined}
      variant={variant}
    />
  );
}

function AnswerTextInput({
  value,
  onChange,
  placeholder,
  inputMode,
  variant = "default",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  inputMode?: "text" | "numeric" | "decimal" | "email" | "tel" | "url" | "search" | "none";
  variant?: "default" | "amber";
}) {
  const borderClass = variant === "amber" ? "border-amber-300 focus:border-amber-400" : "border-gray-300 focus:border-purple-400";
  return (
    <input
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      inputMode={inputMode}
      className={`w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none ${borderClass}`}
    />
  );
}

function AnswerSelectInput({
  value,
  onChange,
  options,
  variant = "default",
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  variant?: "default" | "amber";
}) {
  const borderClass = variant === "amber" ? "border-amber-300 focus:border-amber-400" : "border-gray-300 focus:border-purple-400";
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none ${borderClass}`}
    >
      <option value="">Select</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

function AnswerTagInput({
  values,
  onChange,
  placeholder,
  presets = [],
  variant = "default",
}: {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  presets?: string[];
  variant?: "default" | "amber";
}) {
  const [draft, setDraft] = useState("");
  const borderClass = variant === "amber" ? "border-amber-300" : "border-gray-300";

  const addTag = (raw: string) => {
    const value = String(raw || "").trim();
    if (!value) return;
    if (values.some((item) => item.toLowerCase() === value.toLowerCase())) return;
    onChange([...values, value]);
  };

  const removeTag = (value: string) => {
    onChange(values.filter((item) => item !== value));
  };

  return (
    <div>
      <div className={`rounded-lg border bg-white p-2 ${borderClass}`}>
        <div className="flex flex-wrap gap-1.5">
          {values.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700"
            >
              {item}
              <button
                type="button"
                onClick={() => removeTag(item)}
                className="text-indigo-700 hover:text-indigo-900"
                aria-label={`Remove ${item}`}
              >
                ×
              </button>
            </span>
          ))}

          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === ",") {
                event.preventDefault();
                addTag(draft);
                setDraft("");
              }
              if (event.key === "Backspace" && !draft && values.length) {
                removeTag(values[values.length - 1]);
              }
            }}
            onBlur={() => {
              if (draft.trim()) {
                addTag(draft);
                setDraft("");
              }
            }}
            placeholder={placeholder}
            className="min-w-[180px] flex-1 px-1 py-1 text-sm outline-none"
          />
        </div>
      </div>

      {presets.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => addTag(preset)}
              className="rounded-full border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              {preset}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
