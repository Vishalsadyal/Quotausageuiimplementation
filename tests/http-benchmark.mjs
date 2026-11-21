import assert from "node:assert/strict";

/**
 * REAL HTTP & VERCEL PREVIEW PERFORMANCE TESTING SUITE
 * 
 * Measures actual HTTP endpoints over real network/TCP connections against
 * local dev server (http://localhost:3000) or Vercel Preview (https://*.vercel.app).
 * 
 * Usage:
 *   BASE_URL=http://localhost:3000 node tests/http-benchmark.mjs
 *   BASE_URL=https://my-preview.vercel.app AUTH_TOKEN=xxx node tests/http-benchmark.mjs
 */

const BASE_URL = (process.env.BASE_URL || process.env.TARGET_URL || "http://localhost:3000").replace(/\/+$/, "");
const AUTH_TOKEN = process.env.AUTH_TOKEN || "";
const AUTH_TOKEN_B = process.env.AUTH_TOKEN_B || "";
const DRY_RUN = process.env.DRY_RUN === "true";

console.log("===================================================================");
console.log("  REAL HTTP & VERCEL PREVIEW BENCHMARK SUITE                       ");
console.log(`  Target Base URL: ${BASE_URL}                                    `);
console.log(`  Auth Configured: ${AUTH_TOKEN ? "YES (Token provided)" : "NO (Public only)"}`);
console.log("===================================================================\n");

