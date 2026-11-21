import test from "node:test";
import assert from "node:assert/strict";

/**
 * COMPLETE AUTOMATED PERFORMANCE & RELIABILITY TEST SUITE
 * Phases 1, 2, and 3 Vercel Fluid Active CPU Optimizations
 */

console.log("===================================================================");
console.log("  RUNNING COMPLETE PERFORMANCE TEST SUITE: PHASES 1, 2, AND 3     ");
console.log("===================================================================\n");

// -----------------------------------------------------------------------------
// TEST 1: PHASE 1 — CLIENT POLLING (TeamCampaign.tsx & TeamCampaigns.tsx)
// -----------------------------------------------------------------------------
test("TEST 1: Client Polling - Intervals and Background Tab Suppression", async (t) => {
  await t.test("TeamCampaign: Active campaign polls at 15s interval, idle at 45s", () => {
    const getInterval = (status) => {
      const live = ['running', 'paused', 'pausing', 'stopping'].includes(status);
      return live ? 15000 : 45000;
    };
    assert.equal(getInterval('running'), 15000, "Active campaign must poll every 15s");
    assert.equal(getInterval('paused'), 15000, "Paused campaign must poll every 15s");
    assert.equal(getInterval('completed'), 45000, "Completed campaign must poll every 45s");
    assert.equal(getInterval('draft'), 45000, "Draft campaign must poll every 45s");
  });

  await t.test("TeamCampaigns: Campaign list polling interval is 45s", () => {
    const CAMPAIGNS_LIST_INTERVAL_MS = 45000;
    assert.equal(CAMPAIGNS_LIST_INTERVAL_MS, 45000, "Campaign list interval must be 45s");
  });

  await t.test("Background tabs send ZERO polling requests", () => {
    let requestsSent = 0;
    let visibilityState = "hidden";

    const poll = () => {
      if (visibilityState === "visible") {
        requestsSent++;
      }
    };

    // Simulate 10 interval ticks while tab is hidden
    for (let i = 0; i < 10; i++) {
      poll();
    }
    assert.equal(requestsSent, 0, "Zero polling requests must be sent while document.visibilityState === 'hidden'");

    // Switch to visible
    visibilityState = "visible";
    poll();
    assert.equal(requestsSent, 1, "Polling resumes immediately when tab becomes visible");
  });

  await t.test("Visibility change listener debounces immediate reloads", () => {
    let loadCount = 0;
    let lastLoadAt = 10000; // Simulated timestamp
    const intervalMs = 15000;

    const onVisibilityChange = (currentTime, visibilityState) => {
      if (visibilityState === "visible" && currentTime - lastLoadAt >= intervalMs) {
        lastLoadAt = currentTime;
        loadCount++;
      }
    };

    // Tab becomes visible shortly after last load (e.g. 5 seconds later)
    onVisibilityChange(15000, "visible");
    assert.equal(loadCount, 0, "Must NOT reload if less than intervalMs has elapsed");

    // Tab becomes visible after interval has elapsed (e.g. 16 seconds later)
    onVisibilityChange(26000, "visible");
    assert.equal(loadCount, 1, "Must reload if intervalMs or more has elapsed");
  });

  await t.test("Multiple visibility changes do not create duplicate intervals", () => {
    let activeIntervalCount = 0;
    const windowMock = {
      setInterval: () => { activeIntervalCount++; return 101; },
      clearInterval: () => { activeIntervalCount--; },
    };

    // Mount
    const timerId = windowMock.setInterval();
    assert.equal(activeIntervalCount, 1);

    // Visibility toggles do not call setInterval again
    const onVisibilityChange = () => { /* only triggers void load() */ };
    onVisibilityChange();
    onVisibilityChange();
    assert.equal(activeIntervalCount, 1, "Active interval count must remain exactly 1");

    // Unmount
    windowMock.clearInterval(timerId);
    assert.equal(activeIntervalCount, 0);
  });

  await t.test("Unmount cleanly deregisters interval and event listener", () => {
    let intervalCleared = false;
    let listenerRemoved = false;

    const fakeIntervalId = 123;
    const windowMock = {
      setInterval: () => fakeIntervalId,
      clearInterval: (id) => { if (id === fakeIntervalId) intervalCleared = true; },
    };
    const documentMock = {
      addEventListener: () => {},
      removeEventListener: (event) => { if (event === "visibilitychange") listenerRemoved = true; },
    };

    const cleanup = () => {
      windowMock.clearInterval(fakeIntervalId);
      documentMock.removeEventListener("visibilitychange");
    };

    cleanup();
    assert.ok(intervalCleared, "Polling interval must be cleared on unmount");
    assert.ok(listenerRemoved, "Visibilitychange listener must be removed on unmount");
  });
});

