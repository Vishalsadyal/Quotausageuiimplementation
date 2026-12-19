import { prisma } from "src/lib/prisma";

// ── Free-plan limits, shown as progress bars in the admin header ──
// Neon (database): 100 compute-hours a month and 1 GB storage PER PROJECT; over either, the database locks
// (it did on 2026-11-29, 12-09, 12-14 and 12-18). Vercel Hobby: 1M edge requests and 1M function calls a month,
// counted for the whole team. Read from the Neon and Vercel APIs (env NEON_API_KEY, VERCEL_TOKEN), not from our
// database, so the bars still work when the database itself is locked. Limits can be changed by env for paid plans.

export type UsageMeter = {
  key: "neonCompute" | "neonStorage" | "vercelEdge" | "vercelFunctions";
  label: string;
  /** What it is, in plain words, and what happens at 100%. */
  help: string;
  /** True when the number is our estimate (Neon's free plan doesn't report compute usage). */
  estimated?: boolean;
  used: number;
  limit: number;
  unit: string;
  percent: number;
  /** Where this month's pace ends up (percent of the limit by the end of the period). */
  projectedPercent: number | null;
  /** When the limit is reached at this pace (ISO), if before the period ends. */
  runsOutAt: string | null;
  periodStart: string;
  periodEnd: string;
};

export type UsageReport = { meters: UsageMeter[]; warnings: string[]; missing: string[]; errors: string[]; checkedAt: string };

