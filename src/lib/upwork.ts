// Upwork Proposal Copilot (plan: docs/upwork-applier-plan.md).
// The extension writes the proposal and fills the form; the user always clicks Submit (Upwork's bot rules).

/** Upwork is a Pro Connect feature (src/lib/plans.ts hasUpworkCopilot). Set to false to open it to every plan. */
export const UPWORK_REQUIRES_PRO_CONNECT = true;

/** Beta: the card and sidebar entry show only in browsers that opened the dashboard once with ?upwork_beta=1
 * (?upwork_beta=0 turns it off). Set to true to show Upwork to everyone. */
export const UPWORK_FOR_EVERYONE = true;
const UPWORK_BETA_KEY = "cp_upwork_beta";

export function upworkBetaEnabled() {
  if (UPWORK_FOR_EVERYONE) return true;
  if (typeof window === "undefined") return false;
  try {
    const flag = new URLSearchParams(window.location.search).get("upwork_beta");
    if (flag === "1") window.localStorage.setItem(UPWORK_BETA_KEY, "1");
    if (flag === "0") window.localStorage.removeItem(UPWORK_BETA_KEY);
    return window.localStorage.getItem(UPWORK_BETA_KEY) === "1";
  } catch {
    return false;
  }
}

/** First extension version with the Upwork module (src/upwork). */
export const UPWORK_EXTENSION_VERSION = "3.6.0";

/** Jobs per Upwork search page: the most Upwork offers (10 / 20 / 50). */
export const UPWORK_JOBS_PER_PAGE = 50;

/** The saved keyword list can be this long (about 1500+ keywords); other saved answers stop at 1000 characters. */
export const UPWORK_KEYWORDS_MAX_CHARS = 20000;

/**
 * ALL newest Upwork jobs, no keywords in the URL (the extension matches every job against the user's Upwork
 * keywords itself), 50 per page, e.g. https://www.upwork.com/nx/search/jobs/?sort=recency&per_page=50&payment_verified=1
 * The # marker tells the extension to show its Upwork panel.
 */
export function upworkSearchUrl({ paymentVerifiedOnly = true } = {}) {
  const params = new URLSearchParams({ sort: "recency", per_page: String(UPWORK_JOBS_PER_PAGE) });
  if (paymentVerifiedOnly) params.set("payment_verified", "1");
  return `https://www.upwork.com/nx/search/jobs/?${params.toString()}#autoapply-module=upwork`;
}