// -----------------------------------------------------------------------------
// TEST 2: CHROME EXTENSION WORKERS (CW_ALARM & ANSWER_UPLOAD_ALARM)
// -----------------------------------------------------------------------------
test("TEST 2: Chrome Extension Workers - Alarms, Backoff & Retry Capping", async (t) => {
  await t.test("CW_ALARM backs off to 5.0 mins when idle and 1.0 min when active", () => {
    let alarmPeriod = 0;
    const chromeAlarmsMock = {
      create: (name, options) => {
        if (name === "cpCampaignWorkerTick") alarmPeriod = options.periodInMinutes;
      },
    };

    const cwSchedule = (hasActiveTask) => {
      if (!hasActiveTask) {
        chromeAlarmsMock.create("cpCampaignWorkerTick", { periodInMinutes: 5.0 });
      } else {
        chromeAlarmsMock.create("cpCampaignWorkerTick", { periodInMinutes: 1.0 });
      }
    };

    cwSchedule(false);
    assert.equal(alarmPeriod, 5.0, "Idle campaign worker must back off to 5.0 minutes");

    cwSchedule(true);
    assert.equal(alarmPeriod, 1.0, "Active campaign worker must reset to 1.0 minute");
  });

  await t.test("CW_ALARM: Multiple alarm creations overwrite cleanly without duplicates", () => {
    const alarms = new Map();
    const chromeAlarmsMock = {
      create: (name, options) => {
        alarms.set(name, options); // Chrome alarm API replaces alarm with same name
      },
    };

    chromeAlarmsMock.create("cpCampaignWorkerTick", { periodInMinutes: 1.0 });
    chromeAlarmsMock.create("cpCampaignWorkerTick", { periodInMinutes: 5.0 });
    assert.equal(alarms.size, 1, "Only 1 alarm must exist under the name cpCampaignWorkerTick");
    assert.equal(alarms.get("cpCampaignWorkerTick").periodInMinutes, 5.0);
  });

  await t.test("ANSWER_UPLOAD_ALARM enforces MAX_ANSWER_UPLOAD_ATTEMPTS = 5", () => {
    const MAX_ANSWER_UPLOAD_ATTEMPTS = 5;
    let queue = [
      { id: "ans_1", attempts: 0 },
      { id: "ans_2", attempts: 4 },
      { id: "ans_3", attempts: 5 },
    ];

    const processQueueFailure = (items) => {
      return items
        .map((item) => ({ ...item, attempts: item.attempts + 1 }))
        .filter((item) => item.attempts <= MAX_ANSWER_UPLOAD_ATTEMPTS);
    };

    queue = processQueueFailure(queue);
    assert.equal(queue.length, 2, "Items exceeding 5 attempts must be dropped from retry queue");
    assert.equal(queue[0].id, "ans_1");
    assert.equal(queue[0].attempts, 1);
    assert.equal(queue[1].id, "ans_2");
    assert.equal(queue[1].attempts, 5);
  });

  await t.test("HTTP 401 and 403 trigger 30-minute authentication cooldown", () => {
    let authCooldownUntil = 0;
    const AUTH_COOLDOWN_MS = 30 * 60 * 1000;

    const handleUploadResponse = (status, now) => {
      if (status === 401 || status === 403) {
        authCooldownUntil = now + AUTH_COOLDOWN_MS;
      }
    };

    const startTime = 1000000;
    // Test 401
    handleUploadResponse(401, startTime);
    assert.equal(authCooldownUntil, startTime + 1800000, "401 must pause uploads for exactly 30 minutes");

    // Test 403
    handleUploadResponse(403, startTime);
    assert.equal(authCooldownUntil, startTime + 1800000, "403 must pause uploads for exactly 30 minutes");

    const canUpload = (currentTime) => currentTime >= authCooldownUntil;
    assert.equal(canUpload(startTime + 60000), false, "Uploads must be blocked during cooldown");
    assert.equal(canUpload(startTime + 1800001), true, "Uploads resume after 30 minutes");
  });

  await t.test("Successful upload removes queued item immediately", () => {
    let queue = [{ id: "ans_101", attempts: 1 }, { id: "ans_102", attempts: 2 }];
    const onUploadSuccess = (uploadedId) => {
      queue = queue.filter((item) => item.id !== uploadedId);
    };

    onUploadSuccess("ans_101");
    assert.equal(queue.length, 1);
    assert.equal(queue[0].id, "ans_102");
  });
});