const num = (v: unknown, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const HELP: Record<UsageMeter["key"], string> = {
  neonCompute: "Hours the database is awake x its size. Free: 100 a month. At 100% Neon locks the database: login, apply and the extension stop until the 1st or an upgrade.",
  neonStorage: "Space the database uses. Free: 1 GB. At 100% new data can't be saved. Admin > Database space frees it.",
  vercelEdge: "Every page, file and API request to the site. Free: 1M a month. At 100% Vercel can pause the site.",
  vercelFunctions: "Server work: logins, applying, syncing, AI answers. Free: 1M a month. At 100% Vercel can pause the site.",
};

/** rateFrom: when counting really started (a project made mid-month), for the pace; defaults to the period start. */
function meter(key: UsageMeter["key"], label: string, used: number, limit: number, unit: string, start: Date, end: Date, rateFrom: Date = start): UsageMeter {
  const now = Date.now();
  const elapsed = Math.max(now - Math.max(start.getTime(), rateFrom.getTime()), 60 * 60 * 1000);
  const total = Math.max(end.getTime() - Math.max(start.getTime(), rateFrom.getTime()), elapsed);
  const rate = used / elapsed; // per ms
  const projected = rate * total;
  const leftMs = rate > 0 ? (limit - used) / rate : Infinity;
  const runsOut = used >= limit ? new Date(now) : leftMs < end.getTime() - now ? new Date(now + leftMs) : null;
  return {
    key,
    label,
    help: HELP[key],
    used,
    limit,
    unit,
    percent: Math.round((used / limit) * 1000) / 10,
    projectedPercent: key === "neonStorage" ? null : Math.round((projected / limit) * 100),
    runsOutAt: key === "neonStorage" ? null : runsOut ? runsOut.toISOString() : null,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
  };
}

// ── Neon ──
async function neonFetch(path: string, key: string) {
  const res = await fetch(`https://console.neon.tech/api/v2${path}`, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(`Neon API ${res.status}`);
  return res.json();
}

type NeonEndpoint = { id?: string; host?: string; autoscaling_limit_min_cu?: number; autoscaling_limit_max_cu?: number; created_at?: string };

/** The Neon project and compute behind DATABASE_URL (NEON_PROJECT_ID narrows the search). */
async function neonProject(key: string): Promise<{ id: string; endpoint: NeonEndpoint | null }> {
  const host = (() => {
    try {
      return new URL(String(process.env.DATABASE_URL || "")).hostname.replace("-pooler", "");
    } catch {
      return "";
    }
  })();
  const endpointId = host.split(".")[0];
  const ids = process.env.NEON_PROJECT_ID ? [process.env.NEON_PROJECT_ID] : ((await neonFetch("/projects?limit=100", key)).projects || []).map((p: { id: string }) => p.id);
  for (const id of ids) {
    const { endpoints = [] } = await neonFetch(`/projects/${id}/endpoints`, key);
    const endpoint = endpoints.find((e: NeonEndpoint) => e.id === endpointId || String(e.host || "").replace("-pooler", "") === host);
    if (endpoint || process.env.NEON_PROJECT_ID) return { id, endpoint: endpoint || endpoints[0] || null };
  }
  throw new Error("Neon project for DATABASE_URL not found with this API key");
}

// Share of the day the database is awake (measured 2026-12-09/14: users from ~08:00 to ~03:00 IST = ~18 h).
const AWAKE_SHARE = 0.75;

async function neonMeters(key: string, warnings: string[]): Promise<UsageMeter[]> {
  const found = await neonProject(key);
  const { project } = await neonFetch(`/projects/${found.id}`, key);
  const maxCu = Number(found.endpoint?.autoscaling_limit_max_cu || 0.25);
  if (maxCu > 0.25) {
    warnings.push(`Database size can grow to ${maxCu} CU (autoscaling): it uses the free hours up to ${Math.round(maxCu / 0.25)}x faster. Neon -> Computes -> Edit: set max 0.25 CU.`);
  }
  const start = new Date(project.consumption_period_start || new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)));
  const end = new Date(project.consumption_period_end && Date.parse(project.consumption_period_end) > Date.now() ? project.consumption_period_end : Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  // compute_time_seconds = compute size x awake time, the number Neon's free limit counts (in CU-seconds). On the free
  // plan Neon's API returns 0 for it (checked 2026-12-18), so it is estimated: hours since the month (or the project)
  // started x the share of the day the database is awake x its size.
  let cuHours = Number(project.compute_time_seconds || 0) / 3600;
  const estimated = cuHours <= 0;
  const from = new Date(Math.max(start.getTime(), Date.parse(project.created_at || "") || start.getTime()));
  if (estimated) cuHours = ((Date.now() - from.getTime()) / 3600000) * AWAKE_SHARE * maxCu;
  // Storage: the branch's logical size, what the 1 GB limit counts.
  let storageBytes = Number(project.synthetic_storage_size || 0);
  if (!storageBytes) {
    const { branches = [] } = await neonFetch(`/projects/${found.id}/branches`, key).catch(() => ({ branches: [] }));
    storageBytes = Math.max(0, ...branches.map((b: { logical_size?: number }) => Number(b.logical_size || 0)));
  }
  if (!storageBytes) {
    const rows = await prisma.$queryRawUnsafe<Array<{ bytes: bigint }>>("select pg_database_size(current_database()) as bytes").catch(() => []);
    storageBytes = Number(rows[0]?.bytes || 0);
  }
  return [
    { ...meter("neonCompute", "Database hours", Math.round(cuHours * 10) / 10, num(process.env.NEON_COMPUTE_LIMIT_HOURS, 100), "hrs", start, end, from), estimated },
    meter("neonStorage", "Database space", Math.round(storageBytes / 1048576), num(process.env.NEON_STORAGE_LIMIT_MB, 1024), "MB", start, end),
  ];
}

// ── Vercel ──
async function vercelMeters(token: string): Promise<UsageMeter[]> {
  const now = new Date();
  // Hobby resets monthly; VERCEL_USAGE_CYCLE_DAY = the day of the month it resets (default 1).
  const day = Math.min(28, num(process.env.VERCEL_USAGE_CYCLE_DAY, 1));
  let start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day));
  if (start > now) start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, day));
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, day));
  const team = String(process.env.VERCEL_TEAM_ID || "").trim();
  const params = new URLSearchParams({ type: "requests", from: start.toISOString(), to: now.toISOString() });
  if (team) params.set(team.startsWith("team_") ? "teamId" : "slug", team);
  const res = await fetch(`https://api.vercel.com/v2/usage?${params}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) throw new Error(`Vercel API ${res.status}`);
  const { data = [] } = await res.json();
  let edge = 0;
  let functions = 0;
  for (const d of data) {
    edge += Number(d.request_hit_count || 0) + Number(d.request_miss_count || 0);
    functions +=
      Number(d.function_invocation_successful_count || 0) +
      Number(d.function_invocation_error_count || 0) +
      Number(d.function_invocation_throttle_count || 0) +
      Number(d.function_invocation_timeout_count || 0);
  }
  return [
    meter("vercelEdge", "Site requests", edge, num(process.env.VERCEL_EDGE_REQUEST_LIMIT, 1_000_000), "", start, end),
    meter("vercelFunctions", "Server calls", functions, num(process.env.VERCEL_FUNCTION_CALL_LIMIT, 1_000_000), "", start, end),
  ];
}

// One answer for 10 minutes per server instance: the admin header asks on every admin page.
let cached: { at: number; report: UsageReport } | null = null;
const CACHE_MS = 10 * 60 * 1000;

export async function usageReport(fresh = false): Promise<UsageReport> {
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.report;
  const missing: string[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const meters: UsageMeter[] = [];
  const neonKey = String(process.env.NEON_API_KEY || "").trim();
  const vercelToken = String(process.env.VERCEL_TOKEN || process.env.VERCEL_API_TOKEN || "").trim();
  if (!neonKey) missing.push("NEON_API_KEY");
  if (!vercelToken) missing.push("VERCEL_TOKEN");
  const [neon, vercel] = await Promise.allSettled([neonKey ? neonMeters(neonKey, warnings) : Promise.resolve([]), vercelToken ? vercelMeters(vercelToken) : Promise.resolve([])]);
  if (neon.status === "fulfilled") meters.push(...neon.value);
  else errors.push(String(neon.reason?.message || neon.reason));
  if (vercel.status === "fulfilled") meters.push(...vercel.value);
  else errors.push(String(vercel.reason?.message || vercel.reason));
  for (const m of meters) {
    if (m.percent >= 75 || (m.projectedPercent ?? 0) >= 100) {
      const when = m.runsOutAt && m.percent < 100 ? ` At this pace it runs out ${new Date(m.runsOutAt).toUTCString().slice(5, 16)}.` : "";
      warnings.push(`${m.label} at ${Math.round(m.percent)}% of the free limit.${when}`);
    }
  }
  const report = { meters, warnings, missing, errors, checkedAt: new Date().toISOString() };
  cached = { at: Date.now(), report };
  return report;
}
