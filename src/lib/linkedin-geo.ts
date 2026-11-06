// LinkedIn location IDs (geoId) for the places a user picks ("United kingdom" -> 101165590).
//
// LinkedIn's new job search (/jobs/search-results/) ignores ?location=<name> and has no location text box;
// only ?geoId=<id> sets the location (checked 2026-11-05). The dashboard looks the IDs up here and sends
// them to the extension with the settings sync, so the extension can put them straight in the search URL.
// The extension still has its own lookup (src/linkedin/jobs/15-search-url.js) for when this one fails,
// for example if LinkedIn refuses requests from the server's network.
//
// Source: the location autocomplete on LinkedIn's public (logged-out) job search. No login or key.

// Spellings the autocomplete doesn't match (it returns nothing for "banglore"). Keep in sync with
// GEO_NAME_ALIASES in the extension's 15-search-url.js.
const GEO_NAME_ALIASES: Record<string, string> = {
  banglore: "Bengaluru", bangalore: "Bengaluru", bengalore: "Bengaluru",
  gurgaon: "Gurugram", bombay: "Mumbai", madras: "Chennai", calcutta: "Kolkata", poona: "Pune",
  cochin: "Kochi", trivandrum: "Thiruvananthapuram", vizag: "Visakhapatnam", baroda: "Vadodara",
  mysore: "Mysuru", "delhi ncr": "Delhi", ncr: "Delhi", uk: "United Kingdom", "u.k.": "United Kingdom",
  england: "United Kingdom", usa: "United States", us: "United States", "u.s.": "United States",
  uae: "United Arab Emirates",
};

export type LinkedInGeo = { id: string; name: string };

const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

// Place IDs don't change, so a per-instance cache is enough (misses are cached too, for an hour).
const cache = new Map<string, { geo: LinkedInGeo | null; at: number }>();
const HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 60 * 60 * 1000;

async function lookupOne(name: string, signal: AbortSignal): Promise<LinkedInGeo | null> {
  const query = GEO_NAME_ALIASES[normalize(name)] || name.trim();
  const url =
    `https://www.linkedin.com/jobs-guest/api/typeaheadHits?query=${encodeURIComponent(query)}` +
    "&typeaheadType=GEO&geoTypes=POPULATED_PLACE,ADMIN_DIVISION_2,MARKET_AREA,COUNTRY_REGION";
  const res = await fetch(url, {
    signal,
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36", accept: "application/json" },
  });
  if (!res.ok) throw new Error(`LinkedIn location lookup HTTP ${res.status}`);
  const hits = (await res.json()) as Array<{ id?: string; displayName?: string }>;
  const first = Array.isArray(hits) ? hits.find((h) => /^\d+$/.test(String(h?.id || ""))) : undefined;
  return first ? { id: String(first.id), name: String(first.displayName || query) } : null;
}

/**
 * geoIds for several place names, keyed by the lowercased name as given. Places LinkedIn doesn't know
 * are left out. Never throws; gives up after timeoutMs and returns what it has.
 */
export async function lookupLinkedInGeoIds(names: string[], timeoutMs = 5000): Promise<Record<string, LinkedInGeo>> {
  const unique = [...new Set(names.map((n) => String(n || "").trim()).filter((n) => n && n.length <= 80))].slice(0, 15);
  const out: Record<string, LinkedInGeo> = {};
  const signal = AbortSignal.timeout(timeoutMs);
  await Promise.all(
    unique.map(async (name) => {
      const key = normalize(name);
      const cached = cache.get(key);
      if (cached && Date.now() - cached.at < (cached.geo ? HIT_TTL_MS : MISS_TTL_MS)) {
        if (cached.geo) out[key] = cached.geo;
        return;
      }
      try {
        const geo = await lookupOne(name, signal);
        cache.set(key, { geo, at: Date.now() });
        if (geo) out[key] = geo;
      } catch (error) {
        // Network or LinkedIn refusal: not cached, so the next sync tries again. The extension falls back.
        console.warn("LinkedIn geo lookup failed:", name, error instanceof Error ? error.message : error);
      }
    }),
  );
  return out;
}