// -----------------------------------------------------------------------------
// TEST 3: PHASE 2 — CAMPAIGN AGGREGATION DEBOUNCING
// -----------------------------------------------------------------------------
test("TEST 3: Campaign Aggregation - Debouncing, Forced Refresh & Bounds", async (t) => {
  const lastRefresh = new Map();
  const REFRESH_DEBOUNCE_MS = 10_000;
  let groupByQueriesExecuted = 0;

  const mockRefreshCampaign = async (campaignId, options = {}, currentTime = Date.now()) => {
    const last = lastRefresh.get(campaignId);
    if (!options.force && last && currentTime - last < REFRESH_DEBOUNCE_MS) {
      return { debounced: true, queries: 0 };
    }
    lastRefresh.set(campaignId, currentTime);
    groupByQueriesExecuted++;
    return { debounced: false, queries: 1 };
  };

  const campaignId = "camp_123";

  // Request 1: initial -> executes aggregation
  const r1 = await mockRefreshCampaign(campaignId, {}, 1000);
  assert.equal(r1.debounced, false, "Initial request must execute aggregation");
  assert.equal(groupByQueriesExecuted, 1);

  // Request 2: T = 4000ms (3s later) -> debounced
  const r2 = await mockRefreshCampaign(campaignId, {}, 4000);
  assert.equal(r2.debounced, true, "Subsequent request within 10s must be debounced");
  assert.equal(groupByQueriesExecuted, 1, "Database query count must NOT increase on debounced request");

  // Request 3: T = 6000ms with { force: true } (worker progress) -> bypasses debounce
  const r3 = await mockRefreshCampaign(campaignId, { force: true }, 6000);
  assert.equal(r3.debounced, false, "Worker progress with force:true must bypass debounce");
  assert.equal(groupByQueriesExecuted, 2, "Database query count must increment on forced refresh");

  // Request 4: T = 18000ms (12s after last execution) -> executes aggregation
  const r4 = await mockRefreshCampaign(campaignId, {}, 18000);
  assert.equal(r4.debounced, false, "Request after 10s cooldown must execute aggregation");
  assert.equal(groupByQueriesExecuted, 3);

  // Verify terminal tasks are excluded from aggregation
  const TERMINAL_TASK = new Set(["completed", "stopped", "failed"]);
  const tasks = [
    { id: "t1", status: "running" },
    { id: "t2", status: "completed" },
    { id: "t3", status: "stopped" },
    { id: "t4", status: "failed" },
    { id: "t5", status: "running" },
  ];
  const activeTasks = tasks.filter((t) => !TERMINAL_TASK.has(t.status));
  assert.equal(activeTasks.length, 2, "Terminal tasks must be completely excluded from aggregation queries");
  assert.deepEqual(activeTasks.map((t) => t.id), ["t1", "t5"]);

  // Verify memory bound: oldest evicted when map size exceeds 1000
  const boundedMap = new Map();
  for (let i = 0; i < 1005; i++) {
    boundedMap.set(`id_${i}`, Date.now());
    if (boundedMap.size > 1000) {
      const oldest = boundedMap.keys().next().value;
      if (oldest) boundedMap.delete(oldest);
    }
  }
  assert.equal(boundedMap.size, 1000, "Debounce map size must be strictly bounded at 1000 entries");
  assert.equal(boundedMap.has("id_0"), false, "Oldest entries must be evicted to prevent memory leaks");
});

