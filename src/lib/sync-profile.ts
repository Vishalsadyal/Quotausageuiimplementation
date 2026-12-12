import { resolveSitePreferences } from "src/lib/site-preferences";
import { collectExtensionBridgeSnapshot } from "src/lib/extension-bridge-client";

const EXT_BRIDGE_PING_TIMEOUT_MS = 4500;
// 12s: a sleeping extension background can take several seconds to wake up and save.
const EXT_BRIDGE_ACK_TIMEOUT_MS = 12000;

type SyncUser = {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  currentCity?: string | null;
  addressLine?: string | null;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
};

type SyncResult = {
  ok: boolean;
  error?: string;
  installed?: boolean;
  confirmation?: ExtensionSyncConfirmation;
};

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
  if (normalized === "full name" || normalized === "full legal name" || normalized === "legal name") return "full_name";
  if (normalized === "first name" || normalized === "given name") return "first_name";
  if (normalized === "last name" || normalized === "family name" || normalized === "surname") return "last_name";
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
  if (normalized.includes("linkedin") && (normalized.includes("profile") || normalized.includes("url"))) return "linkedin_url";
  if (
    normalized.includes("portfolio") &&
    (normalized.includes("url") || normalized.includes("website") || normalized.includes("site") || normalized === "portfolio")
  ) {
    return "portfolio_url";
  }
  if (normalized === "current city" || normalized === "city" || normalized.includes("location city") || normalized.includes("city state")) {
    return "current_city";
  }
  if (normalized === "state" || normalized === "state region" || normalized === "region") return "state_region";
  if (normalized === "country") return "country";
  if (
    (hasWords(normalized, ["authorized", "work"]) || hasWords(normalized, ["eligible", "work"]) || hasWords(normalized, ["work", "authorization"])) &&
    (normalized.includes("united states") || normalized.includes("u s") || normalized.includes("us"))
  ) {
    return "work_authorization_us";
  }
  if (hasWords(normalized, ["visa", "sponsorship"]) || hasWords(normalized, ["require", "sponsorship"])) return "visa_sponsorship_required";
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

function pickFirstNonEmpty(answers: Record<string, string>, keys: string[]) {
  for (const key of keys) {
    const direct = String(answers[key] || "").trim();
    if (direct) return direct;
    const normalized = normalizeLabel(key);
    const viaNormalized = String((answers as any)[normalized] || "").trim();
    if (viaNormalized) return viaNormalized;
  }
  return "";
}

