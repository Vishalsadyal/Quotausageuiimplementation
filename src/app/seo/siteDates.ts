/**
 * When the public pages' content last changed (YYYY-MM-DD). Used for the sitemap's lastmod, the WebPage
 * "dateModified" in each page's JSON-LD, and the "Last updated" line in the footer.
 *
 * Bump it whenever page content really changes. Never set a future date: Google and AI search engines treat
 * future or fake-fresh dates as manipulation and stop trusting the site's dates.
 */
export const SITE_UPDATED_AT = "2026-12-09";

/** "26 November 2026" for people. */
export function siteUpdatedLabel() {
  return new Date(`${SITE_UPDATED_AT}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