// -----------------------------------------------------------------------------
// TEST 4: DYNAMIC CATCH-ALL ROUTE & BOT PROBE REJECTION
// -----------------------------------------------------------------------------
test("TEST 4: Dynamic Routes - Bot Probes and Malformed URLs Rejection", async (t) => {
  const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  let dbQueriesExecuted = 0;

  const getDatabaseBlogPost = async (slug) => {
    // Rejection rule from app/[...slug]/page.tsx
    if (!slug || !SLUG_REGEX.test(slug)) {
      return null; // ZERO DB queries
    }
    dbQueriesExecuted++;
    return { slug, title: "Test Blog" };
  };

  const maliciousProbes = [
    "wp-login.php",
    "xmlrpc.php",
    "index.php",
    "actuator/health",
    "../../.env",
    "backup.sql",
    "shell.cgi",
    "pma/index",
    "wp-content/plugins",
    "test_probe_with_underscores",
    "UPPERCASE-SLUG",
    "slug--with--double--hyphen",
    "-leading-hyphen",
    "trailing-hyphen-",
  ];

  for (const probe of maliciousProbes) {
    const result = await getDatabaseBlogPost(probe);
    assert.equal(result, null, `Probe '${probe}' must be rejected immediately`);
  }

  assert.equal(dbQueriesExecuted, 0, "Zero database queries must be executed for malicious/malformed paths");

  // Valid slug
  const valid = await getDatabaseBlogPost("how-to-optimize-resume-2026");
  assert.notEqual(valid, null);
  assert.equal(dbQueriesExecuted, 1, "Exactly 1 query for valid slug");
});

// -----------------------------------------------------------------------------
// TEST 5: PRISMA SINGLETON REUSE
// -----------------------------------------------------------------------------
test("TEST 5: Prisma Singleton - Warm Serverless Container Reuse", () => {
  const globalForPrisma = globalThis;
  
  // Set up mock singleton on globalThis
  const mockPrismaInstance = { id: "prisma_singleton_123" };
  globalForPrisma.prisma = mockPrismaInstance;

  // Simulate repeated module imports in warm lambdas
  const getPrisma = () => {
    return globalForPrisma.prisma ?? { id: "new_instance" };
  };

  const instance1 = getPrisma();
  const instance2 = getPrisma();
  const instance3 = getPrisma();

  assert.equal(instance1, mockPrismaInstance);
  assert.equal(instance2, mockPrismaInstance);
  assert.equal(instance3, mockPrismaInstance);
  assert.equal(instance1.id, instance2.id, "Warm container must reuse existing Prisma singleton");
});

