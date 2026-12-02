// Preferences tabs: All | LinkedIn | Naukri | Indeed (Jobs.tsx, Preferences).
// "All" holds the main job titles and locations (cp_pref_search_terms / cp_pref_search_locations), used by every
// site. A site tab can set its own (cp_pref_<site>_search_terms / cp_pref_<site>_locations); empty = All's.
// The filters (date posted, work mode, salary, ...) are the same for every site.
//
// The extension reads LinkedIn's lists from searchTerms / searchLocation / filterLocations, and Naukri's / Indeed's
// from naukriSearchTerms, naukriLocations, ... (src/shared/role-match.js cpSiteSettings). So at sync time:
// LinkedIn's own lists replace the main answer keys, and Naukri / Indeed always get a resolved list (their own,
// else All's) — never LinkedIn's own.

export const SITE_PREFERENCE_SITES = ["linkedin", "naukri", "indeed"] as const;
export type PreferenceSite = (typeof SITE_PREFERENCE_SITES)[number];

export const siteTitlesKey = (site: PreferenceSite) => `cp_pref_${site}_search_terms`;
export const siteLocationsKey = (site: PreferenceSite) => `cp_pref_${site}_locations`;

const toList = (value: unknown) =>
  String(value ?? "")
    .split(/[,\n;|]+/)
    .map((item) => item.trim())
    .filter(Boolean);

/**
 * Applies the LinkedIn tab's own job titles / locations onto the main answer keys in `answers` (mutates it, so the
 * existing LinkedIn sync code picks them up) and returns Naukri's and Indeed's resolved lists for the extension.
 */
export function resolveSitePreferences(answers: Record<string, string>) {
  const mainTitles = toList(answers.cp_pref_search_terms || answers.preferred_job_titles || answers.careerpilot_preference_search_terms);
  const mainPlaces = toList(answers.cp_pref_search_locations || answers.cp_pref_search_location || answers.preferred_locations);
  const own = (key: string) => toList(answers[key]);

  const linkedinTitles = own(siteTitlesKey("linkedin"));
  const linkedinPlaces = own(siteLocationsKey("linkedin"));
  if (linkedinTitles.length) answers.cp_pref_search_terms = answers.preferred_job_titles = linkedinTitles.join(", ");
  if (linkedinPlaces.length) {
    answers.cp_pref_search_locations = linkedinPlaces.join(", ");
    answers.cp_pref_search_location = linkedinPlaces[0];
  }

  // A site without its own list: [] means "use the main settings" in the extension, which are All's, unless the
  // LinkedIn tab replaced them; then it gets All's list explicitly.
  const titlesFallback = linkedinTitles.length ? mainTitles : [];
  const placesFallback = linkedinPlaces.length ? mainPlaces : [];
  const pick = (ownList: string[], fallback: string[]) => (ownList.length ? ownList : fallback);
  return {
    naukriSearchTerms: pick(own(siteTitlesKey("naukri")), titlesFallback),
    naukriLocations: pick(own(siteLocationsKey("naukri")), placesFallback),
    indeedSearchTerms: pick(own(siteTitlesKey("indeed")), titlesFallback),
    indeedLocations: pick(own(siteLocationsKey("indeed")), placesFallback),
  };
}