function splitFullName(value: string) {
  const parts = String(value || "").trim().split(/\s+/g).filter(Boolean);
  if (!parts.length) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function parseSearchTermsInput(value: string) {
  return String(value || "").split(/[,\n;|]+/g).map((item) => item.trim()).filter(Boolean).slice(0, 25);
}

function parsePreferenceListInput(value: string) {
  return String(value || "").split(/[,\n;|]+/g).map((item) => item.trim()).filter(Boolean).slice(0, 25);
}

function isRemoteLikeValue(value: string) {
  const normalized = normalizeLabel(value);
  return normalized === "remote" || normalized === "work from home" || normalized === "wfh" || normalized === "anywhere" || normalized === "worldwide";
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

function derivePhoneCountryCode(phone?: string) {
  const raw = String(phone || "").trim();
  if (!raw) return "+91";
  if (raw.startsWith("+")) {
    const m = raw.match(/^\+\d{1,3}/);
    return m ? m[0] : "+91";
  }
  return "+91";
}

function derivePhoneNumber(phone?: string) {
  const raw = String(phone || "").trim();
  if (!raw) return "";
  return raw.replace(/[^\d]/g, "");
}

// ── Confirming what the extension actually stored ──
// The extension answers a settings sync with the settings it saved (CP_SAVE_SETTINGS → { settings }), passed
// back by its dashboard bridge as the ack's `data`. These fields decide where and what a run searches, so
// they are compared with what was sent; any difference is reported instead of a plain "sent".
export type ExtensionSyncConfirmation = {
  confirmed: boolean;
  summary: string[]; // what the extension now has, e.g. "Location: United kingdom (LinkedIn ID 101165590)"
  mismatches: string[]; // e.g. "Work mode: sent Remote, extension has On-site"
};

const asList = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : String(v ?? "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean));
const sameText = (a: unknown, b: unknown) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const sameList = (a: unknown, b: unknown) => {
  const x = asList(a).map((s) => s.toLowerCase()).sort();
  const y = asList(b).map((s) => s.toLowerCase()).sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
};

export function confirmExtensionSync(sent: Record<string, unknown>, stored: Record<string, unknown> | null | undefined): ExtensionSyncConfirmation {
  if (!stored || typeof stored !== "object") {
    return { confirmed: false, summary: [], mismatches: ["The extension did not send back its settings (update the extension)."] };
  }
  const mismatches: string[] = [];
  const show = (v: unknown) => (asList(v).join(", ") || "nothing");
  const checks: Array<[label: string, key: string, kind: "text" | "list"]> = [
    ["Location", "searchLocation", "text"],
    ["Work mode", "onSite", "list"],
    ["Job titles", "searchTerms", "list"],
    ["Other locations", "filterLocations", "list"],
    ["Date posted", "datePosted", "text"],
    ["Sort", "sortBy", "text"],
    ["Experience level", "experienceLevel", "list"],
    ["Job type", "jobType", "list"],
  ];
  for (const [label, key, kind] of checks) {
    if (!(key in sent)) continue; // not part of this sync
    const same = kind === "list" ? sameList(sent[key], stored[key]) : sameText(sent[key], stored[key]);
    if (!same) mismatches.push(`${label}: sent ${show(sent[key])}, extension has ${show(stored[key])}`);
  }

  const location = String(stored.searchLocation || "").trim();
  const geoIds = (stored.searchGeoIds && typeof stored.searchGeoIds === "object" ? stored.searchGeoIds : {}) as Record<string, unknown>;
  const geoId = location ? Object.entries(geoIds).find(([k]) => sameText(k, location))?.[1] : undefined;
  const titles = asList(stored.searchTerms);
  const summary = [
    location ? `Location: ${location}${geoId ? ` (LinkedIn ID ${geoId})` : " (LinkedIn ID found when a run starts)"}` : "Location: LinkedIn's default",
    `Work mode: ${show(stored.onSite) === "nothing" ? "any" : show(stored.onSite)}`,
    `${titles.length} job title${titles.length === 1 ? "" : "s"}`,
    stored.datePosted ? `Posted: ${stored.datePosted}` : "",
    stored.sortBy ? `Sort: ${stored.sortBy}` : "",
  ].filter(Boolean);
  return { confirmed: mismatches.length === 0, summary, mismatches };
}

// Where LinkedIn searches, in order: the place the user picked, then (not for Remote) their current city,
// then the country they picked, then their own country. Remote keeps a country ("remote jobs in India"
// works; a city with Remote returns nothing). With none of these, LinkedIn's own default location stays.
export function pickSearchLocation(opts: {
  preferredSearchLocation?: string;
  preferredLocations: string[];
  remoteModeSelected: boolean;
  currentCity?: string;
  preferredCountries: string[];
  country?: string;
}): string {
  // The Locations list (Preferences page) wins over the older single "search location" answer: that one is
  // often the city from onboarding (e.g. Mohali) and would silently replace a list that says "India".
  return (
    opts.preferredLocations[0] ||
    opts.preferredSearchLocation ||
    (!opts.remoteModeSelected ? opts.currentCity || "" : "") ||
    opts.preferredCountries[0] ||
    opts.country ||
    ""
  );
}

// { "united kingdom": "101165590", ... } from /api/user/location-ids. Empty on any failure or after 6s.
export async function fetchLocationIds(names: Array<string | undefined>): Promise<Record<string, string>> {
  const clean = [...new Set(names.map((n) => String(n || "").trim()).filter((n) => n && !/^remote$/i.test(n)))];
  if (!clean.length) return {};
  try {
    const res = await fetch(`/api/user/location-ids?names=${encodeURIComponent(clean.join("|"))}`, {
      credentials: "include",
      signal: AbortSignal.timeout(6000),
    });
    const json = await res.json().catch(() => null);
    const ids = (json?.data?.ids || {}) as Record<string, { id?: string }>;
    return Object.fromEntries(Object.entries(ids).filter(([, v]) => v?.id).map(([k, v]) => [k, String(v.id)]));
  } catch {
    return {};
  }
}

export async function syncProfileToExtension(
  user: SyncUser,
  screeningAnswers: Record<string, string>,
  /** Extra extension settings, e.g. { authToken } from /team/campaign-signin (agency private window). */
  extra: Record<string, unknown> = {},
): Promise<SyncResult> {
  if (typeof window === "undefined") return { ok: false, error: "Not in browser" };

  let snapshot = await collectExtensionBridgeSnapshot({
    timeoutMs: EXT_BRIDGE_PING_TIMEOUT_MS,
    settleMs: 500,
    requestIdPrefix: "cp_overview",
  });
  if (!snapshot.installed) {
    snapshot = await collectExtensionBridgeSnapshot({
      timeoutMs: EXT_BRIDGE_PING_TIMEOUT_MS,
      settleMs: 500,
      requestIdPrefix: "cp_overview_retry",
    });
  }
  if (!snapshot.installed) {
    return { ok: false, installed: false, error: "Extension not detected. Install and open LinkedIn first." };
  }

  const mergedAnswers: Record<string, string> = { ...screeningAnswers };
  // Preferences tabs: LinkedIn's own job titles / locations go to the main keys; Naukri's / Indeed's are resolved.
  const siteLists = resolveSitePreferences(mergedAnswers);

  const preferredSearchLocation = pickFirstNonEmpty(mergedAnswers, ["cp_pref_search_location", "careerpilot_preference_search_location"]);
  const preferredSearchTermsRaw = pickFirstNonEmpty(mergedAnswers, ["cp_pref_search_terms", "preferred_job_titles", "careerpilot_preference_search_terms"]);
  const preferredSearchTerms = parseSearchTermsInput(preferredSearchTermsRaw);
  const preferredLocations = parsePreferenceListInput(
    pickFirstNonEmpty(mergedAnswers, ["cp_pref_search_locations", "cp_pref_search_location", "preferred_locations"]),
  );
  const preferredJobTypes = parsePreferenceListInput(pickFirstNonEmpty(mergedAnswers, ["cp_pref_job_types", "job_types"]));
  const preferredCountries = parsePreferenceListInput(pickFirstNonEmpty(mergedAnswers, ["cp_pref_preferred_countries", "preferred_countries"]));
  const preferredWorkMode = parsePreferenceListInput(
    pickFirstNonEmpty(mergedAnswers, ["cp_pref_work_mode", "remote_onsite_hybrid", "work_mode_preference"]),
  );
  const remoteModeSelected = preferredWorkMode.some((value) => normalizeLabel(value) === "remote");
  const preferredYearsOfExperience = pickFirstNonEmpty(mergedAnswers, [
    "cp_pref_years_of_experience",
    "careerpilot_preference_years_of_experience",
    "years_of_experience",
  ]);
  const preferredDatePosted = pickFirstNonEmpty(mergedAnswers, ["cp_pref_date_posted"]);
  const preferredExperienceLevels = parsePreferenceListInput(pickFirstNonEmpty(mergedAnswers, ["cp_pref_experience_levels"])).filter((v) => !/^any$/i.test(v));
  const preferredConfidenceLevel = pickFirstNonEmpty(mergedAnswers, ["cp_pref_confidence_level", "careerpilot_preference_confidence_level"]);
  const preferredRequireVisa = pickFirstNonEmpty(mergedAnswers, [
    "cp_pref_require_visa",
    "careerpilot_preference_need_visa_sponsorship",
    "careerpilot_preference_require_visa",
  ]);
  const preferredUsCitizenship = pickFirstNonEmpty(mergedAnswers, ["cp_pref_us_citizenship", "careerpilot_preference_us_work_authorization"]);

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
  // Empty = any company; filled = apply only at these companies.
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

  // LinkedIn location IDs for the places above, so the extension can set the location on LinkedIn's new
  // job search (which only takes ?geoId=). Best effort: on failure the extension looks them up itself.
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
    ...(preferredDatePosted ? { datePosted: preferredDatePosted } : {}),
    ...(pickFirstNonEmpty(mergedAnswers, ["cp_pref_experience_levels"]) ? { experienceLevel: preferredExperienceLevels } : {}),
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
    // Naukri / Indeed job titles and locations (their own, else the All tab's; [] = the main settings).
    ...siteLists,
    fullName,
    firstName,
    lastName,
    linkedinUrl,
    websiteUrl,
    streetAddress,
    stateRegion,
    country,
    screeningAnswers: screeningAnswersForSync,
    ...extra,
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
      resolve({ ok: Boolean(data.ok), error: data.error || undefined, stored: data.data?.settings });
    };
    window.addEventListener("message", onMessage);
    window.postMessage({ type: "CP_WEB_SYNC_SETTINGS", requestId, settings: settingsPayload }, window.location.origin);
  });

  if (!ack.ok) {
    return { ok: false, installed: true, error: ack.error || "Failed to sync settings" };
  }

  return { ok: true, installed: true, confirmation: confirmExtensionSync(settingsPayload, ack.stored) };
}