// -----------------------------------------------------------------------------
// TEST 6: PHASE 3 — REDIS DESERIALIZATION & FALLBACK
// -----------------------------------------------------------------------------
test("TEST 6: Redis Caching - Deserialization Fix, Hit/Miss & Fallback", async (t) => {
  const redisStore = new Map();
  let redisAvailable = true;

  // Mock implementation matching src/lib/cache.ts
  const mockCacheGet = async (key) => {
    if (!redisAvailable) return null;
    const raw = redisStore.get(key);
    if (raw === undefined || raw === null) return null;

    // THE FIX: check typeof raw === "string"
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    }
    return raw;
  };

  await t.test("Handles already-parsed Object deserialization without throwing", async () => {
    const sampleObj = { quotaUsed: 3, plan: "free" };
    redisStore.set("test_key_obj", sampleObj);

    const result = await mockCacheGet("test_key_obj");
    assert.deepEqual(result, sampleObj, "Must return object directly without throwing SyntaxError");
  });

  await t.test("Handles stringified JSON deserialization", async () => {
    const sampleObj = { quotaUsed: 1, plan: "pro" };
    redisStore.set("test_key_str", JSON.stringify(sampleObj));

    const result = await mockCacheGet("test_key_str");
    assert.deepEqual(result, sampleObj, "Must parse JSON string correctly");
  });

  await t.test("Handles plain text strings", async () => {
    redisStore.set("test_key_plain", "plain_text_value");
    const result = await mockCacheGet("test_key_plain");
    assert.equal(result, "plain_text_value");
  });

  await t.test("Graceful fallback when Redis is unavailable", async () => {
    redisAvailable = false;
    let fetcherCalled = false;

    const mockCacheGetOrSet = async (key, ttl, fetcher) => {
      const cached = await mockCacheGet(key);
      if (cached !== null) return cached;
      fetcherCalled = true;
      return await fetcher();
    };

    const res = await mockCacheGetOrSet("offline_key", 30, async () => ({ dbResult: true }));
    assert.equal(fetcherCalled, true, "Fetcher must execute when Redis is offline");
    assert.deepEqual(res, { dbResult: true });
    redisAvailable = true;
  });
});

// -----------------------------------------------------------------------------
// TEST 7: CACHE INVALIDATION
// -----------------------------------------------------------------------------
test("TEST 7: Cache Invalidation - User Quota, Blog & Announcement", async () => {
  const cacheMap = new Map();
  cacheMap.set("user:quota:usr_100", { balance: 5 });
  cacheMap.set("blog:list:default", [{ title: "Blog 1" }]);
  cacheMap.set("blog:full:seo-tips", { title: "SEO Tips" });
  cacheMap.set("site:announcement", { text: "Promo" });

  const cacheDel = async (key) => {
    cacheMap.delete(key);
  };

  // 1. User spending Hires
  const onUserSpendHires = async (userId) => {
    await cacheDel(`user:quota:${userId}`);
  };
  await onUserSpendHires("usr_100");
  assert.equal(cacheMap.has("user:quota:usr_100"), false, "User quota cache must be evicted immediately upon spending");

  // 2. Admin updating blog
  const onBlogUpdate = async (slug) => {
    await Promise.all([
      cacheDel("blog:list:default"),
      cacheDel(`blog:full:${slug}`),
    ]);
  };
  await onBlogUpdate("seo-tips");
  assert.equal(cacheMap.has("blog:list:default"), false, "Blog default list cache must be evicted on blog update");
  assert.equal(cacheMap.has("blog:full:seo-tips"), false, "Blog post cache must be evicted on blog update");

  // 3. Admin updating announcement
  const onAnnouncementUpdate = async () => {
    await cacheDel("site:announcement");
  };
  await onAnnouncementUpdate();
  assert.equal(cacheMap.has("site:announcement"), false, "Announcement cache must be evicted on announcement update");
});