// Helpers
function getAuthHeaders(token = AUTH_TOKEN) {
  const headers = { "Accept": "application/json" };
  if (token) {
    if (token.startsWith("cp_") || token.includes("=")) {
      headers["Cookie"] = token.includes("=") ? token : `cp_token=${token}`;
    } else {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }
  return headers;
}

function calculatePercentile(sortedArray, percentile) {
  if (sortedArray.length === 0) return 0;
  const index = Math.ceil((percentile / 100) * sortedArray.length) - 1;
  return sortedArray[Math.max(0, Math.min(index, sortedArray.length - 1))];
}

async function timedFetch(url, options = {}) {
  const start = performance.now();
  let status = 0;
  let headers = {};
  let error = null;
  let data = null;

  try {
    const res = await fetch(url, options);
    status = res.status;
    res.headers.forEach((val, key) => {
      headers[key.toLowerCase()] = val;
    });
    // Consume body to measure full network transfer
    data = await res.text().catch(() => "");
  } catch (err) {
    error = err.message || String(err);
  }

  const duration = performance.now() - start;
  return { status, duration, headers, error, data };
}

// -----------------------------------------------------------------------------
// STAGE 1: DIAGNOSTIC PROBE (SMOKE TEST)
// -----------------------------------------------------------------------------
async function runDiagnosticProbes() {
  console.log("--- STAGE 1: DIAGNOSTIC ENDPOINT PROBES ---");
  const endpoints = [
    { name: "Site Announcement", path: "/api/public/announcement", method: "GET" },
    { name: "Extension Selectors", path: "/api/public/extension-selectors", method: "GET" },
    { name: "Extension Config", path: "/api/public/extension-config", method: "GET" },
    { name: "Public Blogs List", path: "/api/public/blogs", method: "GET" },
  ];

  if (AUTH_TOKEN) {
    endpoints.push(
      { name: "User Quota (Auth)", path: "/api/user/quota", method: "GET", auth: true },
      { name: "Team Campaigns (Auth)", path: "/api/team/campaigns", method: "GET", auth: true },
    );
  } else {
    endpoints.push(
      { name: "User Quota (Unauth Probe)", path: "/api/user/quota", method: "GET", auth: false },
    );
  }

  const probeResults = [];
  for (const ep of endpoints) {
    const url = `${BASE_URL}${ep.path}`;
    const opts = {
      method: ep.method,
      headers: ep.auth ? getAuthHeaders() : { "Accept": "application/json" },
    };
    const res = await timedFetch(url, opts);
    probeResults.push({
      Endpoint: ep.name,
      Path: ep.path,
      Status: res.status || (res.error ? "ERR" : "UNKNOWN"),
      "Latency (ms)": res.duration.toFixed(2),
      "Cache-Control": (res.headers["cache-control"] || "none").slice(0, 35),
      "X-Vercel-Cache": res.headers["x-vercel-cache"] || "N/A",
      "Request-ID": (res.headers["x-request-id"] || res.headers["x-vercel-id"] || "none").slice(0, 18),
    });
  }

  console.table(probeResults);
  return probeResults;
}

// -----------------------------------------------------------------------------
// STAGE 2: CDN & EDGE CACHE VERIFICATION
// -----------------------------------------------------------------------------
async function runCdnCacheVerification() {
  console.log("\n--- STAGE 2: CDN CACHE HEADER & EDGE HIT VERIFICATION ---");
  const publicPaths = [
    "/api/public/announcement",
    "/api/public/extension-selectors",
    "/api/public/extension-config",
    "/api/public/blogs",
  ];

  const verificationResults = [];

  for (const path of publicPaths) {
    const url = `${BASE_URL}${path}`;

    // Request 1 (Initial / Potential Cold Miss)
    const req1 = await timedFetch(url);
    // Request 2 (Immediate Repeat / Potential Edge Hit)
    const req2 = await timedFetch(url);

    const cc = req2.headers["cache-control"] || "";
    const hasSMaxAge = cc.includes("s-maxage");
    const hasStaleWhileRevalidate = cc.includes("stale-while-revalidate");
    const isPublic = cc.includes("public");
    const vercelCacheHeader = req2.headers["x-vercel-cache"] || "N/A (Local)";
    const ageHeader = req2.headers["age"] || "N/A";

    const isEdgeEligible = isPublic && hasSMaxAge;

    verificationResults.push({
      Path: path,
      "Status 1": req1.status,
      "Status 2": req2.status,
      "Latency 1 (ms)": req1.duration.toFixed(2),
      "Latency 2 (ms)": req2.duration.toFixed(2),
      "Public CDN Eligible": isEdgeEligible ? "YES" : "NO",
      "s-maxage Present": hasSMaxAge ? "YES" : "NO",
      "X-Vercel-Cache (Req 2)": vercelCacheHeader,
      "Age Header (Req 2)": ageHeader,
    });
  }

  console.table(verificationResults);
}

// -----------------------------------------------------------------------------
// STAGE 3: SECURITY & PRIVATE ENDPOINT PROTECTION
// -----------------------------------------------------------------------------
async function runSecurityVerification() {
  console.log("\n--- STAGE 3: SECURITY & PRIVATE ENDPOINT ISOLATION ---");
  const privatePaths = [
    "/api/user/quota",
    "/api/team/campaigns",
    "/api/wallet",
    "/api/admin/system/health",
  ];

  const securityResults = [];

  for (const path of privatePaths) {
    const url = `${BASE_URL}${path}`;

    // Unauthenticated probe
    const unauthRes = await timedFetch(url, { headers: { "Accept": "application/json" } });
    const ccUnauth = unauthRes.headers["cache-control"] || "";

    const hasNoStore = ccUnauth.includes("no-store");
    const isProtected = unauthRes.status === 401 || unauthRes.status === 403 || unauthRes.status === 404;

    securityResults.push({
      Path: path,
      "Unauth Status": unauthRes.status,
      "Access Rejected": isProtected ? "PASS (401/403)" : (unauthRes.status === 200 ? "FAIL (Open)" : unauthRes.status),
      "Strict No-Store": hasNoStore ? "PASS (no-store)" : "FAIL",
      "Cache-Control": ccUnauth.slice(0, 40),
    });
  }

  console.table(securityResults);

  // Cross-user isolation check if two tokens provided
  if (AUTH_TOKEN && AUTH_TOKEN_B) {
    console.log("Testing cross-user isolation between User A and User B...");
    const userARes = await timedFetch(`${BASE_URL}/api/user/quota`, { headers: getAuthHeaders(AUTH_TOKEN) });
    const userBRes = await timedFetch(`${BASE_URL}/api/user/quota`, { headers: getAuthHeaders(AUTH_TOKEN_B) });

    if (userARes.status === 200 && userBRes.status === 200) {
      const dataA = JSON.parse(userARes.data || "{}");
      const dataB = JSON.parse(userBRes.data || "{}");
      const differentData = JSON.stringify(dataA) !== JSON.stringify(dataB);
      console.log(`Cross-user isolation check: ${differentData ? "PASS (Distinct user datasets returned)" : "WARNING (Identical payloads)"}`);
    }
  }
}

// -----------------------------------------------------------------------------
// STAGE 4: CONTROLLED REAL HTTP LOAD BENCHMARK
// -----------------------------------------------------------------------------
async function runControlledLoadTest(concurrencyLevels = [1, 10]) {
  console.log("\n--- STAGE 4: REAL HTTP CONTROLLED LOAD BENCHMARK ---");
  console.log("Targeting: GET /api/public/extension-selectors (Cached Public Route)");
  console.log("Measuring real HTTP round-trips over network/sockets...\n");

  const testPath = "/api/public/extension-selectors";
  const url = `${BASE_URL}${testPath}`;

  const benchmarkSummary = [];

  for (const concurrency of concurrencyLevels) {
    // Keep total request count safe to prevent overwhelming target
    const totalRequests = concurrency === 1 ? 20 : concurrency * 10;
    const latencies = [];
    let successCount = 0;
    let errorCount = 0;
    let cacheHits = 0;
    let cacheMisses = 0;

    const startTime = performance.now();

    // Execute in batches of size `concurrency`
    for (let i = 0; i < totalRequests; i += concurrency) {
      const batchSize = Math.min(concurrency, totalRequests - i);
      const batch = Array.from({ length: batchSize }, async () => {
        const res = await timedFetch(url, { headers: { "Accept": "application/json" } });
        if (res.status >= 200 && res.status < 400) {
          successCount++;
        } else {
          errorCount++;
        }

        const vCache = res.headers["x-vercel-cache"];
        if (vCache === "HIT") cacheHits++;
        else if (vCache === "MISS") cacheMisses++;

        return res.duration;
      });

      const batchLatencies = await Promise.all(batch);
      latencies.push(...batchLatencies);
    }

    const totalDuration = performance.now() - startTime;
    latencies.sort((a, b) => a - b);

    const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
    const p50 = calculatePercentile(latencies, 50);
    const p95 = calculatePercentile(latencies, 95);
    const p99 = calculatePercentile(latencies, 99);
    const rps = (totalRequests / (totalDuration / 1000));
    const errorRate = ((errorCount / totalRequests) * 100).toFixed(1) + "%";

    benchmarkSummary.push({
      "Concurrency": concurrency,
      "Total Req": totalRequests,
      "Success": successCount,
      "Errors": errorCount,
      "Error Rate": errorRate,
      "RPS": rps.toFixed(1),
      "Avg (ms)": avg.toFixed(2),
      "p50 (ms)": p50.toFixed(2),
      "p95 (ms)": p95.toFixed(2),
      "p99 (ms)": p99.toFixed(2),
      "X-Vercel Hits": cacheHits,
      "X-Vercel Misses": cacheMisses,
    });
  }

  console.table(benchmarkSummary);
  return benchmarkSummary;
}

// -----------------------------------------------------------------------------
// MAIN ENTRY POINT
// -----------------------------------------------------------------------------
async function main() {
  try {
    const probes = await runDiagnosticProbes();
    const serverResponsive = probes.some((p) => p.Status === 200 || p.Status === 401);

    if (!serverResponsive) {
      console.error(`\n[FATAL] Target server at ${BASE_URL} is unreachable or not running.`);
      console.error("To test locally: start the Next.js server with 'npm run dev' or 'npm start'.");
      console.error("To test on Vercel: pass BASE_URL=https://your-preview-url.vercel.app\n");
      process.exit(1);
    }

    await runCdnCacheVerification();
    await runSecurityVerification();

    if (!DRY_RUN) {
      // Default safe low-concurrency load test (1 and 10 users)
      // 50 and 100 users can be enabled via CLI: HIGH_LOAD=true
      const concurrency = process.env.HIGH_LOAD === "true" ? [1, 10, 50, 100] : [1, 10];
      await runControlledLoadTest(concurrency);
    }

    console.log("\n===================================================================");
    console.log("  REAL HTTP BENCHMARK RUN COMPLETE                                ");
    console.log("===================================================================\n");
  } catch (error) {
    console.error("[BENCHMARK ERROR]", error);
    process.exit(1);
  }
}

main();