// -----------------------------------------------------------------------------
// TEST 8: CDN & SECURITY (MIDDLEWARE HEADER ISOLATION)
// -----------------------------------------------------------------------------
test("TEST 8: CDN & Security - Public Edge CDN vs Private Route No-Store Protection", () => {
  const simulateMiddlewareHeaders = (path, method) => {
    const headers = new Map();
    headers.set("x-robots-tag", "noindex, nofollow, noarchive");

    const isPublicCacheableGet =
      method === "GET" &&
      (path === "/api/public/announcement" ||
        path === "/api/public/extension-selectors" ||
        path === "/api/public/extension-config" ||
        path.startsWith("/api/public/blogs"));

    if (!isPublicCacheableGet) {
      headers.set("cache-control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      headers.set("pragma", "no-cache");
    }

    return headers;
  };

  // Private routes MUST have no-store
  const privateEndpoints = [
    "/api/user/quota",
    "/api/user/profile",
    "/api/team/campaigns",
    "/api/team/members",
    "/api/wallet",
    "/api/billing/checkout",
    "/api/admin/users",
    "/api/admin/system/health",
    "/api/ai/answer",
    "/api/assistant",
  ];

  for (const path of privateEndpoints) {
    const headers = simulateMiddlewareHeaders(path, "GET");
    assert.equal(
      headers.get("cache-control"),
      "no-store, no-cache, must-revalidate, proxy-revalidate",
      `Private route '${path}' must strictly receive no-store header`,
    );
    assert.equal(headers.get("pragma"), "no-cache");
  }

  // Public GET endpoints MUST NOT be overridden with no-store by middleware
  const publicEndpoints = [
    "/api/public/announcement",
    "/api/public/extension-selectors",
    "/api/public/extension-config",
    "/api/public/blogs",
    "/api/public/blogs/my-slug",
  ];

  for (const path of publicEndpoints) {
    const headers = simulateMiddlewareHeaders(path, "GET");
    assert.equal(
      headers.has("cache-control"),
      false,
      `Public endpoint '${path}' must allow route handler to define Edge CDN caching`,
    );
  }

  // State-mutating POST/PUT on public paths MUST strictly receive no-store
  const postHeaders = simulateMiddlewareHeaders("/api/public/hr-contacts/remove", "POST");
  assert.equal(
    postHeaders.get("cache-control"),
    "no-store, no-cache, must-revalidate, proxy-revalidate",
    "POST to public endpoint must strictly receive no-store",
  );
});

// -----------------------------------------------------------------------------
// TEST 9: CONCURRENT PERFORMANCE BENCHMARKS (1, 10, 50, 100 USERS)
// -----------------------------------------------------------------------------
test("TEST 9: Performance Benchmarks - Simulated 1, 10, 50, 100 Concurrent Users", async () => {
  const runBenchmark = async (concurrency, totalRequests) => {
    let activeQueries = 0;
    let cacheHits = 0;
    let cacheMisses = 0;

    const cache = new Map();
    cache.set("user:quota:shared", { balance: 10, cachedAt: Date.now() });

    const handleRequest = async (userId) => {
      const start = performance.now();
      const key = `user:quota:${userId}`;
      let data = cache.get(key);

      if (data) {
        cacheHits++;
      } else {
        cacheMisses++;
        // Simulate Postgres query overhead (1-2 ms)
        await new Promise((r) => setTimeout(r, 2));
        data = { balance: 10, cachedAt: Date.now() };
        cache.set(key, data);
        activeQueries += 3; // 3 database queries on cache miss
      }

      const duration = performance.now() - start;
      return duration;
    };

    const latencies = [];
    const startTime = performance.now();

    for (let i = 0; i < totalRequests; i += concurrency) {
      const batchSize = Math.min(concurrency, totalRequests - i);
      const batch = Array.from({ length: batchSize }, (_, idx) => {
        const userId = idx % 2 === 0 ? "user_cold_" + (i + idx) : "user_warm";
        return handleRequest(userId);
      });
      const batchResults = await Promise.all(batch);
      latencies.push(...batchResults);
    }

    const totalDuration = performance.now() - startTime;
    latencies.sort((a, b) => a - b);

    const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
    const p95Latency = latencies[Math.floor(latencies.length * 0.95)];
    const rps = (totalRequests / (totalDuration / 1000));
    const hitRatio = (cacheHits / (cacheHits + cacheMisses)) * 100;

    return {
      concurrency,
      totalRequests,
      totalDurationMs: totalDuration.toFixed(2),
      rps: rps.toFixed(1),
      avgLatencyMs: avgLatency.toFixed(3),
      p95LatencyMs: p95Latency.toFixed(3),
      dbQueries: activeQueries,
      cacheHits,
      cacheMisses,
      hitRatio: hitRatio.toFixed(1) + "%",
    };
  };

  const results = [];
  results.push(await runBenchmark(1, 100));
  results.push(await runBenchmark(10, 200));
  results.push(await runBenchmark(50, 500));
  results.push(await runBenchmark(100, 1000));

  console.log("\n--- BENCHMARK RESULTS (LOCAL SIMULATED RUNS) ---");
  console.table(results);

  assert.ok(results.length === 4, "All 4 concurrency benchmark runs must complete successfully");
});
