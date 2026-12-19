const MAX_LOG_ENTRIES = 500;
const MAX_HISTORY_ENTRIES = 1000;
const MAX_RUN_SUMMARIES = 50;
const API_TIMEOUT_MS = 8000;
const EXT_DAILY_CAP = 3;
const DAILY_CAP_STORAGE_KEY = "cpDailyCapState";
const RUN_SUMMARY_STORAGE_KEY = "cpRunSummaries";
const SETTINGS_SCHEMA_VERSION = 2;
const PORTAL_IMPORT_QUEUE_KEY = "cpPortalImportQueue";
const PORTAL_SYNC_COOLDOWN_KEY = "cpPortalSyncCooldown";
const PORTAL_ORIGIN_STATE_KEY = "cpPortalOriginState";
const PORTAL_ORIGIN_FAILURE_THRESHOLD = 3;
const PORTAL_DEFAULT_ORIGIN = "https://www.autoapplycv.in";
// No bare "https://autoapplycv.in" (it only 308-redirects to www) and no autoapplycv.vercel.app (the same site, where
// nobody is signed in): every failed call was repeated there, 15% of all requests on 2026-12-04.
const PORTAL_REMOTE_ORIGIN_PRIORITY = [PORTAL_DEFAULT_ORIGIN];
const PORTAL_FALLBACK_ORIGINS = [
  PORTAL_DEFAULT_ORIGIN,
  "http://localhost:3001",
  "http://localhost:3000",
];
const PORTAL_ISSUE_REPORTED_KEY = "cpPortalIssueReported";
const PORTAL_LAST_SYNC_SNAPSHOT_KEY = "cpPortalLastSyncSnapshot";
const EXTENSION_PROVIDER = "linkedin";

// Best-effort portal sync (AutoApply CV web app). This is fed by dashboard-bridge.js running on the site origin.
let portalQuotaCache = {
  ts: 0,
  data: null,
};
let portalOrigin = "";
let portalImportInFlight = false;
let portalOriginState = {
  origin: "",
  failureCount: 0,
  updatedAt: 0,
};
let lastPortalSyncSnapshot = {
  ts: "",
  origin: "",
  imported: 0,
  chargedJobs: 0,
  consumedTotal: 0,
  freeConsumed: 0,
  paidConsumed: 0,
  chargeFailures: 0,
  lastChargedJobId: "",
  lastChargedJobTitle: "",
  lastChargedJobCompany: "",
};

function normalizePortalOrigin(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
}

function persistPortalOriginState() {
  const payload = {
    origin: String(portalOriginState.origin || "").trim(),
    failureCount: Math.max(0, Math.floor(Number(portalOriginState.failureCount || 0))),
    updatedAt: Date.now(),
  };
  return chrome.storage.local.set({ [PORTAL_ORIGIN_STATE_KEY]: payload }).catch(() => {});
}

function setPreferredPortalOrigin(origin, opts = {}) {
  const normalized = normalizePortalOrigin(origin);
  if (!normalized) return;
  const resetFailures = opts.resetFailures !== false;
  portalOrigin = normalized;
  portalOriginState = {
    origin: normalized,
    failureCount: resetFailures ? 0 : Math.max(0, Math.floor(Number(portalOriginState.failureCount || 0))),
    updatedAt: Date.now(),
  };
  void persistPortalOriginState();
}

async function markPortalOriginFailure(origin) {
  const normalized = normalizePortalOrigin(origin);
  if (!normalized) return;
  if (normalizePortalOrigin(portalOriginState.origin) !== normalized) return;
  const nextFailures = Math.max(0, Math.floor(Number(portalOriginState.failureCount || 0))) + 1;
  portalOriginState = {
    origin: nextFailures >= PORTAL_ORIGIN_FAILURE_THRESHOLD ? "" : normalized,
    failureCount: nextFailures >= PORTAL_ORIGIN_FAILURE_THRESHOLD ? 0 : nextFailures,
    updatedAt: Date.now(),
  };
  if (!portalOriginState.origin) portalOrigin = "";
  await persistPortalOriginState();
}

function normalizeLastPortalSyncSnapshot(raw) {
  if (!raw || typeof raw !== "object") {
    return { ...lastPortalSyncSnapshot };
  }
  return {
    ts: String(raw.ts || "").trim(),
    origin: normalizePortalOrigin(raw.origin),
    imported: Math.max(0, Math.floor(Number(raw.imported || 0))),
    chargedJobs: Math.max(0, Math.floor(Number(raw.chargedJobs || 0))),
    consumedTotal: Math.max(0, Math.floor(Number(raw.consumedTotal || 0))),
    freeConsumed: Math.max(0, Math.floor(Number(raw.freeConsumed || 0))),
    paidConsumed: Math.max(0, Math.floor(Number(raw.paidConsumed || 0))),
    chargeFailures: Math.max(0, Math.floor(Number(raw.chargeFailures || 0))),
    lastChargedJobId: String(raw.lastChargedJobId || "").trim(),
    lastChargedJobTitle: String(raw.lastChargedJobTitle || "").trim(),
    lastChargedJobCompany: String(raw.lastChargedJobCompany || "").trim(),
  };
}

function setLastPortalSyncSnapshot(raw) {
  lastPortalSyncSnapshot = normalizeLastPortalSyncSnapshot(raw);
  void chrome.storage.local
    .set({ [PORTAL_LAST_SYNC_SNAPSHOT_KEY]: lastPortalSyncSnapshot })
    .catch(() => {});
  return lastPortalSyncSnapshot;
}

void chrome.storage.local.get([PORTAL_ORIGIN_STATE_KEY, PORTAL_LAST_SYNC_SNAPSHOT_KEY]).then((snap) => {
  const raw = snap?.[PORTAL_ORIGIN_STATE_KEY];
  if (raw && typeof raw === "object") {
    const normalized = normalizePortalOrigin(raw.origin);
    portalOriginState = {
      origin: normalized,
      failureCount: Math.max(0, Math.floor(Number(raw.failureCount || 0))),
      updatedAt: Math.max(0, Number(raw.updatedAt || 0)),
    };
    if (normalized) portalOrigin = normalized;
  }
  const lastSync = normalizeLastPortalSyncSnapshot(snap?.[PORTAL_LAST_SYNC_SNAPSHOT_KEY]);
  lastPortalSyncSnapshot = lastSync;
}).catch(() => {});

const SELECTORS_CACHE_KEY = "cpRemoteSelectors";
const SELECTORS_FETCH_INTERVAL_MS = 3600000;

async function fetchRemoteSelectors() {
  try {
    const origin = getPortalOrigin();
    if (!origin) return null;
    const res = await fetchWithTimeout(`${origin}/api/public/extension-selectors`, {}, 10000);
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.data?.selectors) {
      await chrome.storage.local.set({ [SELECTORS_CACHE_KEY]: json.data });
      return json.data;
    }
    return null;
  } catch {
    return null;
  }
}

async function getRemoteSelectors() {
  try {
    const snap = await chrome.storage.local.get(SELECTORS_CACHE_KEY);
    const cached = snap?.[SELECTORS_CACHE_KEY];
    if (cached && cached.selectors && cached.version) {
      const age = Date.now() - new Date(cached.updatedAt || 0).getTime();
      if (age < SELECTORS_FETCH_INTERVAL_MS) return cached;
    }
  } catch {}
  return fetchRemoteSelectors();
}

getRemoteSelectors();

async function notifyDashboardTabs(payload) {
  try {
    const origin = getPortalOrigin();
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs || []) {
      const url = String(tab?.url || "");
      if (!url) continue;
      let tabOrigin = "";
      try {
        tabOrigin = new URL(url).origin;
      } catch {
        tabOrigin = "";
      }
      if (!tabOrigin || tabOrigin !== origin) continue;
      if (!tab.id) continue;
      try {
        chrome.tabs.sendMessage(tab.id, { type: "CP_PORTAL_SYNCED", ...payload }, () => void 0);
      } catch {
        // ignore per-tab failures
      }
    }
  } catch {
    // ignore
  }
}

async function sendMessageToTab(tabId, message) {
  if (!tabId) return { ok: false, error: "Missing tab id" };
  return new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tabId, message, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve({ ok: true, response });
      });
    } catch (error) {
      resolve({ ok: false, error: String(error?.message || error) });
    }
  });
}

async function importPortalBatchViaDashboardTab(origin, batch) {
  const targetOrigin = normalizePortalOrigin(origin);
  if (!targetOrigin || !Array.isArray(batch) || !batch.length) {
    return { attempted: false, status: 0, body: null };
  }
  try {
    const tabs = await chrome.tabs.query({});
    const matchingTabs = (tabs || []).filter((tab) => {
      if (!tab?.id || !tab?.url) return false;
      try {
        return new URL(tab.url).origin === targetOrigin;
      } catch {
        return false;
      }
    });
    for (const tab of matchingTabs) {
      const result = await sendMessageToTab(tab.id, {
        type: "CP_WEB_IMPORT_OUTCOMES",
        entries: batch,
      });
      if (!result.ok) continue;
      const payload = result.response && typeof result.response === "object" ? result.response : {};
      const status = Math.max(0, Number(payload.status || 0));
      return {
        attempted: Boolean(payload.attempted),
        status,
        body: payload.body && typeof payload.body === "object" ? payload.body : null,
      };
    }
  } catch {
    // ignore
  }
  return { attempted: false, status: 0, body: null };
}

async function finalizePortalImportSuccess(origin, body, batch) {
  const imported = Math.max(0, Number(body?.data?.imported ?? batch.length));
  const billingRaw = body?.data?.billing && typeof body.data.billing === "object" ? body.data.billing : {};
  const resultItems = Array.isArray(body?.data?.results) ? body.data.results : [];
  let chargedJobs = Math.max(0, Math.floor(Number(billingRaw.chargedJobs || 0)));
  let consumedTotal = Math.max(0, Math.floor(Number(billingRaw.consumedTotal || 0)));
  let freeConsumed = Math.max(0, Math.floor(Number(billingRaw.freeConsumed || 0)));
  let paidConsumed = Math.max(0, Math.floor(Number(billingRaw.paidConsumed || 0)));
  let chargeFailures = Math.max(0, Math.floor(Number(billingRaw.chargeFailures || 0)));
  if (!chargedJobs && resultItems.length) {
    chargedJobs = resultItems.filter((item) => Boolean(item?.billing?.charged)).length;
  }
  if (!consumedTotal && resultItems.length) {
    consumedTotal = resultItems.reduce((sum, item) => sum + Math.max(0, Number(item?.billing?.consumed || 0)), 0);
  }
  if (!freeConsumed && resultItems.length) {
    freeConsumed = resultItems.reduce(
      (sum, item) => sum + Math.max(0, Number(item?.billing?.sourceBreakdown?.free || 0)),
      0,
    );
  }
  if (!paidConsumed && resultItems.length) {
    paidConsumed = resultItems.reduce(
      (sum, item) => sum + Math.max(0, Number(item?.billing?.sourceBreakdown?.paid || 0)),
      0,
    );
  }
  if (!chargeFailures && resultItems.length) {
    chargeFailures = resultItems.filter((item) => {
      const shouldCharge = String(item?.outcomeType || "").toUpperCase() === "APPLIED";
      const reason = String(item?.billing?.reason || "").toUpperCase();
      return shouldCharge && !item?.billing?.charged && reason && reason !== "NOT_CHARGED_ALREADY_SUBMITTED";
    }).length;
  }
  const lastCharged = [...resultItems]
    .reverse()
    .find((item) => Boolean(item?.billing?.charged));
  const syncSnapshot = setLastPortalSyncSnapshot({
    ts: nowIso(),
    origin,
    imported,
    chargedJobs,
    consumedTotal,
    freeConsumed,
    paidConsumed,
    chargeFailures,
    lastChargedJobId: String(lastCharged?.externalJobId || "").trim(),
    lastChargedJobTitle: String(lastCharged?.title || "").trim(),
    lastChargedJobCompany: String(lastCharged?.company || "").trim(),
  });
  setPreferredPortalOrigin(origin, { resetFailures: true });
  // Only what the server really handled: the rest stays for the next call.
  const handled = Number(body?.data?.processed);
  // Removed by id from the queue as it is NOW: results recorded while this call was running must not be lost.
  const done = new Set(batch.slice(0, handled > 0 ? Math.min(handled, batch.length) : batch.length).map((e) => e.entryId));
  await setPortalQueue((await getPortalQueue()).filter((e) => !done.has(e.entryId)));
  await clearPortalCooldown();
  // Hires were just charged for these applies: read the new balance (skips the 60s reuse).
  await refreshPortalQuota({ force: chargedJobs > 0 });
  await pushLog(
    `[debug] Synced ${imported} update(s) to dashboard via ${origin}. Charged ${chargedJobs} (free ${freeConsumed}, paid ${paidConsumed}).`,
    "debug",
    {
      chargedJobs,
      consumedTotal,
      freeConsumed,
      paidConsumed,
      chargeFailures,
    },
  );
  await notifyDashboardTabs({
    imported,
    ts: syncSnapshot.ts || nowIso(),
    chargedJobs,
    consumedTotal,
    freeConsumed,
    paidConsumed,
    chargeFailures,
    lastChargedJobId: syncSnapshot.lastChargedJobId || "",
  });
}

const PORTAL_QUOTA_STORAGE_KEY = "cpPortalQuota";
/** Last plan / Hires seen from the dashboard is trusted for this long when the dashboard can't be reached. */
const PORTAL_QUOTA_STALE_OK_MS = 24 * 60 * 60 * 1000;

/** The last saved quota (after a service-worker restart), when it is recent enough. */
async function restorePortalQuotaFromStorage() {
  const saved = (await chrome.storage.local.get(PORTAL_QUOTA_STORAGE_KEY).catch(() => ({})))[PORTAL_QUOTA_STORAGE_KEY];
  if (!saved?.data || Date.now() - Number(saved.ts || 0) > PORTAL_QUOTA_STALE_OK_MS) return false;
  if (!portalQuotaCache?.data) portalQuotaCache = { ts: Number(saved.ts), data: saved.data };
  return true;
}

// ── Fewer server calls (Vercel Hobby limits; 2026-12-02 logs: /api/user/quota 12K calls, the top route) ──
// /api/user/quota was fetched before EVERY Naukri / Indeed apply and after every sync, and when logged out it
// tried every portal address each time (all 401). Now: one shared request at a time, the answer reused for
// 60s (10 min for unlimited plans), and after "not signed in" everywhere a 5-minute pause. Hires charges still
// force a fresh read, and signing in on the dashboard (CP_SET_PORTAL_QUOTA) ends the pause at once.
const PORTAL_QUOTA_TTL_MS = 60 * 1000;
const PORTAL_QUOTA_TTL_UNLIMITED_MS = 10 * 60 * 1000;
const PORTAL_LOGGED_OUT_PAUSE_MS = 5 * 60 * 1000;
const PORTAL_LOGGED_OUT_KEY = "cpPortalLoggedOutUntil";
let portalQuotaInFlight = null;
let portalLoggedOutUntil = 0;

async function portalLoggedOutPaused() {
  if (!portalLoggedOutUntil) {
    // The service worker restarts often: the pause lives in storage too.
    portalLoggedOutUntil = Number((await chrome.storage.local.get(PORTAL_LOGGED_OUT_KEY).catch(() => ({})))[PORTAL_LOGGED_OUT_KEY] || 0) || -1;
  }
  return Date.now() < portalLoggedOutUntil;
}

function setPortalLoggedOut(paused) {
  portalLoggedOutUntil = paused ? Date.now() + PORTAL_LOGGED_OUT_PAUSE_MS : -1;
  void chrome.storage.local.set({ [PORTAL_LOGGED_OUT_KEY]: paused ? portalLoggedOutUntil : 0 }).catch(() => null);
}

function portalQuotaFresh() {
  const age = Date.now() - Number(portalQuotaCache?.ts || 0);
  const unlimited = portalSpendable() >= 1000000;
  return Boolean(portalQuotaCache?.data) && age < (unlimited ? PORTAL_QUOTA_TTL_UNLIMITED_MS : PORTAL_QUOTA_TTL_MS);
}

function setPortalQuota(data) {
  // A quota from the dashboard means the user is signed in: stop any logged-out pause.
  // (-1 = known not paused; 0 = not loaded from storage yet, so clear the stored one too.)
  if (data && typeof data === "object" && portalLoggedOutUntil !== -1) setPortalLoggedOut(false);
  try {
    const maybeOrigin = String(data?._origin || "").trim();
    if (maybeOrigin) {
      setPreferredPortalOrigin(maybeOrigin, { resetFailures: true });
    }
  } catch {
    // ignore
  }
  portalQuotaCache = { ts: Date.now(), data: data && typeof data === "object" ? data : null };
  // Kept in storage too: Chrome stops this service worker after ~30s idle and the in-memory copy is lost.
  // Without it a Starter user looked like a free user with 0 Hires ("You are out of Hires") after 3 applies.
  if (portalQuotaCache.data) void chrome.storage.local.set({ [PORTAL_QUOTA_STORAGE_KEY]: portalQuotaCache }).catch(() => null);
  if (data && typeof data === "object" && "brand" in data) void saveTeamBrand(data.brand, String(data._origin || getPortalOrigin() || ""));
  return portalQuotaCache;
}

// ── White label: a candidate managed by an agency sees the agency's name / colour / logo in the panels ──
// The quota reply carries `brand` (null = our own brand). The logo is kept as a data: URL because job sites'
// CSP may block images from our domain. Stored in chrome.storage.local "cpBrand"; src/brand/content_brand.js
// and the popup read it.
async function saveTeamBrand(brand, origin) {
  try {
    const prev = (await chrome.storage.local.get("cpBrand")).cpBrand || null;
    if (!brand || typeof brand !== "object" || !brand.name) {
      if (prev) await chrome.storage.local.remove("cpBrand");
      return;
    }
    const name = String(brand.name).slice(0, 60);
    const color = /^#[0-9a-f]{6}$/i.test(String(brand.color || "")) ? String(brand.color) : "";
    const logoKey = String(brand.logoUrl || "");
    let logo = prev && prev.logoKey === logoKey ? prev.logo || "" : "";
    if (logoKey && !logo && origin) {
      try {
        const res = await fetch(new URL(logoKey, origin).toString(), { cache: "no-store" });
        const blob = res.ok ? await res.blob() : null;
        if (blob && /^image\/(png|jpeg|webp)$/.test(blob.type) && blob.size < 400_000) {
          const buf = new Uint8Array(await blob.arrayBuffer());
          let bin = "";
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
          logo = `data:${blob.type};base64,${btoa(bin)}`;
        }
      } catch {
        // keep going without the logo
      }
    }
    const next = { name, color, logo, logoKey };
    if (!prev || prev.name !== next.name || prev.color !== next.color || prev.logo !== next.logo) {
      await chrome.storage.local.set({ cpBrand: next });
    }
  } catch {
    // ignore
  }
}

function getPortalQuota() {
  // Consider stale after 3 minutes.
  const stale = Date.now() - Number(portalQuotaCache.ts || 0) > 3 * 60 * 1000;
  return { ...portalQuotaCache, stale };
}

function portalSpendable() {
  const q = portalQuotaCache?.data;
  if (q?.unlimited || q?.plan === "pro" || q?.plan === "connect" || q?.plan === "coach" || Number(q?.spendable) >= 1000000) {
    return 1000000;
  }
  const spendable = Number(q?.spendable ?? NaN);
  if (Number.isFinite(spendable)) return Math.max(0, spendable);
  const bal = Number(q?.hireBalance ?? NaN);
  if (Number.isFinite(bal)) return Math.max(0, bal);
  return 0;
}

// ── Outreach billing ─────────────────────────────────────────────────────────
// 1 Hire per WhatsApp message / email / LinkedIn comment. Both helpers fail closed: no portal
// answer = not allowed, so nothing is sent unpaid.
const OUTREACH_CHANNELS = ["whatsapp", "email", "comment"];

function portalAuthHeaders(settings) {
  const token = String(settings?.authToken || "");
  return token ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` } : {};
}

/** The bearer header from the saved settings (an agency candidate's private window sets one), else none. */
async function portalAuth() {
  return portalAuthHeaders(await getSettings().catch(() => null));
}

// Where to reach the portal, best first: the last portal that worked, open portal tabs, the
// configured API base, then every known address (autoapplycv.in and localhost:3000 / 3001), so a
// local dev server and the live site both work whichever one the user is signed in to.
// Dashboard tabs that are open right now, most recently used first. The one the user is looking at is the
// account they expect to be charged, so it is asked before any default address (the live site otherwise
// answered first for a user on a local dashboard, and its balance is not the one shown on screen).
async function openPortalTabOrigins() {
  const knownHosts = new Set(["localhost:3000", "localhost:3001", "127.0.0.1:3000", "127.0.0.1:3001"]);
  try {
    const tabs = await chrome.tabs.query({});
    const found = [];
    for (const tab of tabs || []) {
      try {
        const u = new URL(String(tab?.url || ""));
        const host = u.host.toLowerCase();
        const ours = knownHosts.has(host) || u.hostname === "autoapplycv.in" || u.hostname.endsWith(".autoapplycv.in") || u.hostname === "autoapplycv.vercel.app";
        if (ours) found.push({ origin: u.origin, used: Number(tab.lastAccessed || 0) });
      } catch {
        // not a web address
      }
    }
    return found.sort((a, b) => b.used - a.used).map((item) => item.origin);
  } catch {
    return [];
  }
}

async function portalTargetOrigins(settings) {
  const configured = (() => {
    try {
      return settings?.apiBaseUrl ? new URL(settings.apiBaseUrl).origin : "";
    } catch {
      return "";
    }
  })();
  const all = [...(await openPortalTabOrigins()), getPortalOrigin(), ...(await detectPortalOriginsFromTabs()), configured, ...PORTAL_FALLBACK_ORIGINS];
  return [...new Set(all.map((o) => String(o || "").trim()).filter(Boolean))];
}

// Most useful failure wins when several portals were tried.
const OUTREACH_REASON_RANK = { PORTAL_UNREACHABLE: 0, RATE_LIMITED: 1, NOT_SIGNED_IN: 2 };
function reasonForStatus(status, current) {
  const next = status === 401 || status === 403 ? "NOT_SIGNED_IN" : status === 429 ? "RATE_LIMITED" : "PORTAL_UNREACHABLE";
  return OUTREACH_REASON_RANK[next] > OUTREACH_REASON_RANK[current] ? next : current;
}

const portalFetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(8000) });

const OUTREACH_REASON_TEXT = {
  NOT_SIGNED_IN: "Sign in to AutoApply CV (autoapplycv.in or localhost:3000) to send outreach",
  RATE_LIMITED: "Too many messages this hour, try again later",
  PORTAL_UNREACHABLE: "Could not reach AutoApply CV to confirm Hires (tried autoapplycv.in and localhost:3000)",
  INSUFFICIENT_HIRES: "Out of Hires: each message costs 1 Hire"
};

// The Hires left, kept in storage so every panel (the three outreach widgets, the popup) shows the same live
// number: it is rewritten after each allowance check and after each charge, and the panels listen for the change.
const HIRES_BALANCE_KEY = "cpHiresBalance";
async function storeHiresBalance({ spendable, unlimited }) {
  try {
    const previous = (await chrome.storage.local.get(HIRES_BALANCE_KEY))[HIRES_BALANCE_KEY] || {};
    const next = {
      spendable: Number.isFinite(Number(spendable)) ? Math.max(0, Number(spendable)) : Number(previous.spendable || 0),
      unlimited: unlimited === undefined ? Boolean(previous.unlimited) : Boolean(unlimited),
      at: Date.now()
    };
    if (next.spendable === previous.spendable && next.unlimited === previous.unlimited) return;
    await chrome.storage.local.set({ [HIRES_BALANCE_KEY]: next });
  } catch {
    // the number is only for display
  }
}

// Charges 1 Hire for one message (the portal charges each recipient / post once). contact = the
// hiring post's details; the portal adds WhatsApp / email recipients to the HR Contacts pool.
async function chargeOutreachViaPortal(channel, rawTargetId, contact = null, source = "") {
  const targetId = String(rawTargetId || "").trim().toLowerCase().slice(0, 300);
  if (!OUTREACH_CHANNELS.includes(String(channel)) || targetId.length < 3) {
    return { ok: false, reason: "BAD_REQUEST", error: "Missing outreach channel or recipient" };
  }
  const settings = await getSettings();
  let reason = "PORTAL_UNREACHABLE";
  for (const origin of await portalTargetOrigins(settings)) {
    try {
      const res = await portalFetch(`${origin}/api/user/outreach/charge`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...portalAuthHeaders(settings) },
        credentials: "include",
        body: JSON.stringify({ channel, targetId, ...(contact ? { contact } : {}), ...(source ? { source } : {}) })
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        setPreferredPortalOrigin(origin, { resetFailures: true });
        void storeHiresBalance({ spendable: body.data?.spendable });
        noteChargedBalance(body.data?.spendable);
        return { ok: true, charged: Number(body.data?.charged || 0), alreadyCharged: Boolean(body.data?.alreadyCharged), remaining: body.data?.spendable };
      }
      if (res.status === 402) {
        void storeHiresBalance({ spendable: 0 });
        return { ok: false, reason: "INSUFFICIENT_HIRES", error: `${OUTREACH_REASON_TEXT.INSUFFICIENT_HIRES} (checked on ${new URL(origin).host}). Signed in to a different site than your dashboard? Open your dashboard tab and try again.`, topUpUrl: `${origin}/dashboard/billing` };
      }
      reason = reasonForStatus(res.status, reason);
    } catch {
      // try next origin
    }
  }
  return { ok: false, reason, error: OUTREACH_REASON_TEXT[reason] };
}

// Post details of the lead being sent, from the WhatsApp / email task the panel started.
function outreachContactFrom(task) {
  if (!task) return null;
  const pick = (v, max) => String(v || "").replace(/\s+/g, " ").trim().slice(0, max);
  return {
    recruiterName: pick(task.recruiterName, 120),
    company: pick(task.company, 160),
    jobTitle: pick(task.jobTitle, 160),
    urn: pick(task.urn, 300),
    postUrl: pick(task.postUrl, 500),
    postSnippet: pick(task.postSnippet, 2000)
  };
}

const digitsOf = (v) => String(v || "").replace(/\D/g, "");

// Tells the portal what a real WhatsApp send showed about a number (best effort, never blocks).
async function reportWhatsAppStatus(phone, status) {
  if (!digitsOf(phone)) return;
  const settings = await getSettings();
  for (const origin of await portalTargetOrigins(settings)) {
    try {
      const res = await portalFetch(`${origin}/api/user/hr-contacts/wa-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...portalAuthHeaders(settings) },
        credentials: "include",
        body: JSON.stringify({ phone: digitsOf(phone), status })
      });
      if (res.ok) return;
    } catch {
      // try next origin
    }
  }
}

// Pre-check before opening a WhatsApp / Gmail tab, so a batch stops instead of opening tabs that
// will be refused. { allowed, spendable, unlimited, sent, topUpUrl } or { allowed:false, reason, error }.
async function checkOutreachAllowance() {
  // Logged out everywhere a moment ago: don't ask every portal again for each message in a batch.
  if (await portalLoggedOutPaused()) {
    return { allowed: false, ok: false, reason: "NOT_SIGNED_IN", error: OUTREACH_REASON_TEXT.NOT_SIGNED_IN };
  }
  const settings = await getSettings();
  let reason = "PORTAL_UNREACHABLE";
  let reached = 0;
  let notSignedIn = 0;
  for (const origin of await portalTargetOrigins(settings)) {
    try {
      const res = await portalFetch(`${origin}/api/user/outreach`, { headers: portalAuthHeaders(settings), credentials: "include" });
      reached += 1;
      if (res.status === 401 || res.status === 403) notSignedIn += 1;
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success && body.data) {
        const d = body.data;
        const allowed = Boolean(d.unlimited) || Number(d.spendable) > 0;
        void storeHiresBalance({ spendable: d.spendable, unlimited: d.unlimited });
        return {
          allowed,
          ok: allowed,
          spendable: Number(d.spendable || 0),
          unlimited: Boolean(d.unlimited),
          sent: d.sent || {},
          topUpUrl: `${origin}/dashboard/billing`,
          ...(allowed ? {} : { reason: "INSUFFICIENT_HIRES", error: `${OUTREACH_REASON_TEXT.INSUFFICIENT_HIRES} (checked on ${new URL(origin).host}). Signed in to a different site than your dashboard? Open your dashboard tab and try again.` })
        };
      }
      reason = reasonForStatus(res.status, reason);
    } catch {
      // try next origin
    }
  }
  if (reached > 0 && notSignedIn === reached) setPortalLoggedOut(true);
  return { allowed: false, ok: false, reason, error: OUTREACH_REASON_TEXT[reason] };
}

// The balance shown on the outreach panels. Every panel on a LinkedIn page asks at once, and again on each return to
// the tab: they share one answer for a minute. Sending still checks for real, and charges update the panels directly.
// The answer is also kept in chrome.storage.session: Chrome stops this worker after ~30s idle, which emptied the
// in-memory copy between messages (2026-12-18 logs: GET /api/user/outreach still the top route). Unlimited plans: 10 min.
const OUTREACH_STATUS_KEY = "cpOutreachStatus";
let outreachStatus = { at: 0, answer: null };
function outreachStatusTtl(a) {
  return a?.allowed && a.unlimited ? 10 * 60 * 1000 : 60 * 1000;
}
async function outreachStatusRestore() {
  if (outreachStatus.answer) return;
  const saved = (await chrome.storage.session.get(OUTREACH_STATUS_KEY).catch(() => ({})))[OUTREACH_STATUS_KEY];
  if (saved?.answer && Date.now() - Number(saved.at || 0) < outreachStatusTtl(saved.answer)) {
    outreachStatus = { at: Number(saved.at), answer: Promise.resolve(saved.answer) };
  }
}
function outreachStatusFetch() {
  const at = Date.now();
  const answer = checkOutreachAllowance();
  outreachStatus = { at, answer };
  void answer.then((a) => (a?.allowed ? chrome.storage.session.set({ [OUTREACH_STATUS_KEY]: { at, answer: a } }) : chrome.storage.session.remove(OUTREACH_STATUS_KEY))).catch(() => null);
  return answer;
}
async function outreachStatusShared() {
  await outreachStatusRestore();
  const cached = outreachStatus.answer ? await outreachStatus.answer : null;
  if (!cached || Date.now() - outreachStatus.at > outreachStatusTtl(cached)) return outreachStatusFetch();
  return cached;
}

// Before each send in a batch: a balance seen in the last minute with room for this message is enough (the charge
// itself still checks on the server and refuses with 402). Saves one call per message, ~1 in 9 of all site traffic.
async function outreachAllowanceForSend() {
  await outreachStatusRestore();
  const prev = outreachStatus.answer ? await outreachStatus.answer : null;
  const fresh = prev && Date.now() - outreachStatus.at <= outreachStatusTtl(prev) ? prev : null;
  if (fresh?.allowed && (fresh.unlimited || Number(fresh.spendable) >= 2)) return fresh;
  return outreachStatusFetch();
}

// A successful charge tells the new balance: keep the shared answer in step instead of asking again.
function noteChargedBalance(remaining) {
  const prev = outreachStatus.answer;
  if (!prev || remaining === undefined || remaining === null) return;
  const at = Date.now();
  const answer = Promise.resolve(prev).then((a) => (a?.allowed && !a.unlimited ? { ...a, spendable: Number(remaining), allowed: Number(remaining) > 0, ok: Number(remaining) > 0 } : a));
  outreachStatus = { at, answer };
  void answer.then((a) => (a?.allowed ? chrome.storage.session.set({ [OUTREACH_STATUS_KEY]: { at, answer: a } }) : chrome.storage.session.remove(OUTREACH_STATUS_KEY))).catch(() => null);
}

function getPortalOrigin() {
  const fromState = normalizePortalOrigin(portalOriginState.origin);
  if (fromState) return fromState;
  const raw = String(portalOrigin || "").trim();
  if (raw) return raw;
  const fromQuota = String(portalQuotaCache?.data?._origin || "").trim();
  if (fromQuota) return fromQuota;
  return "";
}

function normalizeLabel(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function detectPortalOriginsFromTabs() {
  const locals = [];
  const remotes = [];
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs || []) {
      const url = String(tab?.url || "");
      if (!url) continue;
      let origin = "";
      let host = "";
      try {
        const u = new URL(url);
        origin = u.origin;
        host = u.hostname.toLowerCase();
      } catch {
        origin = "";
        host = "";
      }
      if (!origin) continue;
      if (host === "localhost" || host === "127.0.0.1") locals.push(origin);
      if (
        host === "autoapplycv.in" ||
        host.endsWith(".autoapplycv.in") ||
        host === "autoapplycv.vercel.app"
      ) {
        remotes.push(origin);
      }
    }
  } catch {
    // ignore
  }
  const sortByPriority = (items, priority) => {
    const order = new Map(priority.map((origin, idx) => [String(origin || "").trim(), idx]));
    return [...items].sort((a, b) => {
      const aRank = order.has(a) ? Number(order.get(a)) : Number.MAX_SAFE_INTEGER;
      const bRank = order.has(b) ? Number(order.get(b)) : Number.MAX_SAFE_INTEGER;
      return aRank - bRank;
    });
  };
  const sortedRemotes = sortByPriority(remotes, PORTAL_REMOTE_ORIGIN_PRIORITY);
  const localPriority = ["http://localhost:3001", "http://127.0.0.1:3001", "http://localhost:3000", "http://127.0.0.1:3000"];
  const sortedLocals = sortByPriority(locals, localPriority);
  const uniq = new Set();
  const out = [];
  const preferred = normalizePortalOrigin(getPortalOrigin());
  // The dashboard tab the user has open (and used last) is the account they mean; defaults come after it.
  const openFirst = await openPortalTabOrigins();
  for (const o of [...openFirst, preferred, ...sortedRemotes, ...PORTAL_REMOTE_ORIGIN_PRIORITY, ...PORTAL_FALLBACK_ORIGINS, ...sortedLocals]) {
    const key = String(o || "").trim();
    if (!key || uniq.has(key)) continue;
    uniq.add(key);
    out.push(key);
  }
  return out;
}

async function detectPortalOriginFromTabs() {
  try {
    const origins = await detectPortalOriginsFromTabs();
    return origins[0] || "";
  } catch {
    // ignore
  }
  return "";
}

async function refreshPortalScreeningAnswersIntoSettings() {
  const preferred = getPortalOrigin();
  const candidates = preferred ? [preferred, ...(await detectPortalOriginsFromTabs()).filter((o) => o !== preferred)] : await detectPortalOriginsFromTabs();
  for (const origin of candidates) {
    try {
      const res = await fetch(`${origin}/api/user/screening/answers?limit=100&scanLimit=300`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: await portalAuth(),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) continue;

      const items = Array.isArray(body?.data?.answers) ? body.data.answers : [];
      const settings = await getSettings();
      const merged = { ...(settings?.screeningAnswers && typeof settings.screeningAnswers === "object" ? settings.screeningAnswers : {}) };
      for (const item of items) {
        const key = String(item?.questionKey || "").trim();
        const label = String(item?.questionLabel || "").trim();
        const answer = String(item?.answer || "").trim();
        if (!answer) continue;
        if (key) merged[key] = answer;
        if (label) merged[normalizeLabel(label)] = answer;
      }
      await saveSettings({ screeningAnswers: merged });
      setPreferredPortalOrigin(origin, { resetFailures: true });
      return true;
    } catch {
      // try next
    }
  }
  return false;
}

// The dashboard sends job titles only while its Auto Apply page is open with the extension installed. Someone who
// installed it and went straight to LinkedIn had none, and the run applied on LinkedIn's own "jobs" search. So a
// run with no titles reads the saved preferences itself first. Fills only what is empty here.
async function ensurePreferencesFromPortal() {
  const settings = await getSettings();
  if (normalizeArray(settings.searchTerms).length) return settings;
  const res = await getFromPortal("/api/user/screening/answers?limit=1000");
  const items = res.ok && Array.isArray(res.data?.answers) ? res.data.answers : [];
  if (!items.length) return settings;
  const saved = {};
  for (const item of items) {
    const key = String(item?.questionKey || "").trim();
    const answer = String(item?.answer || "").trim();
    if (key && answer) saved[key] = answer;
  }
  const list = (...keys) => {
    for (const key of keys) {
      const values = String(saved[key] || "").split(/[,\n;|]+/).map((v) => v.trim()).filter(Boolean);
      if (values.length) return values;
    }
    return [];
  };
  const mainTitles = list("cp_pref_search_terms", "preferred_job_titles");
  const titles = list("cp_pref_linkedin_search_terms", "cp_pref_search_terms", "preferred_job_titles");
  if (!titles.length) return settings;
  const mainPlaces = list("cp_pref_search_locations", "cp_pref_search_location", "preferred_locations");
  const places = list("cp_pref_linkedin_locations", "cp_pref_search_locations", "cp_pref_search_location", "preferred_locations");
  const years = Number.parseInt(saved.cp_pref_years_of_experience || saved.years_of_experience || "", 10);
  const found = {
    searchTerms: titles,
    searchLocation: places[0] || "",
    filterLocations: places,
    naukriSearchTerms: list("cp_pref_naukri_search_terms").length ? list("cp_pref_naukri_search_terms") : mainTitles,
    naukriLocations: list("cp_pref_naukri_locations").length ? list("cp_pref_naukri_locations") : mainPlaces,
    indeedSearchTerms: list("cp_pref_indeed_search_terms").length ? list("cp_pref_indeed_search_terms") : mainTitles,
    indeedLocations: list("cp_pref_indeed_locations").length ? list("cp_pref_indeed_locations") : mainPlaces,
    // One list: the dashboard's Blacklist / Exclude Keywords plus onboarding's Excluded Keywords (never read before).
    badWords: [...new Map([...list("bad_words", "exclude_keywords"), ...list("cp_pref_excluded_keywords")].map((w) => [w.toLowerCase(), w])).values()],
    blacklistedCompanies: list("cp_pref_excluded_companies", "excluded_companies"),
    onlyCompanies: list("cp_pref_only_companies"),
    onSite: list("cp_pref_work_mode", "remote_onsite_hybrid"),
    jobType: list("cp_pref_job_types", "job_types"),
    experienceLevel: list("cp_pref_experience_levels").filter((v) => !/^any$/i.test(v)),
  };
  const isEmpty = (value) => (Array.isArray(value) ? !value.length : !String(value ?? "").trim());
  const patch = Object.fromEntries(Object.entries(found).filter(([key, value]) => !isEmpty(value) && isEmpty(settings[key])));
  if (years >= 0 && !(Number(settings.currentExperience) >= 0)) patch.currentExperience = years;
  patch.screeningAnswers = { ...saved, ...(settings.screeningAnswers || {}) };
  await pushLog(`Job titles loaded from your dashboard: ${titles.slice(0, 5).join(", ")}`, "info");
  return saveSettings(patch);
}

// Backup only: answers saved on the dashboard reach the extension directly (CP_WEB_SYNC_SETTINGS) and panel
// answers are local. Polling every minute with no end was the biggest source of server calls, so poll every
// 5 minutes and stop 30 minutes after the last new pending question.
const PORTAL_ANSWER_POLL_MINUTES = 5;
const PORTAL_ANSWER_POLL_MAX_MS = 30 * 60 * 1000;
const PORTAL_ANSWER_POLL_STARTED_KEY = "cpPortalAnswerPollStartedAt";
let portalAnswerPollTimer = null;
function ensurePortalAnswerPoller() {
  if (portalAnswerPollTimer) return;
  try {
    chrome.alarms.create("cpPortalAnswerPoll", { periodInMinutes: PORTAL_ANSWER_POLL_MINUTES });
    void chrome.storage.local.set({ [PORTAL_ANSWER_POLL_STARTED_KEY]: Date.now() });
    portalAnswerPollTimer = true;
  } catch {
    // fallback: ignore if alarms permission not available
  }
}

async function reportPendingQuestionsToPortal(questions) {
  const pending = Array.isArray(questions) ? questions.filter(Boolean) : [];
  if (!pending.length) return false;

  const reportedSnap = await chrome.storage.local.get(PORTAL_ISSUE_REPORTED_KEY);
  const reported = reportedSnap?.[PORTAL_ISSUE_REPORTED_KEY] && typeof reportedSnap[PORTAL_ISSUE_REPORTED_KEY] === "object"
    ? { ...reportedSnap[PORTAL_ISSUE_REPORTED_KEY] }
    : {};

  const preferred = getPortalOrigin();
  const candidates = preferred ? [preferred, ...(await detectPortalOriginsFromTabs()).filter((o) => o !== preferred)] : await detectPortalOriginsFromTabs();
  if (!candidates.length) return false;

  let usedOrigin = "";
  for (const origin of candidates) {
    try {
      let unauthorized = false;
      for (const q of pending) {
        const questionKey = String(q?.questionKey || "").trim();
        const questionLabel = String(q?.questionLabel || "").trim();
        const validationMessage = String(q?.validationMessage || "").trim();
        if (!questionKey || !questionLabel) continue;
        const fieldType = String(q?.fieldType || "").trim();
        const hint = String(q?.hint || "").trim();
        const rejectedAnswer = String(q?.rejectedAnswer || "").trim();
        const options = Array.isArray(q?.options) ? q.options.filter(Boolean) : [];
        // A new message, field type or rejected answer is worth reporting again.
        const signature = `${questionLabel}::${validationMessage}::${fieldType}::${rejectedAnswer}::${options.length}`;
        if (reported[questionKey] === signature) continue;

        const res = await fetch(`${origin}/api/user/screening/issues`, {
          method: "POST",
          cache: "no-store",
          credentials: "include",
          headers: { "Content-Type": "application/json", ...(await portalAuth()) },
          body: JSON.stringify({ questionKey, questionLabel, validationMessage, fieldType, options, hint, rejectedAnswer }),
        });
        if (res.status === 401 || res.status === 403) {
          unauthorized = true;
          break;
        }
        if (!res.ok) continue;
        reported[questionKey] = signature;
      }
      if (unauthorized) continue;
      usedOrigin = origin;
      break;
    } catch {
      // try next origin
    }
  }

  if (usedOrigin) {
    setPreferredPortalOrigin(usedOrigin, { resetFailures: true });
    await chrome.storage.local.set({ [PORTAL_ISSUE_REPORTED_KEY]: reported });
    return true;
  }
  return false;
}

// An answer typed in the LinkedIn panel is saved on the user's account too, so the dashboard
// shows it as answered and the question is not asked again on the next job.
async function saveAnswerToPortal({ questionKey, questionLabel, answer, answerType }) {
  const preferred = getPortalOrigin();
  const candidates = preferred ? [preferred, ...(await detectPortalOriginsFromTabs()).filter((o) => o !== preferred)] : await detectPortalOriginsFromTabs();
  let authError = false;
  for (const origin of candidates) {
    try {
      const res = await fetch(`${origin}/api/user/screening/answers`, {
        method: "POST",
        cache: "no-store",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(await portalAuth()) },
        body: JSON.stringify({
          questionKey,
          questionLabel,
          answer,
          answerType: ["text", "boolean", "number", "choice", "multiselect"].includes(answerType) ? answerType : "text",
          source: "extension_capture",
        }),
      });
      if (res.status === 401 || res.status === 403) {
        authError = true;
        continue;
      }
      // 422 = the server refused it as not a real answer (the question copied back): don't retry it.
      if (res.ok || res.status === 422) {
        setPreferredPortalOrigin(origin, { resetFailures: true });
        return { ok: true, authError: false };
      }
    } catch {
      // try the next origin
    }
  }
  return { ok: false, authError };
}

// Answers typed in the panel wait here until the account has them, so a failed upload (offline, not
// logged in to the dashboard, service worker restarted) is retried instead of lost.
const ANSWER_UPLOAD_QUEUE_KEY = "cpAnswerUploadQueue";
const ANSWER_UPLOAD_ALARM = "cpAnswerUploadRetry";
const ANSWER_UPLOAD_AUTH_PAUSE_KEY = "cpAnswerUploadAuthPauseUntil";
const MAX_ANSWER_UPLOAD_ATTEMPTS = 5;

async function queueAnswerUpload(item) {
  const snap = await chrome.storage.local.get(ANSWER_UPLOAD_QUEUE_KEY);
  const queue = Array.isArray(snap[ANSWER_UPLOAD_QUEUE_KEY]) ? snap[ANSWER_UPLOAD_QUEUE_KEY] : [];
  const next = [...queue.filter((q) => q.questionKey !== item.questionKey), { ...item, attempts: 0 }].slice(-100);
  await chrome.storage.local.set({ [ANSWER_UPLOAD_QUEUE_KEY]: next, [ANSWER_UPLOAD_AUTH_PAUSE_KEY]: 0 });
}

async function flushAnswerUploads() {
  const snap = await chrome.storage.local.get([ANSWER_UPLOAD_QUEUE_KEY, ANSWER_UPLOAD_AUTH_PAUSE_KEY]);
  const pauseUntil = Number(snap[ANSWER_UPLOAD_AUTH_PAUSE_KEY] || 0);
  if (Date.now() < pauseUntil) {
    return 0; // Paused due to 401/403: avoid hammering the server while logged out
  }

  const queue = Array.isArray(snap[ANSWER_UPLOAD_QUEUE_KEY]) ? snap[ANSWER_UPLOAD_QUEUE_KEY] : [];
  if (!queue.length) {
    try { chrome.alarms.clear(ANSWER_UPLOAD_ALARM); } catch { /* alarms unavailable */ }
    return 0;
  }
  const failed = [];
  let hadAuthError = false;

  for (const [index, item] of queue.entries()) {
    const res = await saveAnswerToPortal(item);
    if (res.ok) continue;
    if (res.authError) {
      // Signed out: keep every answer for later (not counted as a failed try) instead of asking for each one.
      hadAuthError = true;
      failed.push(...queue.slice(index));
      break;
    }

    const attempts = (Number(item.attempts) || 0) + 1;
    if (attempts < MAX_ANSWER_UPLOAD_ATTEMPTS) {
      failed.push({ ...item, attempts });
    } else {
      console.warn("[AutoApplyCV] Dropping answer upload after 5 failed attempts:", item.questionKey);
    }
  }

  // Keep anything queued while this ran, drop what was uploaded or exceeded attempts limit.
  const latest = await chrome.storage.local.get(ANSWER_UPLOAD_QUEUE_KEY);
  const current = Array.isArray(latest[ANSWER_UPLOAD_QUEUE_KEY]) ? latest[ANSWER_UPLOAD_QUEUE_KEY] : [];
  const stillQueued = current
    .filter((q) => !queue.some((o) => o.questionKey === q.questionKey))
    .concat(failed);
  await chrome.storage.local.set({ [ANSWER_UPLOAD_QUEUE_KEY]: stillQueued });

  if (hadAuthError) {
    // 30 minute cooldown when unauthenticated / 401: don't hammer the portal continuously
    const authPauseMs = 30 * 60 * 1000;
    await chrome.storage.local.set({ [ANSWER_UPLOAD_AUTH_PAUSE_KEY]: Date.now() + authPauseMs });
    try { chrome.alarms.clear(ANSWER_UPLOAD_ALARM); } catch {}
    return queue.length - failed.length;
  }

  try {
    if (stillQueued.length) chrome.alarms.create(ANSWER_UPLOAD_ALARM, { periodInMinutes: 5 });
    else chrome.alarms.clear(ANSWER_UPLOAD_ALARM);
  } catch {
    // alarms unavailable: the next saved answer retries the queue
  }
  return queue.length - failed.length;
}

async function getPortalCooldown() {
  const snap = await chrome.storage.local.get(PORTAL_SYNC_COOLDOWN_KEY);
  const raw = snap?.[PORTAL_SYNC_COOLDOWN_KEY] || {};
  const until = Number(raw.untilMs || 0);
  return {
    untilMs: Number.isFinite(until) ? until : 0,
    reason: String(raw.reason || ""),
  };
}

async function setPortalCooldown(ms, reason) {
  const untilMs = Date.now() + Math.max(0, Number(ms || 0));
  await chrome.storage.local.set({ [PORTAL_SYNC_COOLDOWN_KEY]: { untilMs, reason: String(reason || "") } });
}

async function clearPortalCooldown() {
  await chrome.storage.local.set({ [PORTAL_SYNC_COOLDOWN_KEY]: { untilMs: 0, reason: "" } });
}

function buildPortalImportEntryId(entry) {
  const normalized = entry && typeof entry === "object" ? entry : {};
  const data = normalized.data && typeof normalized.data === "object" ? normalized.data : {};
  const outcomeType = String(normalized.outcomeType || "SKIPPED").toUpperCase();
  const ts = String(normalized.ts || "").trim();
  const stableJobId =
    extractLinkedInJobId(data.jobId) ||
    extractLinkedInJobId(data.externalJobId) ||
    extractLinkedInJobId(data.jobUrl) ||
    extractLinkedInJobId(data.pageUrl) ||
    String(data.jobId || data.externalJobId || "").trim();
  const reasonCode = String(data.reasonCode || "").trim().toUpperCase();
  return `${EXTENSION_PROVIDER}:${outcomeType}:${stableJobId || "unknown"}:${reasonCode || "na"}:${ts || nowIso()}`;
}

function normalizePortalImportEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const outcomeType = String(entry.outcomeType || "SKIPPED").trim().toUpperCase();
  const ts = String(entry.ts || "").trim() || nowIso();
  const rawData = entry.data && typeof entry.data === "object" ? entry.data : {};
  const data = {
    ...rawData,
    provider: String(rawData.provider || entry.provider || EXTENSION_PROVIDER).trim().toLowerCase() || EXTENSION_PROVIDER,
  };
  const normalized = {
    ts,
    outcomeType,
    data,
    provider: data.provider,
    entryId: String(entry.entryId || "").trim(),
  };
  if (!normalized.entryId) {
    normalized.entryId = buildPortalImportEntryId(normalized);
  }
  return normalized;
}

function dedupePortalImportEntries(entries) {
  const map = new Map();
  for (const raw of Array.isArray(entries) ? entries : []) {
    const normalized = normalizePortalImportEntry(raw);
    if (!normalized) continue;
    map.set(normalized.entryId, normalized);
  }
  return Array.from(map.values());
}

async function getPortalQueue() {
  const snap = await chrome.storage.local.get(PORTAL_IMPORT_QUEUE_KEY);
  const raw = snap?.[PORTAL_IMPORT_QUEUE_KEY];
  const deduped = dedupePortalImportEntries(Array.isArray(raw) ? raw : []);
  if (Array.isArray(raw) && raw.length !== deduped.length) {
    await chrome.storage.local.set({ [PORTAL_IMPORT_QUEUE_KEY]: deduped });
  }
  return deduped;
}

async function setPortalQueue(queue) {
  const trimmed = dedupePortalImportEntries(Array.isArray(queue) ? queue : []).slice(-1500);
  await chrome.storage.local.set({ [PORTAL_IMPORT_QUEUE_KEY]: trimmed });
  return trimmed;
}

async function enqueuePortalImport(entry) {
  const normalized = normalizePortalImportEntry(entry);
  if (!normalized) return;
  const queue = await getPortalQueue();
  if (queue.find((item) => String(item?.entryId || "") === normalized.entryId)) return;
  queue.push(normalized);
  await setPortalQueue(queue);
  await schedulePortalImports(queue);
}

// ── Grouped results (Vercel limits; 2026-12-16 logs: /api/extension/import = 34% of all calls, one per job seen) ──
// Only APPLIED uses up free applies / Hires, so it is sent at once and takes everything waiting with it. Skipped,
// failed and external jobs (over 90% of results) wait for that, for a full batch, or for the 5-minute alarm. An alarm,
// not a timer: Chrome stops this service worker after ~30s idle. The queue itself is in chrome.storage.
const PORTAL_IMPORT_BATCH = 50;
const PORTAL_IMPORT_ALARM = "cpPortalImportFlush";
const PORTAL_IMPORT_WAIT_MINUTES = 5;
const isUrgentImport = (entry) => entry?.outcomeType === "APPLIED";

async function schedulePortalImports(queue) {
  if (!queue.length) return;
  if (queue.some(isUrgentImport) || queue.length >= PORTAL_IMPORT_BATCH) flushPortalImportsSoon();
  // Also the retry when a sync fails or is in its cooldown.
  const existing = await chrome.alarms.get(PORTAL_IMPORT_ALARM).catch(() => null);
  if (!existing) chrome.alarms.create(PORTAL_IMPORT_ALARM, { delayInMinutes: PORTAL_IMPORT_WAIT_MINUTES });
}

let portalFlushTimer = null;
function flushPortalImportsSoon() {
  if (portalFlushTimer) return;
  portalFlushTimer = setTimeout(() => {
    portalFlushTimer = null;
    void flushPortalImports();
  }, 800);
}

/**
 * The Hires / plan quota from the portal. force: true after Hires were charged (always a fresh read).
 * Otherwise a recent answer is reused, concurrent callers share one request, and a logged-out pause is kept.
 */
async function refreshPortalQuota({ force = false } = {}) {
  if (!force) {
    // After a service-worker restart the in-memory copy is gone: the stored one (with its time) still counts.
    if (!portalQuotaCache?.data) await restorePortalQuotaFromStorage();
    if (portalQuotaFresh()) return true;
    if (await portalLoggedOutPaused()) return restorePortalQuotaFromStorage();
  }
  if (portalQuotaInFlight) return portalQuotaInFlight;
  portalQuotaInFlight = fetchPortalQuotaNow().finally(() => {
    portalQuotaInFlight = null;
  });
  return portalQuotaInFlight;
}

async function fetchPortalQuotaNow() {
  const preferred = getPortalOrigin();
  // Open dashboard tabs first, then every known address (the dashboard tab may be closed).
  const candidates = [...new Set([preferred, ...(await detectPortalOriginsFromTabs().catch(() => [])), ...PORTAL_FALLBACK_ORIGINS].filter(Boolean))];
  const settings = await getSettings().catch(() => null);
  let reached = 0;
  let notSignedIn = 0;
  for (const origin of candidates) {
    try {
      const res = await fetch(`${origin}/api/user/quota`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: portalAuthHeaders(settings),
        signal: AbortSignal.timeout(10000),
      });
      reached += 1;
      if (res.status === 401 || res.status === 403) notSignedIn += 1;
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) continue;
      setPortalQuota({ ...(body.data || {}), _origin: origin });
      setPreferredPortalOrigin(origin, { resetFailures: true });
      return true;
    } catch {
      // try next origin
    }
  }
  // Every portal we reached says "not signed in": pause these checks for a few minutes.
  if (reached > 0 && notSignedIn === reached) setPortalLoggedOut(true);
  // Dashboard not reachable right now: use the last plan we saw (a Starter user stays unlimited).
  return restorePortalQuotaFromStorage();
}

async function flushPortalImports() {
  if (portalImportInFlight) return;
  const cooldown = await getPortalCooldown();
  if (Date.now() < cooldown.untilMs) return;

  const queue = await getPortalQueue();
  if (!queue.length) return;

  portalImportInFlight = true;
  const preferred = getPortalOrigin();
  const candidates = preferred ? [preferred, ...(await detectPortalOriginsFromTabs()).filter((o) => o !== preferred)] : await detectPortalOriginsFromTabs();
  try {
    if (!candidates.length) {
      // Don't spam errors if the portal isn't open / origin unknown yet.
      await setPortalCooldown(60 * 1000, "NO_PORTAL_ORIGIN");
      return;
    }
    const batch = [...queue.filter(isUrgentImport), ...queue.filter((e) => !isUrgentImport(e))].slice(0, PORTAL_IMPORT_BATCH);

    let lastStatus = 0;
    let lastNotFound = false;
    let authFailed = false;
    let networkFailed = false;
    const statusByOrigin = [];
    const notFoundOrigins = [];
    const authOrigins = [];
    const processImportResponse = async (origin, status, body, label = "") => {
      lastStatus = status;
      statusByOrigin.push(`${origin}=${status}${label}`);
      if (status === 401 || status === 403) {
        authFailed = true;
        authOrigins.push(origin);
        if (preferred && origin === preferred) await markPortalOriginFailure(origin);
        return "continue";
      }
      if (status === 404) {
        lastNotFound = true;
        notFoundOrigins.push(origin);
        if (preferred && origin === preferred) await markPortalOriginFailure(origin);
        return "continue";
      }
      if (!status) return "fallback";
      if (!body?.success) {
        if (preferred && origin === preferred) await markPortalOriginFailure(origin);
        await pushLog(`Portal sync failed on ${origin} (HTTP ${status}). Will retry.`, "warn");
        await setPortalCooldown(30 * 1000, "HTTP_ERROR");
        return "stop";
      }
      await finalizePortalImportSuccess(origin, body, batch);
      return "success";
    };
    for (const origin of candidates) {
      const bridgeResult = await importPortalBatchViaDashboardTab(origin, batch);
      if (bridgeResult.attempted && bridgeResult.status > 0) {
        const bridgeOutcome = await processImportResponse(origin, bridgeResult.status, bridgeResult.body, ":bridge");
        if (bridgeOutcome === "success" || bridgeOutcome === "stop") return;
        if (bridgeOutcome === "continue") continue;
      }
      try {
        const res = await fetch(`${origin}/api/extension/import`, {
          method: "POST",
          cache: "no-store",
          credentials: "include",
          headers: { "Content-Type": "application/json", ...(await portalAuth()) },
          body: JSON.stringify({ entries: batch }),
        });
        const body = await res.json().catch(() => null);
        const directOutcome = await processImportResponse(origin, res.status, body);
        if (directOutcome === "success" || directOutcome === "stop") return;
        if (directOutcome === "continue") {
          continue; // try another origin (common when both prod + localhost are open)
        }
        if (directOutcome === "fallback") {
          return;
        }
      } catch {
        networkFailed = true;
        statusByOrigin.push(`${origin}=NETWORK_ERROR`);
        if (preferred && origin === preferred) await markPortalOriginFailure(origin);
        continue;
      }
    }

    if (authFailed) {
      const authHint = authOrigins.length ? ` (${authOrigins.join(", ")})` : "";
      const attemptHint = statusByOrigin.length ? ` Attempts: ${statusByOrigin.join(" | ")}` : "";
      await pushLog(`Portal sync needs login${authHint}. Open dashboard once to sync and deduct Hires.${attemptHint}`, "warn");
      await setPortalCooldown(10 * 60 * 1000, "AUTH_REQUIRED");
      return;
    }
    if (lastNotFound) {
      const originsHint = notFoundOrigins.length ? ` (${notFoundOrigins.join(", ")})` : "";
      await pushLog(`Portal sync endpoint not found (404)${originsHint}. Check dashboard URL/port and keep it open once.`, "warn");
      await setPortalCooldown(5 * 60 * 1000, "NOT_FOUND");
      return;
    }
    if (networkFailed) {
      await pushLog("Portal sync network issue. Will retry shortly.", "warn");
      await setPortalCooldown(30 * 1000, "NETWORK_ERROR");
      return;
    }
    await pushLog(`Portal sync failed (HTTP ${lastStatus || "?"}). Will retry.`, "warn");
    await setPortalCooldown(30 * 1000, "HTTP_ERROR");
  } catch {
    await setPortalCooldown(30 * 1000, "NETWORK_ERROR");
  } finally {
    portalImportInFlight = false;
    // Continue draining if more applies or another full batch is queued.
    await schedulePortalImports(await getPortalQueue());
  }
}

const HISTORY_KEY_MAP = {
  APPLIED: "cpAppliedHistory",
  FAILED: "cpFailedHistory",
  EXTERNAL: "cpExternalHistory",
  SKIPPED: "cpSkippedHistory"
};

function emptyRunCounts() {
  return {
    applied: 0,
    skipped: 0,
    failed: 0,
    external: 0,
    submitted: 0,
  };
}

function normalizeCount(value) {
  return Math.max(0, Math.floor(Number(value || 0)));
}

function normalizeRunCounts(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    applied: normalizeCount(source.applied),
    skipped: normalizeCount(source.skipped),
    failed: normalizeCount(source.failed),
    external: normalizeCount(source.external),
    submitted: normalizeCount(source.submitted),
  };
}

function normalizeRunOutcome(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    ts: String(raw.ts || ""),
    outcomeType: String(raw.outcomeType || "").toUpperCase(),
    reasonCode: String(raw.reasonCode || "").toUpperCase(),
    jobId: String(raw.jobId || ""),
    title: String(raw.title || "").trim(),
    company: String(raw.company || "").trim(),
    entryId: String(raw.entryId || "").trim(),
  };
}

function normalizeRunSummary(raw) {
  if (!raw || typeof raw !== "object") return null;
  const runId = String(raw.runId || raw.startedAt || "").trim();
  if (!runId) return null;
  const startedAt = String(raw.startedAt || runId).trim() || runId;
  return {
    runId,
    startedAt,
    endedAt: raw.endedAt ? String(raw.endedAt) : null,
    lastUpdatedAt: String(raw.lastUpdatedAt || startedAt || nowIso()),
    counts: normalizeRunCounts(raw.counts),
    lastOutcome: normalizeRunOutcome(raw.lastOutcome),
  };
}

function sortRunSummaries(runs) {
  return [...runs].sort((a, b) => {
    const aTime = new Date(String(a?.startedAt || a?.runId || 0)).getTime();
    const bTime = new Date(String(b?.startedAt || b?.runId || 0)).getTime();
    return aTime - bTime;
  });
}

async function getRunSummariesState() {
  const snapshot = await chrome.storage.local.get(RUN_SUMMARY_STORAGE_KEY);
  const raw = snapshot?.[RUN_SUMMARY_STORAGE_KEY] || {};
  const runs = sortRunSummaries(
    (Array.isArray(raw.runs) ? raw.runs : [])
      .map((entry) => normalizeRunSummary(entry))
      .filter(Boolean)
      .slice(-MAX_RUN_SUMMARIES)
  );
  const currentRunId = String(raw.currentRunId || "").trim();
  return {
    currentRunId: currentRunId && runs.some((entry) => entry.runId === currentRunId) ? currentRunId : null,
    runs,
    updatedAt: String(raw.updatedAt || ""),
  };
}

async function setRunSummariesState(next) {
  const runs = sortRunSummaries(
    (Array.isArray(next?.runs) ? next.runs : [])
      .map((entry) => normalizeRunSummary(entry))
      .filter(Boolean)
      .slice(-MAX_RUN_SUMMARIES)
  );
  const payload = {
    currentRunId: String(next?.currentRunId || "").trim() || null,
    runs,
    updatedAt: String(next?.updatedAt || nowIso()),
  };
  if (payload.currentRunId && !runs.some((entry) => entry.runId === payload.currentRunId)) {
    payload.currentRunId = null;
  }
  await chrome.storage.local.set({ [RUN_SUMMARY_STORAGE_KEY]: payload });
  return payload;
}

function findRunSummary(store, runId) {
  const key = String(runId || "").trim();
  if (!key) return null;
  return (Array.isArray(store?.runs) ? store.runs : []).find((entry) => entry.runId === key) || null;
}

async function upsertRunSummary(runId, updater) {
  const key = String(runId || "").trim();
  if (!key) return null;
  const store = await getRunSummariesState();
  const existing = findRunSummary(store, key) || {
    runId: key,
    startedAt: key,
    endedAt: null,
    lastUpdatedAt: key,
    counts: emptyRunCounts(),
    lastOutcome: null,
  };
  const nextSummary = normalizeRunSummary(
    typeof updater === "function" ? updater(existing, store) : existing
  );
  if (!nextSummary) return null;
  const nextRuns = [...store.runs.filter((entry) => entry.runId !== key), nextSummary];
  const nextStore = await setRunSummariesState({
    ...store,
    runs: nextRuns,
    updatedAt: nowIso(),
  });
  return findRunSummary(nextStore, key);
}

async function activateRunSummary(runId, startedAt = runId) {
  const key = String(runId || "").trim();
  if (!key) return null;
  const summary = await upsertRunSummary(key, (existing) => ({
    ...existing,
    runId: key,
    startedAt: String(startedAt || key).trim() || key,
    endedAt: null,
    lastUpdatedAt: nowIso(),
  }));
  const store = await getRunSummariesState();
  await setRunSummariesState({
    ...store,
    currentRunId: key,
    updatedAt: nowIso(),
  });
  return summary;
}

async function finishRunSummary(runId, endedAt = nowIso()) {
  const key = String(runId || "").trim();
  if (!key) return null;
  const summary = await upsertRunSummary(key, (existing) => ({
    ...existing,
    endedAt: String(endedAt || nowIso()),
    lastUpdatedAt: nowIso(),
  }));
  const store = await getRunSummariesState();
  if (store.currentRunId === key) {
    await setRunSummariesState({
      ...store,
      currentRunId: null,
      updatedAt: nowIso(),
    });
  }
  return summary;
}

function getCurrentRunSummary(store, state) {
  const startedAt = String(state?.startedAt || "").trim();
  if (startedAt) return findRunSummary(store, startedAt);
  if (store?.currentRunId) return findRunSummary(store, store.currentRunId);
  return null;
}

function withDurableRunCounts(state, runSummary) {
  const next = { ...(state || {}) };
  const counts = runSummary?.counts;
  if (!counts) return next;
  next.applied = Math.max(normalizeCount(next.applied), normalizeCount(counts.applied));
  next.skipped = Math.max(
    normalizeCount(next.skipped),
    normalizeCount(counts.skipped) + normalizeCount(counts.external)
  );
  next.failed = Math.max(normalizeCount(next.failed), normalizeCount(counts.failed));
  return next;
}

const DEFAULT_STATE = {
  running: false,
  paused: false,
  startedAt: null,
  applied: 0,
  skipped: 0,
  failed: 0,
  logs: [],
  lastError: null
};

const DEFAULT_SETTINGS = {
  settingsSchemaVersion: SETTINGS_SCHEMA_VERSION,
  apiBaseUrl: "http://localhost:5000/api",
  authToken: "",
  enableBackendSync: false,
  aiAnswerPath: "/ai/answer",
  dryRun: true,
  autoSubmit: false,
  liveModeAcknowledged: true,
  autoResumeOnAnswer: true,
  runNonStop: false,
  alternateSortBy: false,
  cycleDatePosted: false,
  stopDateCycleAt24hr: true,
  // Per-run caps. Free plan is still limited by daily free credits, not this.
  maxApplicationsPerRun: 200,
  maxSkipsPerRun: 200,
  switchNumber: 30,
  searchLocation: "",
  searchTerms: [],
  randomizeSearchOrder: false,
  sortBy: "",
  datePosted: "Past week",
  // Search radius in miles (5, 10, 25, 50, 100); empty keeps LinkedIn's own default (25 miles = 40 km).
  distance: "",
  maxApplicants: 0, // skip jobs with more applicants than this; 0 = any number
  easyApplyOnly: true,
  salary: "",
  experienceLevel: [],
  jobType: [],
  onSite: [],
  companies: [],
  filterLocations: [],
  industry: [],
  jobFunction: [],
  jobTitles: [],
  benefits: [],
  commitments: [],
  under10Applicants: false,
  inYourNetwork: false,
  fairChanceEmployer: false,
  debugMode: false,
  blacklistedCompanies: [],
  onlyCompanies: [], // empty = any company
  aboutCompanyBadWords: [],
  aboutCompanyGoodWords: [],
  badWords: [],
  currentExperience: -1,
  didMasters: false,
  securityClearance: false,
  followCompanies: false,
  pauseBeforeSubmit: false,
  pauseAtFailedQuestion: true,
  overwritePreviousAnswers: false,
  manualAnswerWaitMs: 45000,
  submitRateMinSec: 40,
  submitRateMaxSec: 70,
  currentCity: "",
  contactEmail: "",
  phoneNumber: "",
  phoneCountryCode: "",
  marketingConsent: "Yes",
  requireVisa: "No",
  usCitizenship: "",
  veteranStatus: "",
  disabilityStatus: "",
  gender: "",
  ethnicity: "",
  yearsOfExperienceAnswer: "",
  desiredSalary: "",
  currentCtc: "",
  noticePeriodDays: "",
  linkedinUrl: "",
  websiteUrl: "",
  recentEmployer: "",
  confidenceLevel: "",
  linkedinHeadline: "",
  linkedinSummary: "",
  coverLetter: "",
  firstName: "",
  middleName: "",
  lastName: "",
  fullName: "",
  streetAddress: "",
  stateRegion: "",
  postalCode: "",
  country: "",
  screeningAnswers: {}
};

let didSettingsMigration = false;

function nowIso() {
  return new Date().toISOString();
}

function currentUtcDateKey() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function nextUtcMidnightIso() {
  const next = new Date();
  next.setUTCDate(next.getUTCDate() + 1);
  next.setUTCHours(0, 0, 0, 0);
  return next.toISOString();
}

async function getDailyCapState() {
  const dayKey = currentUtcDateKey();
  const snapshot = await chrome.storage.local.get(DAILY_CAP_STORAGE_KEY);
  const raw = snapshot?.[DAILY_CAP_STORAGE_KEY] || {};
  const existingDay = String(raw.dayKey || "");
  const usedRaw = Number(raw.used || 0);
  const capRaw = Number(raw.cap || EXT_DAILY_CAP);
  if (existingDay !== dayKey) {
    const reset = {
      dayKey,
      used: 0,
      cap: EXT_DAILY_CAP,
      resetAt: nextUtcMidnightIso(),
      updatedAt: nowIso(),
    };
    await chrome.storage.local.set({ [DAILY_CAP_STORAGE_KEY]: reset });
    return reset;
  }
  const normalized = {
    dayKey,
    used: Math.max(0, Math.floor(usedRaw)),
    cap: Math.max(1, Math.floor(capRaw || EXT_DAILY_CAP)),
    resetAt: String(raw.resetAt || nextUtcMidnightIso()),
    updatedAt: String(raw.updatedAt || nowIso()),
  };
  return normalized;
}

async function setDailyCapUsed(nextUsed) {
  const current = await getDailyCapState();
  const updated = {
    ...current,
    used: Math.max(0, Math.min(current.cap, Math.floor(nextUsed))),
    updatedAt: nowIso(),
  };
  await chrome.storage.local.set({ [DAILY_CAP_STORAGE_KEY]: updated });
  return updated;
}

function sanitizeApiBaseUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function normalizeArray(value) {
  if (Array.isArray(value)) {
    return value.map((v) => String(v || "").trim()).filter(Boolean);
  }
  const raw = String(value || "").trim();
  if (!raw) return [];
  return raw
    .split(/[\n,]/g)
    .map((v) => v.trim())
    .filter(Boolean);
}

function hasWords(label, words) {
  return words.every((word) => label.includes(word));
}

function isGeneralExperienceLabel(n) {
  if (/\d/.test(n)) return false; // "3+ years", "2-4 years": a yes / no about a minimum
  // "Total years of experience", "Overall IT experience" (not "total experience in Kafka").
  if (/\b(total|overall)\b/.test(n)) return !/\b(total|overall)\b.*\b(in|with|on|using)\b/.test(n);
  return /^(how many )?(years? (of )?)?(work |professional )?experience( in years)?( do you (currently )?have)?$/.test(n);
}

/** True when the answer is the question copied back (same rule as src/lib/screening-answer-guard.ts). */
function cpIsEchoAnswer(question, answer) {
  const compact = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const q = compact(question);
  const a = compact(answer);
  if (a.length <= 12 || !q) return false;
  if (a === q) return true;
  if (q.includes(a) && a.length * 5 >= q.length * 4) return true;
  if (a.includes(q) && a.length * 10 <= q.length * 13) return true;
  return false;
}

/** Not a real answer: the question copied back, a bare unit, or "Skip". */
function cpIsBadAnswer(question, answer) {
  const text = String(answer ?? "").trim();
  if (!text) return true;
  if (/^(skip|annually|monthly|yearly|weekly|hourly|per annum|lakhs?|lacs?|inr|rupees)$/i.test(text)) return true;
  return cpIsEchoAnswer(question, text);
}

function canonicalScreeningKey(label) {
  const n = normalizeLabel(label);
  if (!n) return "";
  if (n === "full name" || n === "full legal name" || n === "legal name") return "full_name";
  if (n === "first name" || n === "given name") return "first_name";
  if (n === "last name" || n === "family name" || n === "surname") return "last_name";
  if (n === "email" || n === "email address") return "email_address";
  if (n === "phone" || n === "phone number" || n === "mobile phone" || n === "mobile phone number" || n === "contact number") {
    return "phone_number";
  }
  if (n.includes("linkedin") && (n.includes("profile") || n.includes("url"))) return "linkedin_url";
  if (n.includes("portfolio") && (n.includes("url") || n.includes("website") || n.includes("site") || n === "portfolio")) {
    return "portfolio_url";
  }
  if (n === "current city" || n === "city" || n.includes("location city") || n.includes("city state")) {
    return "current_city";
  }
  if (n === "state" || n === "state region" || n === "region") return "state_region";
  if (n === "country") return "country";
  if (
    (hasWords(n, ["authorized", "work"]) || hasWords(n, ["eligible", "work"]) || hasWords(n, ["work", "authorization"])) &&
    (n.includes("united states") || n.includes("u s") || n.includes("us"))
  ) {
    return "work_authorization_us";
  }
  if (hasWords(n, ["visa", "sponsorship"]) || hasWords(n, ["require", "sponsorship"])) {
    return "visa_sponsorship_required";
  }
  if (n.includes("onsite") || n.includes("on site")) return "comfortable_working_onsite";
  if (n.includes("commut")) return "comfortable_commuting";
  if (n.includes("relocat")) return "comfortable_relocation";
  if ((n.includes("salary") || n.includes("compensation") || n.includes("pay")) && n.includes("expect")) {
    return "expected_salary";
  }
  // Only the general question ("Years of experience", "Total experience"): "How many years of Kafka?" or
  // "Do you have 15+ years in delivery?" used to read (and overwrite) the user's total years.
  if (n.includes("year") && n.includes("experience") && isGeneralExperienceLabel(n)) return "years_of_experience";
  if (n.includes("bachelor") && n.includes("degree")) return "bachelors_degree_completed";
  if (n.includes("english") && n.includes("proficiency")) return "english_proficiency";
  if (n.includes("confidence") && n.includes("level")) return "cp_pref_confidence_level";
  if (n.includes("notice") && n.includes("period")) return "notice_period_days";
  if (n.includes("start") && n.includes("date")) return "start_date_availability";
  return n.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 120);
}

function questionKeyFromLabel(label) {
  return canonicalScreeningKey(label);
}

function resolveScreeningAnswer(screeningAnswers, questionLabel) {
  const source = screeningAnswers && typeof screeningAnswers === "object" ? screeningAnswers : {};
  const raw = String(questionLabel || "").trim();
  const norm = normalizeLabel(raw);
  const key = questionKeyFromLabel(raw);

  const directCandidates = [raw, key, norm];
  for (const candidate of directCandidates) {
    if (!candidate) continue;
    const value = String(source[candidate] || "").trim();
    if (value) return value;
  }
  for (const [k, value] of Object.entries(source)) {
    const answer = String(value || "").trim();
    if (!answer) continue;
    if (normalizeLabel(k) === norm) return answer;
  }
  return "";
}

async function getState() {
  const { cpState } = await chrome.storage.local.get("cpState");
  return { ...DEFAULT_STATE, ...(cpState || {}) };
}

async function setState(next) {
  await chrome.storage.local.set({ cpState: next });
  return next;
}

async function getSettings() {
  const { cpSettings } = await chrome.storage.local.get("cpSettings");
  const merged = {
    ...DEFAULT_SETTINGS,
    ...(cpSettings || {}),
    settingsSchemaVersion: Number(cpSettings?.settingsSchemaVersion ?? DEFAULT_SETTINGS.settingsSchemaVersion ?? 0),
    apiBaseUrl: sanitizeApiBaseUrl(cpSettings?.apiBaseUrl ?? DEFAULT_SETTINGS.apiBaseUrl),
    searchTerms: normalizeArray(cpSettings?.searchTerms ?? DEFAULT_SETTINGS.searchTerms),
    experienceLevel: normalizeArray(cpSettings?.experienceLevel ?? DEFAULT_SETTINGS.experienceLevel),
    jobType: normalizeArray(cpSettings?.jobType ?? DEFAULT_SETTINGS.jobType),
    onSite: normalizeArray(cpSettings?.onSite ?? DEFAULT_SETTINGS.onSite),
    companies: normalizeArray(cpSettings?.companies ?? DEFAULT_SETTINGS.companies),
    filterLocations: normalizeArray(cpSettings?.filterLocations ?? DEFAULT_SETTINGS.filterLocations),
    industry: normalizeArray(cpSettings?.industry ?? DEFAULT_SETTINGS.industry),
    jobFunction: normalizeArray(cpSettings?.jobFunction ?? DEFAULT_SETTINGS.jobFunction),
    jobTitles: normalizeArray(cpSettings?.jobTitles ?? DEFAULT_SETTINGS.jobTitles),
    benefits: normalizeArray(cpSettings?.benefits ?? DEFAULT_SETTINGS.benefits),
    commitments: normalizeArray(cpSettings?.commitments ?? DEFAULT_SETTINGS.commitments),
    blacklistedCompanies: normalizeArray(cpSettings?.blacklistedCompanies ?? DEFAULT_SETTINGS.blacklistedCompanies),
    onlyCompanies: normalizeArray(cpSettings?.onlyCompanies ?? DEFAULT_SETTINGS.onlyCompanies),
    aboutCompanyBadWords: normalizeArray(cpSettings?.aboutCompanyBadWords ?? DEFAULT_SETTINGS.aboutCompanyBadWords),
    aboutCompanyGoodWords: normalizeArray(cpSettings?.aboutCompanyGoodWords ?? DEFAULT_SETTINGS.aboutCompanyGoodWords),
    badWords: normalizeArray(cpSettings?.badWords ?? DEFAULT_SETTINGS.badWords)
  };
  // Answers that are the question copied back (keys are the question label / key) are never used.
  if (merged.screeningAnswers && typeof merged.screeningAnswers === "object") {
    const clean = {};
    for (const [key, value] of Object.entries(merged.screeningAnswers)) {
      if (!cpIsBadAnswer(String(key).replace(/_/g, " "), value)) clean[key] = value;
    }
    merged.screeningAnswers = clean;
  }

  // One-time migration: older builds forced maxApplicationsPerRun to 3.
  // Raise the default so paid Hires / Starter users don't stop after 3 applications per run.
  if (!didSettingsMigration) {
    didSettingsMigration = true;
    const currentVersion = Number(merged.settingsSchemaVersion || 0);
    const patch = {};
    if (currentVersion < SETTINGS_SCHEMA_VERSION) {
      patch.settingsSchemaVersion = SETTINGS_SCHEMA_VERSION;
      const rawMax = Number(merged.maxApplicationsPerRun ?? 0);
      if (!Number.isFinite(rawMax) || rawMax <= 3) {
        patch.maxApplicationsPerRun = 200;
      }
      // Keep debug off by default unless the user explicitly enabled it.
      if (cpSettings && typeof cpSettings.debugMode === "undefined") {
        patch.debugMode = false;
      }
    }
    if (Object.keys(patch).length > 0) {
      try {
        await chrome.storage.local.set({ cpSettings: { ...(cpSettings || {}), ...patch } });
        return { ...merged, ...patch };
      } catch {
        // ignore storage failures; merged fallback is still safe
      }
    }
  }

  return merged;
}

function apiHeaders(settings) {
  const headers = {
    "Content-Type": "application/json"
  };
  const token = String(settings?.authToken || "").trim();
  if (token) {
    headers.Authorization = token.toLowerCase().startsWith("bearer ") ? token : `Bearer ${token}`;
  }
  return headers;
}

async function postToApi(settings, path, payload) {
  if (!settings?.enableBackendSync) {
    return { ok: false, skipped: true, error: "backend sync disabled" };
  }
  const baseUrl = sanitizeApiBaseUrl(settings.apiBaseUrl);
  if (!baseUrl) {
    return { ok: false, skipped: true, error: "api base url missing" };
  }
  const normalizedPath = String(path || "").startsWith("/") ? path : `/${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}${normalizedPath}`, {
      method: "POST",
      headers: apiHeaders(settings),
      body: JSON.stringify(payload || {}),
      signal: controller.signal
    });
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return {
      ok: response.ok,
      status: response.status,
      body,
      error: response.ok ? null : body?.error || `HTTP ${response.status}`
    };
  } catch (error) {
    return { ok: false, error: error?.message || String(error) };
  } finally {
    clearTimeout(timer);
  }
}

async function pushLog(message, level = "info", meta = undefined) {
  const state = await getState();
  const entry = { ts: nowIso(), level, message, meta };
  const logs = [...(state.logs || []), entry].slice(-MAX_LOG_ENTRIES);
  await setState({ ...state, logs });

  const settings = await getSettings();
  void postToApi(settings, "/extension/logs", {
    ...entry,
    state: {
      running: state.running,
      paused: state.paused,
      applied: state.applied,
      skipped: state.skipped,
      failed: state.failed
    }
  });

  return entry;
}

function summarizeHistoryForExport(histories, startedAt, currentRunSummary = null) {
  const applied = Array.isArray(histories?.applied) ? histories.applied : [];
  const skipped = Array.isArray(histories?.skipped) ? histories.skipped : [];
  const failed = Array.isArray(histories?.failed) ? histories.failed : [];
  const external = Array.isArray(histories?.external) ? histories.external : [];

  const startMs = startedAt ? new Date(String(startedAt)).getTime() : NaN;
  const hasStart = Number.isFinite(startMs);
  const inRun = (entry) => {
    if (!hasStart) return false;
    const ts = new Date(String(entry?.ts || "")).getTime();
    return Number.isFinite(ts) && ts >= startMs;
  };
  const now = new Date();
  const isSameLocalDay = (entry) => {
    const ts = new Date(String(entry?.ts || ""));
    if (Number.isNaN(ts.getTime())) return false;
    return (
      ts.getFullYear() === now.getFullYear() &&
      ts.getMonth() === now.getMonth() &&
      ts.getDate() === now.getDate()
    );
  };

  const reasonCounts = {};
  const bumpReason = (entry) => {
    const code = String(entry?.data?.reasonCode || "UNKNOWN").trim().toUpperCase();
    if (!code) return;
    reasonCounts[code] = Number(reasonCounts[code] || 0) + 1;
  };
  for (const entry of applied) bumpReason(entry);
  for (const entry of skipped) bumpReason(entry);
  for (const entry of failed) bumpReason(entry);
  for (const entry of external) bumpReason(entry);

  const submitted = applied.filter((entry) => String(entry?.data?.reasonCode || "").toUpperCase() === "SUBMITTED");
  const submittedThisRun = submitted.filter((entry) => inRun(entry));
  const lastSubmitted = submitted.length ? submitted[submitted.length - 1] : null;
  const lastSubmittedJobId = extractLinkedInJobId(
    lastSubmitted?.data?.jobId || lastSubmitted?.data?.jobUrl || lastSubmitted?.data?.pageUrl
  );

  return {
    totals: {
      applied: applied.length,
      skipped: skipped.length,
      failed: failed.length,
      external: external.length,
    },
    today: {
      applied: applied.filter((entry) => isSameLocalDay(entry)).length,
      skipped: skipped.filter((entry) => isSameLocalDay(entry)).length,
      failed: failed.filter((entry) => isSameLocalDay(entry)).length,
      external: external.filter((entry) => isSameLocalDay(entry)).length,
      submitted: submitted.filter((entry) => isSameLocalDay(entry)).length,
    },
    currentRun: currentRunSummary
      ? {
          runId: String(currentRunSummary.runId || ""),
          startedAt: String(currentRunSummary.startedAt || ""),
          endedAt: currentRunSummary.endedAt ? String(currentRunSummary.endedAt) : null,
          counts: normalizeRunCounts(currentRunSummary.counts),
          lastOutcome: normalizeRunOutcome(currentRunSummary.lastOutcome),
        }
      : hasStart
      ? {
          runId: String(startedAt || ""),
          startedAt: String(startedAt || ""),
          endedAt: null,
          counts: {
            applied: applied.filter((entry) => inRun(entry)).length,
            skipped: skipped.filter((entry) => inRun(entry)).length,
            failed: failed.filter((entry) => inRun(entry)).length,
            external: external.filter((entry) => inRun(entry)).length,
            submitted: submittedThisRun.length,
          },
          lastOutcome: null,
        }
      : null,
    submitted: {
      total: submitted.length,
      thisRun: submittedThisRun.length,
      estimatedDeductionTotal: submitted.length,
      estimatedDeductionThisRun: submittedThisRun.length,
      last: lastSubmitted
        ? {
            ts: String(lastSubmitted.ts || ""),
            jobId: lastSubmittedJobId,
            title: String(lastSubmitted?.data?.title || "").trim(),
            company: String(lastSubmitted?.data?.company || "").trim(),
          }
        : null,
    },
    reasonCounts,
  };
}

async function exportLogs() {
  const state = await getState();
  const settings = await getSettings();
  const dailyCap = await getDailyCapState();
  const histories = await getRunHistory();
  const runStore = await getRunSummariesState();
  const currentRunSummary = getCurrentRunSummary(runStore, state);
  const queue = await getPortalQueue();
  const cooldown = await getPortalCooldown();
  const portalQuota = getPortalQuota();
  let historySummary = summarizeHistoryForExport(histories, state.startedAt, currentRunSummary);
  const historyTotalsCount =
    Number(historySummary?.totals?.applied || 0) +
    Number(historySummary?.totals?.skipped || 0) +
    Number(historySummary?.totals?.failed || 0) +
    Number(historySummary?.totals?.external || 0);
  const stateTotalsCount =
    Number(state?.applied || 0) + Number(state?.skipped || 0) + Number(state?.failed || 0);
  if (historyTotalsCount === 0 && stateTotalsCount > 0) {
    historySummary = {
      ...historySummary,
      totals: {
        applied: Number(state.applied || 0),
        skipped: Number(state.skipped || 0),
        failed: Number(state.failed || 0),
        external: 0,
      },
      submitted: {
        ...historySummary.submitted,
        total: Math.max(Number(historySummary?.submitted?.total || 0), Number(state.applied || 0)),
        thisRun: Math.max(Number(historySummary?.submitted?.thisRun || 0), Number(state.applied || 0)),
        estimatedDeductionTotal: Math.max(
          Number(historySummary?.submitted?.estimatedDeductionTotal || 0),
          Number(state.applied || 0),
        ),
        estimatedDeductionThisRun: Math.max(
          Number(historySummary?.submitted?.estimatedDeductionThisRun || 0),
          Number(state.applied || 0),
        ),
      },
    };
  }
  const syncOrigins = await detectPortalOriginsFromTabs();
  const queueByOutcome = {};
  for (const entry of queue) {
    const key = String(entry?.outcomeType || "UNKNOWN").toUpperCase();
    queueByOutcome[key] = Number(queueByOutcome[key] || 0) + 1;
  }
  const logs = Array.isArray(state.logs) ? state.logs : [];
  const sync404Count = logs.filter((entry) =>
    String(entry?.message || "").toLowerCase().includes("portal sync endpoint not found")
  ).length;
  const syncAuthCount = logs.filter((entry) =>
    String(entry?.message || "").toLowerCase().includes("portal sync needs login")
  ).length;
  const syncNetworkCount = logs.filter((entry) =>
    String(entry?.message || "").toLowerCase().includes("portal sync network issue")
  ).length;
  const q = portalQuota?.data && typeof portalQuota.data === "object" ? portalQuota.data : {};
  const runMode = settings?.dryRun ? "dry_run" : settings?.autoSubmit ? "auto_submit" : "manual_submit";
  const panelStatus = state.running ? "running" : state.paused ? "paused" : "idle";
  const cooldownUntilMs = Number(cooldown?.untilMs || 0);
  const cooldownRemainingMs = Math.max(0, cooldownUntilMs - Date.now());
  const hiresPlan = String(q?.plan || "").toLowerCase() || "unknown";
  const hireBalance = Math.max(0, Number(q?.hireBalance ?? 0));
  const freeRemaining = Math.max(0, Number(q?.freeRemaining ?? 0));
  const dailyRemaining = Math.max(0, Number(q?.dailyRemaining ?? 0));
  const spendable = Math.max(0, Number(q?.spendable ?? (hireBalance + freeRemaining)));
  const quotaUsed = Math.max(0, Number(q?.quotaUsed ?? 0));
  const quotaTotal = Math.max(1, Number(q?.quotaTotal ?? dailyCap.cap ?? 3));

  const payload = {
    exportedAt: nowIso(),
    state: {
      running: state.running,
      paused: state.paused,
      applied: state.applied,
      skipped: state.skipped,
      failed: state.failed,
      startedAt: state.startedAt,
      lastError: state.lastError
    },
    panel: {
      status: panelStatus,
      mode: runMode,
      startedAt: state.startedAt,
      counters: {
        applied: Number(state.applied || 0),
        skipped: Number(state.skipped || 0),
        failed: Number(state.failed || 0),
      },
    },
    hires: {
      plan: hiresPlan,
      total: {
        paidBalance: hireBalance,
        freeTodayCap: quotaTotal,
        freeTodayUsed: quotaUsed,
      },
      left: {
        spendable,
        paidBalance: hireBalance,
        freeTodayLeft: freeRemaining,
        dailyRemaining,
      },
      deducted: {
        estimatedFromSubmittedHistory: historySummary.submitted.estimatedDeductionTotal,
        estimatedThisRun: historySummary.submitted.estimatedDeductionThisRun,
        lastSynced: {
          ts: lastPortalSyncSnapshot.ts || null,
          chargedJobs: Number(lastPortalSyncSnapshot.chargedJobs || 0),
          consumedTotal: Number(lastPortalSyncSnapshot.consumedTotal || 0),
          freeConsumed: Number(lastPortalSyncSnapshot.freeConsumed || 0),
          paidConsumed: Number(lastPortalSyncSnapshot.paidConsumed || 0),
          chargeFailures: Number(lastPortalSyncSnapshot.chargeFailures || 0),
        },
      },
      lastJobDeduction: {
        fromSync: {
          jobId: lastPortalSyncSnapshot.lastChargedJobId || null,
          title: lastPortalSyncSnapshot.lastChargedJobTitle || null,
          company: lastPortalSyncSnapshot.lastChargedJobCompany || null,
          ts: lastPortalSyncSnapshot.ts || null,
        },
        fromHistory: historySummary.submitted.last,
      },
    },
    sync: {
      endpoint: "/api/extension/import",
      preferredOrigin: getPortalOrigin() || null,
      detectedOrigins: syncOrigins,
      queue: {
        pending: queue.length,
        byOutcome: queueByOutcome,
      },
      cooldown: {
        reason: String(cooldown?.reason || ""),
        untilMs: cooldownUntilMs,
        remainingMs: cooldownRemainingMs,
      },
      portalQuotaCache: {
        ts: Number(portalQuota.ts || 0),
        stale: Boolean(portalQuota.stale),
      },
      originState: {
        origin: normalizePortalOrigin(portalOriginState.origin) || null,
        failureCount: Number(portalOriginState.failureCount || 0),
        updatedAt: Number(portalOriginState.updatedAt || 0),
      },
      issues: {
        endpoint404: sync404Count,
        authRequired: syncAuthCount,
        network: syncNetworkCount,
      },
      lastSyncSnapshot: lastPortalSyncSnapshot,
    },
    historySummary,
    runSummaries: runStore,
    logs,
    history: histories
  };
  return JSON.stringify(payload, null, 2);
}

async function resetRunState() {
  const state = await getState();
  return setState({
    ...state,
    running: false,
    paused: false,
    startedAt: null,
    applied: 0,
    skipped: 0,
    failed: 0,
    lastError: null
  });
}

async function getRunHistory() {
  const snapshot = await chrome.storage.local.get(Object.values(HISTORY_KEY_MAP));
  return {
    applied: Array.isArray(snapshot.cpAppliedHistory) ? snapshot.cpAppliedHistory : [],
    failed: Array.isArray(snapshot.cpFailedHistory) ? snapshot.cpFailedHistory : [],
    external: Array.isArray(snapshot.cpExternalHistory) ? snapshot.cpExternalHistory : [],
    skipped: Array.isArray(snapshot.cpSkippedHistory) ? snapshot.cpSkippedHistory : []
  };
}

function extractLinkedInJobId(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const viewMatch = raw.match(/\/jobs\/view\/(\d+)/i);
  if (viewMatch?.[1]) return String(viewMatch[1]);
  const currentJobIdMatch = raw.match(/[?&]currentJobId=(\d+)/i);
  if (currentJobIdMatch?.[1]) return String(currentJobIdMatch[1]);
  const jobIdMatch = raw.match(/[?&]jobId=(\d+)/i);
  if (jobIdMatch?.[1]) return String(jobIdMatch[1]);
  if (/^\d+$/.test(raw)) return raw;
  return "";
}

function collectAppliedJobIdsFromEntries(entries = []) {
  const out = new Set();
  for (const entry of entries) {
    const data = entry?.data && typeof entry.data === "object" ? entry.data : {};
    const reasonCode = String(data?.reasonCode || "").toUpperCase();
    const candidates = [
      data?.jobId,
      data?.externalJobId,
      data?.jobUrl,
      data?.pageUrl,
    ];
    for (const candidate of candidates) {
      const id = extractLinkedInJobId(candidate);
      if (id) out.add(id);
    }
    if (reasonCode === "ALREADY_APPLIED" || reasonCode === "APPLIED_CACHE_HIT") {
      const id = extractLinkedInJobId(data?.jobId || data?.jobUrl || data?.pageUrl);
      if (id) out.add(id);
    }
  }
  return out;
}

async function getAppliedJobIdsFromHistory(limit = 5000) {
  const history = await getRunHistory();
  const set = new Set();
  const appliedSet = collectAppliedJobIdsFromEntries(history.applied || []);
  for (const id of appliedSet) set.add(id);
  const skippedSet = collectAppliedJobIdsFromEntries(
    (history.skipped || []).filter((entry) => {
      const reasonCode = String(entry?.data?.reasonCode || "").toUpperCase();
      return reasonCode === "ALREADY_APPLIED" || reasonCode === "APPLIED_CACHE_HIT";
    })
  );
  for (const id of skippedSet) set.add(id);
  return Array.from(set).slice(-Math.max(1, Number(limit || 5000)));
}

// Applied job IDs are also kept locally, so the portal copy can be a few minutes old. Without this cache
// (and the signed-out pause) this was ~2 calls a minute per user, many of them 401s.
// Kept in chrome.storage.session as well, so a worker restart doesn't ask again (2026-12-18: 9% of all calls).
const APPLIED_IDS_CACHE_MS = 10 * 60 * 1000;
const APPLIED_IDS_KEY = "cpAppliedIdsCache";
const APPLIED_IDS_SIGNED_OUT_PAUSE_MS = 5 * 60 * 1000;
let appliedIdsCache = { ts: 0, ids: [] };
const appliedIdsSignedOutUntil = new Map();

async function getAppliedJobIdsFromPortal(limit = 400) {
  if (!appliedIdsCache.ids.length) {
    const saved = (await chrome.storage.session.get(APPLIED_IDS_KEY).catch(() => ({})))[APPLIED_IDS_KEY];
    if (Array.isArray(saved?.ids) && saved.ids.length) appliedIdsCache = { ts: Number(saved.ts || 0), ids: saved.ids };
  }
  if (appliedIdsCache.ids.length && Date.now() - appliedIdsCache.ts < APPLIED_IDS_CACHE_MS) return appliedIdsCache.ids;
  const set = new Set();
  const preferred = getPortalOrigin();
  const candidates = preferred
    ? [preferred, ...(await detectPortalOriginsFromTabs()).filter((o) => o !== preferred)]
    : await detectPortalOriginsFromTabs();
  const fetchLimit = Math.max(25, Math.min(1000, Number(limit || 400)));

  for (const origin of candidates) {
    if (Number(appliedIdsSignedOutUntil.get(origin) || 0) > Date.now()) continue;
    try {
      const res = await fetch(`${origin}/api/auto-apply/jobs?limit=${fetchLimit}&page=1`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: await portalAuth(),
      });
      if (res.status === 401 || res.status === 403) {
        appliedIdsSignedOutUntil.set(origin, Date.now() + APPLIED_IDS_SIGNED_OUT_PAUSE_MS);
        continue;
      }
      appliedIdsSignedOutUntil.delete(origin);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) continue;

      const jobs = Array.isArray(body?.data?.jobs) ? body.data.jobs : [];
      for (const job of jobs) {
        const status = String(job?.status || "").toLowerCase();
        const criteria = job?.criteriaJson && typeof job.criteriaJson === "object" ? job.criteriaJson : {};
        const reasonCode = String(criteria?.reasonCode || "").toUpperCase();
        const shouldCountApplied =
          status === "succeeded" ||
          reasonCode === "ALREADY_APPLIED" ||
          reasonCode === "APPLIED_CACHE_HIT";
        if (!shouldCountApplied) continue;
        const id = extractLinkedInJobId(criteria?.jobId || criteria?.jobUrl || criteria?.pageUrl);
        if (id) set.add(id);
      }

      if (set.size) {
        appliedIdsCache = { ts: Date.now(), ids: Array.from(set) };
        void chrome.storage.session.set({ [APPLIED_IDS_KEY]: appliedIdsCache }).catch(() => null);
        return appliedIdsCache.ids;
      }
    } catch {
      // try next origin
    }
  }
  return Array.from(set);
}

async function getKnownAppliedJobIds(limit = 5000) {
  const set = new Set(await getAppliedJobIdsFromHistory(limit));
  const portalIds = await getAppliedJobIdsFromPortal(Math.min(600, Number(limit || 5000))).catch(() => []);
  for (const id of portalIds) {
    const normalized = String(id || "").trim();
    if (/^\d+$/.test(normalized)) set.add(normalized);
  }
  return Array.from(set).slice(-Math.max(1, Number(limit || 5000)));
}

function buildHistoryEntryId(outcomeType, ts, data = {}) {
  const payload = data && typeof data === "object" ? data : {};
  const jobKey =
    extractLinkedInJobId(payload.jobUrl) ||
    extractLinkedInJobId(payload.pageUrl) ||
    extractLinkedInJobId(payload.jobId) ||
    String(payload.jobId || payload.externalJobId || "").trim() ||
    "unknown";
  const reasonCode = String(payload.reasonCode || "").trim().toUpperCase() || "NA";
  return `${EXTENSION_PROVIDER}:${String(outcomeType || "SKIPPED").toUpperCase()}:${jobKey}:${reasonCode}:${String(ts || "").trim()}`;
}

function buildRunOutcomeSnapshot(entry) {
  const data = entry?.data && typeof entry.data === "object" ? entry.data : {};
  return {
    ts: String(entry?.ts || ""),
    outcomeType: String(entry?.outcomeType || "").toUpperCase(),
    reasonCode: String(data.reasonCode || "").trim().toUpperCase(),
    jobId: String(
      extractLinkedInJobId(data.jobUrl) ||
      extractLinkedInJobId(data.pageUrl) ||
      data.jobId ||
      data.externalJobId ||
      ""
    ),
    title: String(data.title || "").trim(),
    company: String(data.company || "").trim(),
    entryId: String(entry?.entryId || "").trim(),
  };
}

async function appendRunHistory(outcomeType, data = {}, opts = {}) {
  const key = HISTORY_KEY_MAP[String(outcomeType || "").toUpperCase()] || HISTORY_KEY_MAP.SKIPPED;
  const current = await chrome.storage.local.get(key);
  const list = Array.isArray(current[key]) ? current[key] : [];
  const ts = String(opts.ts || nowIso());
  const runId = String(opts.runId || "").trim();
  const normalizedData = {
    ...(data && typeof data === "object" ? data : {}),
    provider: String(data?.provider || EXTENSION_PROVIDER).trim().toLowerCase() || EXTENSION_PROVIDER,
  };
  const entry = {
    ts,
    entryId: String(opts.entryId || buildHistoryEntryId(outcomeType, ts, normalizedData)).trim(),
    runId: runId || null,
    outcomeType: String(outcomeType || "SKIPPED").toUpperCase(),
    provider: EXTENSION_PROVIDER,
    data: normalizedData
  };
  const next = [...list, entry].slice(-MAX_HISTORY_ENTRIES);
  await chrome.storage.local.set({ [key]: next });

  const settings = await getSettings();
  void postToApi(settings, "/extension/outcomes", entry);
  return entry;
}

async function persistProgress(applied, skipped, failed) {
  const state = await getState();
  const runStore = await getRunSummariesState();
  const currentRun = getCurrentRunSummary(runStore, state);
  const currentCounts = currentRun?.counts || emptyRunCounts();
  const nextApplied = Math.max(
    normalizeCount(state.applied),
    normalizeCount(currentCounts.applied),
    normalizeCount(applied ?? state.applied)
  );
  const nextSkipped = Math.max(
    normalizeCount(state.skipped),
    normalizeCount(currentCounts.skipped) + normalizeCount(currentCounts.external),
    normalizeCount(skipped ?? state.skipped)
  );
  const nextFailed = Math.max(
    normalizeCount(state.failed),
    normalizeCount(currentCounts.failed),
    normalizeCount(failed ?? state.failed)
  );
  const next = await setState({
    ...state,
    applied: nextApplied,
    skipped: nextSkipped,
    failed: nextFailed
  });
  if (currentRun?.runId) {
    await upsertRunSummary(currentRun.runId, (existing) => ({
      ...existing,
      lastUpdatedAt: nowIso(),
      counts: {
        ...existing.counts,
        applied: Math.max(normalizeCount(existing.counts?.applied), nextApplied),
        skipped: Math.max(
          normalizeCount(existing.counts?.skipped),
          Math.max(0, nextSkipped - normalizeCount(existing.counts?.external))
        ),
        failed: Math.max(normalizeCount(existing.counts?.failed), nextFailed),
      },
    }));
  }
  const settings = await getSettings();
  void postToApi(settings, "/extension/progress", {
    ts: nowIso(),
    applied: next.applied,
    skipped: next.skipped,
    failed: next.failed,
    running: next.running,
    paused: next.paused
  });
  return next;
}

async function saveSettings(incoming = {}) {
  const current = await getSettings();
  const merged = {
    ...current,
    ...(incoming || {}),
    apiBaseUrl: sanitizeApiBaseUrl(incoming?.apiBaseUrl ?? current.apiBaseUrl),
    searchTerms: normalizeArray(incoming?.searchTerms ?? current.searchTerms),
    experienceLevel: normalizeArray(incoming?.experienceLevel ?? current.experienceLevel),
    jobType: normalizeArray(incoming?.jobType ?? current.jobType),
    onSite: normalizeArray(incoming?.onSite ?? current.onSite),
    companies: normalizeArray(incoming?.companies ?? current.companies),
    filterLocations: normalizeArray(incoming?.filterLocations ?? current.filterLocations),
    industry: normalizeArray(incoming?.industry ?? current.industry),
    jobFunction: normalizeArray(incoming?.jobFunction ?? current.jobFunction),
    jobTitles: normalizeArray(incoming?.jobTitles ?? current.jobTitles),
    benefits: normalizeArray(incoming?.benefits ?? current.benefits),
    commitments: normalizeArray(incoming?.commitments ?? current.commitments),
    blacklistedCompanies: normalizeArray(incoming?.blacklistedCompanies ?? current.blacklistedCompanies),
    onlyCompanies: normalizeArray(incoming?.onlyCompanies ?? current.onlyCompanies),
    aboutCompanyBadWords: normalizeArray(incoming?.aboutCompanyBadWords ?? current.aboutCompanyBadWords),
    aboutCompanyGoodWords: normalizeArray(incoming?.aboutCompanyGoodWords ?? current.aboutCompanyGoodWords),
    badWords: normalizeArray(incoming?.badWords ?? current.badWords),
    // Per-run cap; independent of daily free cap.
    maxApplicationsPerRun: Math.min(
      200,
      Math.max(1, Number((incoming?.maxApplicationsPerRun ?? current.maxApplicationsPerRun) ?? 1)),
    ),
    maxSkipsPerRun: Math.max(1, Number((incoming?.maxSkipsPerRun ?? current.maxSkipsPerRun) ?? 1)),
    switchNumber: Math.max(1, Number((incoming?.switchNumber ?? current.switchNumber) ?? 1)),
    manualAnswerWaitMs: Math.max(3000, Math.min(300000, Number((incoming?.manualAnswerWaitMs ?? current.manualAnswerWaitMs) ?? 45000))),
    currentExperience: Number.isFinite(Number(incoming?.currentExperience ?? current.currentExperience))
      ? Number(incoming?.currentExperience ?? current.currentExperience)
      : -1
  };
  await chrome.storage.local.set({ cpSettings: merged });
  return merged;
}

// ─────────────────────────────────────────────────────────────────────────────
// Combined Extension Suite Constants & State Management
// ─────────────────────────────────────────────────────────────────────────────

// Starts "skip posts that mention" for all three tools: clear job-seeker signals only (the dashboard uses the same list).
const DEFAULT_SKIP_KEYWORDS = ["open to work", "#opentowork", "looking for a job", "looking for a new job", "looking for new opportunities", "seeking new opportunities", "job seeker", "#jobseeker", "#fresherjobseeker"];

const DEFAULT_WA_SETTINGS = {
  targetKeywords: [
    'wordpress', 'shopify', 'php', 'web developer', 'frontend',
    'full stack', 'react', 'web designer', 'javascript', 'html',
    'developer', 'fresher', 'electrical', 'field engineer'
  ],
  messageTemplate: '', // written in the dashboard (Auto Apply > Messages)
  autoSendWhatsApp: true,
  autoCloseTab: true,
  autoLikePosts: true,
  showAlreadyContacted: true,
  filterJobSeekers: true,
  ignoreKeywords: [...DEFAULT_SKIP_KEYWORDS], // posts that mention any of these are skipped
  matchAllHiringPosts: true,
  removeSentPostFromFeed: false,
  hideNonWhatsAppPosts: false,
  autoScroll: true,
  debugMode: true,
  delayBetweenMessages: 4
};

const DEFAULT_EMAIL_SETTINGS = {
  targetKeywords: [
    'wordpress',
    'shopify',
    'php',
    'web developer',
    'frontend',
    'full stack',
    'react',
    'web designer',
    'javascript',
    'html',
    'developer',
    'fresher',
    'electrical',
    'field engineer',
    'python',
    'node'
  ],
  subjectTemplate: '', // written in the dashboard (Auto Apply > Messages)
  messageTemplate: '',
  emailClient: 'gmail_web', // 'gmail_web' or 'mailto'
  autoCloseTab: false,
  autoLikePosts: false,
  showAlreadyContacted: true,
  filterJobSeekers: true,
  ignoreKeywords: [...DEFAULT_SKIP_KEYWORDS], // posts that mention any of these are skipped
  matchAllHiringPosts: true,
  removeSentPostFromFeed: false,
  hideNonEmailPosts: false,
  autoScroll: true,
  debugMode: true,
  delayBetweenEmails: 5
};

const DEFAULT_AC_SETTINGS = {
  commentText: '', // written in the dashboard (Auto Apply > Messages)
  delaySec: 4,
  maxComments: 25,
  autoLike: true,
  autoScroll: true,
  skipJobSeekers: true,
  skipAlreadyLiked: true,
  debugMode: true,
  filterKeywords: "",
  ignoreKeywords: [...DEFAULT_SKIP_KEYWORDS] // posts that mention any of these are skipped
};

// ── Outreach messages (WhatsApp / Email / LinkedIn comments) ─────────────────
// The user writes these in the dashboard (Auto Apply > Messages); the dashboard writes them here.
// Earlier versions shipped text that named one person and linked to one portfolio. It is never kept.
const OUTREACH_DEFAULTS = { wa: DEFAULT_WA_SETTINGS, email: DEFAULT_EMAIL_SETTINGS, comment: DEFAULT_AC_SETTINGS };
const OUTREACH_STORAGE_KEYS = { wa: "waSettings", email: "emailSettings", comment: "autoCommentSettings" };
const OUTREACH_TEXT_FIELDS = { wa: ["messageTemplate"], email: ["subjectTemplate", "messageTemplate"], comment: ["commentText"] };

const OLD_STARTER_TEXT_RE = /parveen-portfolio-xi\.vercel\.app|^Application for \{job_title\} - Parveen$/i;
function stripBuiltInOutreachText(kind, settings) {
  const next = { ...settings };
  for (const field of OUTREACH_TEXT_FIELDS[kind]) {
    // Only the old built-in starter text (it always carried this portfolio link). Matching the bare name also deleted
    // real users' own messages that contain "Parveen", so they were told to write a message again after every save.
    if (OLD_STARTER_TEXT_RE.test(String(next[field] || ""))) next[field] = "";
  }
  return next;
}

async function loadOutreachSettings() {
  const data = await chrome.storage.local.get(Object.values(OUTREACH_STORAGE_KEYS));
  const out = {};
  for (const kind of Object.keys(OUTREACH_DEFAULTS)) {
    out[kind] = stripBuiltInOutreachText(kind, { ...OUTREACH_DEFAULTS[kind], ...(data[OUTREACH_STORAGE_KEYS[kind]] || {}) });
  }
  return out;
}

// Keeps only the known settings, each coerced to the type of its default.
function sanitizeOutreachGroup(kind, incoming) {
  const defaults = OUTREACH_DEFAULTS[kind];
  const out = {};
  if (!incoming || typeof incoming !== "object") return out;
  for (const key of Object.keys(defaults)) {
    if (!(key in incoming)) continue;
    const value = incoming[key];
    const model = defaults[key];
    if (typeof model === "boolean") out[key] = Boolean(value);
    else if (typeof model === "number") {
      const n = Number(value);
      if (Number.isFinite(n)) out[key] = Math.max(0, Math.min(1000, n));
    } else if (Array.isArray(model)) {
      out[key] = (Array.isArray(value) ? value : String(value || "").split(","))
        .map((item) => String(item).trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 100);
    } else out[key] = String(value ?? "").slice(0, 5000);
  }
  return out;
}

async function saveOutreachSettings(incoming) {
  const current = await loadOutreachSettings();
  const next = {};
  for (const kind of Object.keys(OUTREACH_DEFAULTS)) {
    next[kind] = incoming && incoming[kind] ? { ...current[kind], ...sanitizeOutreachGroup(kind, incoming[kind]) } : current[kind];
  }
  await chrome.storage.local.set({
    [OUTREACH_STORAGE_KEYS.wa]: next.wa,
    [OUTREACH_STORAGE_KEYS.email]: next.email,
    [OUTREACH_STORAGE_KEYS.comment]: next.comment,
  });
  return next;
}

// ── Come back to the LinkedIn tab that started a send ───────────────────────────────────────────
// A WhatsApp or Gmail tab is opened for each message. When it closes, Chrome would pick any neighbouring tab,
// so the id of the LinkedIn tab that asked is remembered here and brought back instead. It is kept in storage,
// because the background script can be unloaded while WhatsApp is open.
const OUTREACH_ORIGINS_KEY = "cpOutreachOrigins";

async function rememberOutreachOrigin(outreachTabId, originTabId) {
  if (!outreachTabId || !originTabId) return;
  const data = await chrome.storage.local.get(OUTREACH_ORIGINS_KEY);
  const map = data[OUTREACH_ORIGINS_KEY] && typeof data[OUTREACH_ORIGINS_KEY] === "object" ? data[OUTREACH_ORIGINS_KEY] : {};
  const hourAgo = Date.now() - 3600000;
  for (const key of Object.keys(map)) if (!map[key] || map[key].at < hourAgo) delete map[key];
  map[String(outreachTabId)] = { originTabId, at: Date.now() };
  await chrome.storage.local.set({ [OUTREACH_ORIGINS_KEY]: map });
}

// Reads and forgets the LinkedIn tab that belongs to a WhatsApp / Gmail tab.
async function takeOutreachOrigin(outreachTabId) {
  if (!outreachTabId) return null;
  const data = await chrome.storage.local.get(OUTREACH_ORIGINS_KEY);
  const map = data[OUTREACH_ORIGINS_KEY] && typeof data[OUTREACH_ORIGINS_KEY] === "object" ? data[OUTREACH_ORIGINS_KEY] : null;
  const entry = map ? map[String(outreachTabId)] : null;
  if (!entry) return null;
  delete map[String(outreachTabId)];
  await chrome.storage.local.set({ [OUTREACH_ORIGINS_KEY]: map });
  return entry;
}

// Brings the origin tab back. The window is only raised when the user is still looking at the window the
// WhatsApp / Gmail tab was in: someone who moved to another window or app keeps working there undisturbed.
async function returnToTab(tabId, outreachWindowId) {
  if (!tabId) return false;
  try {
    const tab = await chrome.tabs.get(tabId); // throws when the LinkedIn tab was closed
    const focusedWin = await chrome.windows.getLastFocused().catch(() => null);
    const userIsHere =
      Boolean(focusedWin?.focused) &&
      (focusedWin.id === tab.windowId || (typeof outreachWindowId === "number" && focusedWin.id === outreachWindowId));
    if (tab.windowId === outreachWindowId || userIsHere) await chrome.tabs.update(tab.id, { active: true });
    if (userIsHere && typeof tab.windowId === "number" && focusedWin.id !== tab.windowId) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    return true;
  } catch {
    return false;
  }
}

async function returnFromOutreachTab(outreachTabId, outreachWindowId) {
  const origin = await takeOutreachOrigin(outreachTabId);
  if (!origin) return;
  let windowId = outreachWindowId;
  if (typeof windowId !== "number") windowId = (await chrome.tabs.get(outreachTabId).catch(() => null))?.windowId;
  await returnToTab(origin.originTabId, windowId);
}

// Closed by the extension after sending, by the Cancel button, or by the user: the result is the same.
chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  void returnFromOutreachTab(tabId, removeInfo?.windowId);
});

let activeOutreachTask = null;
let activeEmailOutreachTask = null;

// Gmail's compose page closes its own tab once it has accepted the email, often before content_gmail.js
// reports EMAIL_MESSAGE_SENT. A LinkedIn email tab that closes after Send was pressed counts as sent
// (handleEmailMessageSent clears the task, so a later report is not counted twice).
chrome.tabs.onRemoved.addListener((tabId) => {
  const task = activeEmailOutreachTask;
  if (!task || task.tabId !== tabId || !task.clicked) return;
  void handleEmailMessageSent({ email: task.email, autoClose: false });
});

let acAppState = {
  isRunning: false,
  isPaused: false,
  sessionCount: 0,
  totalCount: 0,
  activeTabId: null,
  recentLogs: [],
  debugLogs: []
};

const MAX_JSO_CONTACTS = 100;
const JSO_STORAGE_KEY = 'jso_collected_hrs';
const JSO_LOG_KEY = 'jso_debug_logs';

function cleanPhoneNumber(raw) {
  if (!raw) return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    digits = '91' + digits;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = '91' + digits.substring(1);
  }
  return digits;
}

// ── HR Contacts pool: every recruiter contact the WhatsApp / Email widgets find (sent or not, filtered or not) ──
// Queued here and sent to /api/user/hr-contacts/collect in batches of up to 25, never the same value twice.
// The server keeps only what users who share their contacts found (src/lib/hr-contacts.ts).
const POOL_QUEUE_KEY = "cpPoolQueue";
const POOL_DONE_KEY = "cpPoolDone";
const POOL_BATCH = 25;
let poolFlushTimer = null;
let poolFlushing = false;

// One at a time: two leads found in the same scan must not overwrite each other's queue write.
let poolChain = Promise.resolve();
function queueForPool(kind, rawValue, lead) {
  poolChain = poolChain.then(() => queueForPoolNow(kind, rawValue, lead)).catch(() => {});
  return poolChain;
}

async function queueForPoolNow(kind, rawValue, lead) {
  const value = kind === "phone" ? String(rawValue || "").replace(/\D/g, "") : String(rawValue || "").trim().toLowerCase();
  if (kind === "phone" ? value.length < 10 : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return;
  const data = await chrome.storage.local.get([POOL_QUEUE_KEY, POOL_DONE_KEY]);
  const done = data[POOL_DONE_KEY] || [];
  const queue = data[POOL_QUEUE_KEY] || [];
  if (done.includes(value) || queue.some((q) => q.value === value)) return;
  queue.push({ kind, value, contact: { ...outreachContactFrom(lead), location: String(lead?.location || "").slice(0, 120) } });
  await chrome.storage.local.set({ [POOL_QUEUE_KEY]: queue.slice(-200) });
  if (queue.length >= 10) void flushPoolQueue();
  else if (!poolFlushTimer) poolFlushTimer = setTimeout(() => { poolFlushTimer = null; void flushPoolQueue(); }, 60000);
}

async function flushPoolQueue() {
  if (poolFlushing) return;
  poolFlushing = true;
  try {
    const data = await chrome.storage.local.get([POOL_QUEUE_KEY, POOL_DONE_KEY]);
    const queue = data[POOL_QUEUE_KEY] || [];
    if (!queue.length || (await portalLoggedOutPaused())) return;
    const batch = queue.slice(0, POOL_BATCH);
    const settings = await getSettings();
    for (const origin of await portalTargetOrigins(settings)) {
      try {
        const res = await portalFetch(`${origin}/api/user/hr-contacts/collect`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...portalAuthHeaders(settings) },
          credentials: "include",
          body: JSON.stringify({ leads: batch })
        });
        // 400 = something in the batch the server will never take: drop it rather than retry forever.
        if (res.ok || res.status === 400) {
          const sent = new Set(batch.map((b) => b.value));
          const now = await chrome.storage.local.get([POOL_QUEUE_KEY, POOL_DONE_KEY]);
          await chrome.storage.local.set({
            [POOL_QUEUE_KEY]: (now[POOL_QUEUE_KEY] || []).filter((q) => !sent.has(q.value)),
            [POOL_DONE_KEY]: [...(now[POOL_DONE_KEY] || []), ...sent].slice(-3000)
          });
          return;
        }
      } catch {
        // try the next origin
      }
    }
  } finally {
    poolFlushing = false;
  }
}

async function saveLeadToStorage(lead) {
  const { waLeads = [], contactedPhones = [] } = await chrome.storage.local.get(['waLeads', 'contactedPhones']);
  const cleanPhone = cleanPhoneNumber(lead.phone);
  const existingIndex = waLeads.findIndex(l => l.cleanPhone === cleanPhone || (lead.urn && l.urn === lead.urn));
  const isAlreadyContacted = contactedPhones.includes(cleanPhone);

  const leadRecord = {
    id: lead.id || `lead_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    urn: lead.urn || '',
    recruiterName: lead.recruiterName || 'Hiring Manager',
    jobTitle: lead.jobTitle || 'Engineer',
    company: lead.company || '',
    rawPhone: lead.phone,
    cleanPhone: cleanPhone,
    postSnippet: lead.postSnippet || '',
    postUrl: lead.postUrl || '',
    timestamp: lead.timestamp || new Date().toISOString(),
    status: isAlreadyContacted ? 'sent' : (lead.status || 'pending')
  };

  if (existingIndex >= 0) {
    waLeads[existingIndex] = { ...waLeads[existingIndex], ...leadRecord };
  } else {
    waLeads.unshift(leadRecord);
  }

  while (waLeads.length > 300) {
    waLeads.pop();
  }

  await chrome.storage.local.set({ waLeads });
  return { success: true, lead: leadRecord };
}

/** Same rules as cpOwCleanTitle in outreach_ui.js. */
function cleanOutreachTitle(raw) {
  let title = String(raw || "")
    .replace(/(^|[\s,|/])#\S+/g, "$1") // hashtags ("#NodeJS #Java"), but not "C#"
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[^a-z0-9]+/i, "")
    .replace(/^(an?|the|our)\s+/i, "")
    .replace(/\s+(to|with|who|at|in|for|having|across|and join)\s.*$/i, "")
    .replace(/(\s+(job\s+)?role)+$/i, ""); // messages already say "the {job_title} role"
  if (title.length > 45) title = title.slice(0, 46).replace(/\s+\S*$/, "");
  title = title.replace(/[\s\-–:,.|/]+$/, "");
  if (!/[a-z]{2}/i.test(title) || /^(job|role|hiring post|(following|multiple|various|below|many)\b.*)$/i.test(title)) return "";
  return title;
}

/**
 * {job_title} in a message. Leads saved by older versions can hold hashtags ("#NodeJS #Java #DataEngineer #Freshe").
 * With no usable title: the keyword the post matched, else "open position" (it was a made-up "Developer").
 */
function outreachJobTitle(lead) {
  return cleanOutreachTitle(lead.jobTitle) || cleanOutreachTitle(lead.matchedKeyword) || "open position";
}

// {my_details}, {resume_link} and {post_link} in the LinkedIn WhatsApp / email messages. The user's details and resume
// link come from the dashboard (/api/user/outreach-details) and are kept for 3 hours, so a changed CTC or notice
// period is used soon without a call per message. A placeholder with nothing to fill removes its whole line.
const OUTREACH_DETAILS_KEY = "cpOutreachDetails";
const OUTREACH_DETAILS_TTL_MS = 3 * 60 * 60 * 1000;

async function getOutreachDetails() {
  const { [OUTREACH_DETAILS_KEY]: cached } = await chrome.storage.local.get(OUTREACH_DETAILS_KEY);
  if (cached && Date.now() - Number(cached.at || 0) < OUTREACH_DETAILS_TTL_MS) return cached;
  const settings = await getSettings().catch(() => null);
  for (const origin of await portalTargetOrigins(settings)) {
    try {
      const res = await portalFetch(`${origin}/api/user/outreach-details`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: portalAuthHeaders(settings),
        signal: AbortSignal.timeout(8000),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) continue;
      const fresh = {
        at: Date.now(),
        details: Array.isArray(body.data?.details) ? body.data.details.map(String).slice(0, 12) : [],
        resumeLink: String(body.data?.resumeLink || ""),
      };
      await chrome.storage.local.set({ [OUTREACH_DETAILS_KEY]: fresh });
      return fresh;
    } catch {
      // try the next address
    }
  }
  return cached || { at: 0, details: [], resumeLink: "" }; // offline: the last known details, else the lines drop out
}

function fillOutreachExtras(text, info, lead) {
  const dropLine = (t, token) => t.split("\n").filter((line) => !line.includes(token)).join("\n");
  let out = String(text || "");
  if (!/\{(my_details|resume_link|post_link)\}/.test(out)) return out;
  const details = (info?.details || []).map((line) => `• ${line}`).join("\n");
  out = details ? out.split("{my_details}").join(details) : dropLine(out, "{my_details}");
  out = info?.resumeLink ? out.split("{resume_link}").join(info.resumeLink) : dropLine(out, "{resume_link}");
  const post = String(lead?.postUrl || "").trim();
  out = /^https:\/\/(www\.)?linkedin\.com\//i.test(post) ? out.split("{post_link}").join(post) : dropLine(out, "{post_link}");
  return out.replace(/\n{3,}/g, "\n\n");
}

// Checked before the Hires check: no saved message means no send (and no portal call).
const NO_WA_TEXT_ERROR = "Write your WhatsApp message in your dashboard first (Auto Apply > Messages).";
const NO_EMAIL_TEXT_ERROR = "Write your email subject and message in your dashboard first (Auto Apply > Messages).";
async function outreachTextMissing(kind, payload) {
  const key = kind === "wa" ? "waSettings" : "emailSettings";
  const stored = (await chrome.storage.local.get(key))[key] || (kind === "wa" ? DEFAULT_WA_SETTINGS : DEFAULT_EMAIL_SETTINGS);
  const own = stripBuiltInOutreachText(kind, stored);
  if (kind === "wa") return !String(own.messageTemplate || "").trim();
  const p = payload || {};
  return !String(p.subjectTemplate || own.subjectTemplate || "").trim() || !String(p.messageTemplate || own.messageTemplate || "").trim();
}

async function handleDispatchWhatsApp(lead, sender) {
  const { waSettings, contactedPhones = [] } = await chrome.storage.local.get(['waSettings', 'contactedPhones']);
  const settings = waSettings || DEFAULT_WA_SETTINGS;
  const cleanPhone = cleanPhoneNumber(lead.phone);
  if (!cleanPhone) {
    throw new Error('Invalid phone number: ' + lead.phone);
  }

  let text = stripBuiltInOutreachText("wa", settings).messageTemplate || "";
  if (!text.trim()) {
    throw new Error(NO_WA_TEXT_ERROR);
  }
  text = text.replace(/{name}/g, lead.recruiterName || 'Hiring Manager');
  text = text.replace(/{job_title}/g, () => outreachJobTitle(lead));
  text = text.replace(/{company}/g, lead.company || 'your team');
  text = text.replace(/{phone}/g, cleanPhone);
  if (/\{(my_details|resume_link|post_link)\}/.test(text)) text = fillOutreachExtras(text, await getOutreachDetails(), lead);

  const shouldAutoSend = lead.autoSend !== undefined ? Boolean(lead.autoSend) : (settings.autoSendWhatsApp !== false);
  const shouldAutoClose = lead.autoClose !== undefined ? Boolean(lead.autoClose) : (settings.autoCloseTab !== false);

  const encodedText = encodeURIComponent(text);
  const waUrl = `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}&app_absent=0&cp_auto_send=${shouldAutoSend ? '1' : '0'}&cp_auto_close=${shouldAutoClose ? '1' : '0'}`;

  // Strict single-tab policy: close any prior WhatsApp outreach tab before opening next
  if (activeOutreachTask && activeOutreachTask.tabId) {
    await takeOutreachOrigin(activeOutreachTask.tabId); // replacing it: do not jump back to LinkedIn in between
    try {
      await chrome.tabs.remove(activeOutreachTask.tabId);
    } catch {
      // already closed
    }
  }

  activeOutreachTask = {
    leadId: lead.id,
    urn: lead.urn || '',
    phone: cleanPhone,
    recruiterName: lead.recruiterName,
    jobTitle: lead.jobTitle,
    company: lead.company,
    postSnippet: lead.postSnippet || '',
    postUrl: lead.postUrl || '',
    autoSend: shouldAutoSend,
    autoClose: shouldAutoClose,
    startTime: Date.now()
  };

  const originTabId = sender?.tab?.id || null;
  const tab = await chrome.tabs.create({
    url: waUrl,
    active: true,
    ...(originTabId ? { openerTabId: originTabId, windowId: sender.tab.windowId } : {})
  });
  activeOutreachTask.tabId = tab.id;
  await rememberOutreachOrigin(tab.id, originTabId);
  return { success: true, tabId: tab.id, phone: cleanPhone };
}

async function handleMessageSent(payload, sender) {
  const phone = payload.phone || (activeOutreachTask ? activeOutreachTask.phone : null);
  const { waLeads = [], contactedPhones = [], contactedLog = [] } = await chrome.storage.local.get(['waLeads', 'contactedPhones', 'contactedLog']);

  if (phone && !contactedPhones.includes(phone)) {
    contactedPhones.push(phone);
  }

  const nowIsoStr = new Date().toISOString();
  const existingLogIndex = contactedLog.findIndex(item => item.phone === phone);
  const logEntry = {
    phone: phone,
    recruiterName: activeOutreachTask?.recruiterName || 'Recruiter',
    jobTitle: activeOutreachTask?.jobTitle || 'Role',
    company: activeOutreachTask?.company || '',
    urn: activeOutreachTask?.urn || '',
    sentAt: nowIsoStr
  };

  if (existingLogIndex >= 0) {
    contactedLog[existingLogIndex] = { ...contactedLog[existingLogIndex], ...logEntry };
  } else {
    contactedLog.unshift(logEntry);
  }

  const updatedLeads = waLeads.map(l => {
    if (l.cleanPhone === phone || (activeOutreachTask && l.id === activeOutreachTask.leadId)) {
      return { ...l, status: 'sent', sentAt: nowIsoStr };
    }
    return l;
  });

  await chrome.storage.local.set({
    waLeads: updatedLeads,
    contactedPhones: contactedPhones,
    contactedLog: contactedLog
  });

  chrome.tabs.query({ url: ["https://*.linkedin.com/*", "http://*.linkedin.com/*"] }, (tabs) => {
    tabs.forEach(t => {
      chrome.tabs.sendMessage(t.id, {
        type: 'LEAD_MESSAGE_SENT',
        payload: {
          phone: phone,
          urn: activeOutreachTask ? activeOutreachTask.urn : '',
          leadId: activeOutreachTask ? activeOutreachTask.leadId : ''
        }
      }).catch(() => {});
    });
  });

  const targetTabId = (sender && sender.tab && sender.tab.id) || (activeOutreachTask ? activeOutreachTask.tabId : null);
  const shouldClose = payload.autoClose !== false;
  if (shouldClose && targetTabId) {
    setTimeout(() => {
      chrome.tabs.remove(targetTabId).catch(() => {}); // closing it brings the LinkedIn tab back
    }, 1000);
  } else if (targetTabId) {
    setTimeout(() => void returnFromOutreachTab(targetTabId), 800);
  }

  activeOutreachTask = null;
  return { success: true };
}

// ── Email Outreach Pro Helpers ──
async function saveEmailLeadToStorage(lead) {
  const { emailLeads = [], contactedEmails = [] } = await chrome.storage.local.get(['emailLeads', 'contactedEmails']);
  const cleanEmail = (lead.email || '').toLowerCase().trim();
  if (!cleanEmail) return { success: false, error: 'Empty email' };

  const existingIndex = emailLeads.findIndex(l => l.email === cleanEmail || (lead.urn && l.urn === lead.urn && l.email === cleanEmail));
  const isAlreadyContacted = contactedEmails.map(e => e.toLowerCase().trim()).includes(cleanEmail);

  const leadRecord = {
    id: lead.id || `lead_email_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    urn: lead.urn || '',
    recruiterName: lead.recruiterName || 'Hiring Manager',
    jobTitle: lead.jobTitle || 'Developer',
    company: lead.company || '',
    email: cleanEmail,
    matchedKeyword: lead.matchedKeyword || 'Hiring Post',
    postSnippet: lead.postSnippet || '',
    postUrl: lead.postUrl || '',
    timestamp: lead.timestamp || new Date().toISOString(),
    status: isAlreadyContacted ? 'sent' : (lead.status || 'pending')
  };

  if (existingIndex >= 0) {
    emailLeads[existingIndex] = { ...emailLeads[existingIndex], ...leadRecord };
  } else {
    emailLeads.unshift(leadRecord);
  }

  while (emailLeads.length > 350) {
    emailLeads.pop();
  }

  await chrome.storage.local.set({ emailLeads });
  return { success: true, lead: leadRecord };
}

async function handleDispatchEmail(payload, sender) {
  const lead = payload?.lead || payload;
  const { emailSettings, contactedEmails = [] } = await chrome.storage.local.get(['emailSettings', 'contactedEmails']);
  const settings = emailSettings || DEFAULT_EMAIL_SETTINGS;
  const cleanEmail = (lead.email || '').toLowerCase().trim();
  if (!cleanEmail) {
    throw new Error('Invalid email: ' + lead.email);
  }

  const clientMode = payload?.client || settings.emailClient || 'gmail_web';

  const cleanEmailSettings = stripBuiltInOutreachText("email", settings);
  let subject = payload?.subjectTemplate || cleanEmailSettings.subjectTemplate || "";
  subject = subject.replace(/{name}/g, lead.recruiterName || 'Hiring Manager');
  subject = subject.replace(/{job_title}/g, () => outreachJobTitle(lead));
  subject = subject.replace(/{company}/g, lead.company || 'your team');
  subject = subject.replace(/{email}/g, cleanEmail);

  let body = payload?.messageTemplate || cleanEmailSettings.messageTemplate || "";
  if (!subject.trim() || !body.trim()) {
    throw new Error(NO_EMAIL_TEXT_ERROR);
  }
  body = body.replace(/{name}/g, lead.recruiterName || 'Hiring Manager');
  body = body.replace(/{job_title}/g, () => outreachJobTitle(lead));
  body = body.replace(/{company}/g, lead.company || 'your team');
  body = body.replace(/{email}/g, cleanEmail);
  if (/\{(my_details|resume_link|post_link)\}/.test(body)) body = fillOutreachExtras(body, await getOutreachDetails(), lead);
  // The subject is one line: {post_link} may be used there, the details and resume belong in the body.
  subject = fillOutreachExtras(subject, { details: [], resumeLink: "" }, lead).replace(/\s*\n\s*/g, " ").trim();

  // Strict single-tab policy: close any prior Email outreach tab before opening next
  if (activeEmailOutreachTask && activeEmailOutreachTask.tabId) {
    await takeOutreachOrigin(activeEmailOutreachTask.tabId);
    try {
      await chrome.tabs.remove(activeEmailOutreachTask.tabId);
    } catch {
      // already closed
    }
  }

  activeEmailOutreachTask = {
    leadId: lead.id,
    urn: lead.urn || '',
    email: cleanEmail,
    recruiterName: lead.recruiterName,
    jobTitle: lead.jobTitle,
    company: lead.company,
    postSnippet: lead.postSnippet || '',
    postUrl: lead.postUrl || '',
    autoClose: settings.autoCloseTab,
    startTime: Date.now()
  };

  let targetUrl = '';
  if (clientMode === 'gmail_web') {
    targetUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(cleanEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const originTabId = sender?.tab?.id || null;
    const tab = await chrome.tabs.create({
      url: targetUrl,
      active: true,
      ...(originTabId ? { openerTabId: originTabId, windowId: sender.tab.windowId } : {})
    });
    activeEmailOutreachTask.tabId = tab.id;
    await rememberOutreachOrigin(tab.id, originTabId);
    // content_gmail.js will handle auto-send and send EMAIL_MESSAGE_SENT
    return { success: true, tabId: tab.id, email: cleanEmail, client: 'gmail_web' };
  } else {
    targetUrl = `mailto:${cleanEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const tab = await chrome.tabs.create({ url: targetUrl, active: false });
    activeEmailOutreachTask.tabId = tab.id;
    setTimeout(() => {
      chrome.tabs.remove(tab.id).catch(() => {});
    }, 1500);
    await handleEmailMessageSent({ email: cleanEmail });
    return { success: true, email: cleanEmail, client: 'mailto' };
  }
}

async function handleEmailMessageSent(payload, sender) {
  const email = (payload?.email || (activeEmailOutreachTask ? activeEmailOutreachTask.email : null) || '').toLowerCase().trim();
  if (!email) return { success: false };

  const { emailLeads = [], contactedEmails = [], contactedEmailLog = [] } = await chrome.storage.local.get(['emailLeads', 'contactedEmails', 'contactedEmailLog']);

  const cleanContacted = contactedEmails.map(e => e.toLowerCase().trim());
  if (!cleanContacted.includes(email)) {
    cleanContacted.push(email);
  }

  const nowIsoStr = new Date().toISOString();
  const existingLogIndex = contactedEmailLog.findIndex(item => (item.email || '').toLowerCase().trim() === email);
  const logEntry = {
    email: email,
    recruiterName: activeEmailOutreachTask?.recruiterName || 'Recruiter',
    jobTitle: activeEmailOutreachTask?.jobTitle || 'Role',
    company: activeEmailOutreachTask?.company || '',
    urn: activeEmailOutreachTask?.urn || '',
    sentAt: nowIsoStr
  };

  if (existingLogIndex >= 0) {
    contactedEmailLog[existingLogIndex] = { ...contactedEmailLog[existingLogIndex], ...logEntry };
  } else {
    contactedEmailLog.unshift(logEntry);
  }

  const updatedLeads = emailLeads.map(l => {
    if ((l.email || '').toLowerCase().trim() === email || (activeEmailOutreachTask && l.id === activeEmailOutreachTask.leadId)) {
      return { ...l, status: 'sent', sentAt: nowIsoStr };
    }
    return l;
  });

  await chrome.storage.local.set({
    emailLeads: updatedLeads,
    contactedEmails: cleanContacted,
    contactedEmailLog: contactedEmailLog
  });

  chrome.tabs.query({ url: ["https://*.linkedin.com/*", "http://*.linkedin.com/*"] }, (tabs) => {
    tabs.forEach(t => {
      chrome.tabs.sendMessage(t.id, {
        type: 'EMAIL_LEAD_SENT',
        payload: {
          email: email,
          urn: activeEmailOutreachTask ? activeEmailOutreachTask.urn : '',
          leadId: activeEmailOutreachTask ? activeEmailOutreachTask.leadId : ''
        }
      }).catch(() => {});
    });
  });

  const shouldClose = payload?.autoClose !== undefined ? payload.autoClose : (activeEmailOutreachTask ? activeEmailOutreachTask.autoClose : false);
  if (shouldClose && sender && sender.tab && sender.tab.id) {
    setTimeout(() => {
      chrome.tabs.remove(sender.tab.id).catch(() => {}); // closing it brings the LinkedIn tab back
    }, 1400);
  } else if (sender && sender.tab && sender.tab.id) {
    setTimeout(() => void returnFromOutreachTab(sender.tab.id), 800);
  }

  activeEmailOutreachTask = null;
  return { success: true };
}

function addAcLog(message, type = 'info') {
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const entry = { timestamp, message, type, id: Date.now() + Math.random() };
  acAppState.recentLogs.unshift(entry);
  if (acAppState.recentLogs.length > 50) acAppState.recentLogs.pop();
  return entry;
}

function addAcDebugLog(category, message, details = null) {
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 });
  const entry = {
    timestamp,
    category,
    message,
    details: details ? (typeof details === 'object' ? JSON.stringify(details) : String(details)) : null,
    id: Date.now() + Math.random()
  };
  acAppState.debugLogs.unshift(entry);
  if (acAppState.debugLogs.length > 150) acAppState.debugLogs.pop();
  return entry;
}

async function getJsoContacts() {
  const r = await chrome.storage.local.get(JSO_STORAGE_KEY);
  return r[JSO_STORAGE_KEY] ?? [];
}

async function addJsoContact(contact) {
  const contacts = await getJsoContacts();
  if (contacts.length >= MAX_JSO_CONTACTS) return { capped: true };
  const makeKey = c => (c.email || `${c.name}||${c.company}`).toLowerCase().trim();
  const seen = new Set(contacts.map(makeKey));
  if (seen.has(makeKey(contact))) return { duplicate: true };

  const updated = [...contacts, {
    ...contact,
    id: `hr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    collectedAt: new Date().toISOString(),
  }];
  await chrome.storage.local.set({ [JSO_STORAGE_KEY]: updated });
  return { added: true, count: updated.length };
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await getSettings();
  const capState = await getDailyCapState();
  const existing = await chrome.storage.local.get([
    "cpPendingQuestions",
    "cpAppliedHistory",
    "cpFailedHistory",
    "cpExternalHistory",
    "cpSkippedHistory",
    "waSettings",
    "waLeads",
    "contactedPhones",
    "contactedLog",
    "emailSettings",
    "emailLeads",
    "contactedEmails",
    "contactedEmailLog",
    "autoCommentSettings",
    "totalCommentedCount",
    "commentedUrns",
    JSO_STORAGE_KEY,
    RUN_SUMMARY_STORAGE_KEY,
  ]);

  await chrome.storage.local.set({
    cpSettings: settings,
    cpState: await getState(),
    cpPendingQuestions: Array.isArray(existing.cpPendingQuestions) ? existing.cpPendingQuestions : [],
    cpAppliedHistory: Array.isArray(existing.cpAppliedHistory) ? existing.cpAppliedHistory : [],
    cpFailedHistory: Array.isArray(existing.cpFailedHistory) ? existing.cpFailedHistory : [],
    cpExternalHistory: Array.isArray(existing.cpExternalHistory) ? existing.cpExternalHistory : [],
    cpSkippedHistory: Array.isArray(existing.cpSkippedHistory) ? existing.cpSkippedHistory : [],
    waSettings: stripBuiltInOutreachText("wa", { ...DEFAULT_WA_SETTINGS, ...(existing.waSettings || {}) }),
    waLeads: Array.isArray(existing.waLeads) ? existing.waLeads : [],
    contactedPhones: Array.isArray(existing.contactedPhones) ? existing.contactedPhones : [],
    contactedLog: Array.isArray(existing.contactedLog) ? existing.contactedLog : [],
    emailSettings: stripBuiltInOutreachText("email", { ...DEFAULT_EMAIL_SETTINGS, ...(existing.emailSettings || {}) }),
    emailLeads: Array.isArray(existing.emailLeads) ? existing.emailLeads : [],
    contactedEmails: Array.isArray(existing.contactedEmails) ? existing.contactedEmails : [],
    contactedEmailLog: Array.isArray(existing.contactedEmailLog) ? existing.contactedEmailLog : [],
    autoCommentSettings: stripBuiltInOutreachText("comment", { ...DEFAULT_AC_SETTINGS, ...(existing.autoCommentSettings || {}) }),
    totalCommentedCount: typeof existing.totalCommentedCount === 'number' ? existing.totalCommentedCount : 0,
    commentedUrns: Array.isArray(existing.commentedUrns) ? existing.commentedUrns : [],
    [JSO_STORAGE_KEY]: Array.isArray(existing[JSO_STORAGE_KEY]) ? existing[JSO_STORAGE_KEY] : [],
    [RUN_SUMMARY_STORAGE_KEY]:
      existing?.[RUN_SUMMARY_STORAGE_KEY] && typeof existing[RUN_SUMMARY_STORAGE_KEY] === "object"
        ? existing[RUN_SUMMARY_STORAGE_KEY]
        : { currentRunId: null, runs: [], updatedAt: nowIso() },
    [DAILY_CAP_STORAGE_KEY]: capState,
  });
});

// ------------------------------------------------------------------ Upwork (src/upwork/content_upwork.js)
// The Upwork tab refreshes itself; this watchdog only revives it when its checks stopped (tab discarded or
// asleep). It never submits anything: the user always clicks Submit on Upwork.
const UPWORK_WATCHDOG_ALARM = "cpUpworkWatchdog";
const UPWORK_STATE_KEY = "cpUpworkState";
const UPWORK_PREFS_KEY = "cpUpworkPrefs";
const UPWORK_STALE_MS = 10 * 60 * 1000;

function upworkQuietNow(prefs) {
  const start = Number(prefs?.quietStart);
  const end = Number(prefs?.quietEnd);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start === end) return false;
  if (start < 0 || start > 23 || end < 0 || end > 23) return false;
  const hour = new Date().getHours();
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

async function upworkWatchdog() {
  const data = await chrome.storage.local.get([UPWORK_STATE_KEY, UPWORK_PREFS_KEY]);
  const state = data?.[UPWORK_STATE_KEY] || {};
  if (!state.watching || state.paused || upworkQuietNow(data?.[UPWORK_PREFS_KEY])) return;
  if (Date.now() < Number(state.sleepUntil || 0)) return; // daily refresh cap reached: sleeping until midnight
  if (Date.now() - Number(state.lastCheckAt || 0) < UPWORK_STALE_MS) return;
  const tabs = await chrome.tabs.query({ url: ["https://www.upwork.com/nx/search/jobs*", "https://www.upwork.com/nx/find-work*"] });
  if (tabs[0]?.id) await chrome.tabs.reload(tabs[0].id).catch(() => {});
}

/** POST to the dashboard API (same origin search and auth as CP_AI_ANSWER). */
// Tester reports that could not be sent (dashboard unreachable) wait here and go with the next one.
const TESTER_PENDING_KEY = "cpTesterPending";
async function sendTesterReport(report) {
  if (!report || typeof report !== "object") return { ok: false, error: "No report" };
  const stored = (await chrome.storage.local.get(TESTER_PENDING_KEY))?.[TESTER_PENDING_KEY] || [];
  const queue = [...stored, { ...report, extVersion: chrome.runtime.getManifest().version }].slice(-20);
  const left = [];
  for (const item of queue) {
    const res = await postToPortal("/api/extension/tester-report", item);
    // 403 NOT_TESTER and bad payloads are dropped; only "could not reach" is kept for later.
    if (!res.ok && /reach|fetch|network/i.test(String(res.error || ""))) left.push(item);
  }
  await chrome.storage.local.set({ [TESTER_PENDING_KEY]: left });
  return { ok: left.length === 0 };
}

async function postToPortal(path, body) {
  const settings = await getSettings();
  const preferred = getPortalOrigin();
  const candidates = preferred ? [preferred, ...(await detectPortalOriginsFromTabs()).filter((o) => o !== preferred)] : await detectPortalOriginsFromTabs();
  const targetOrigins = candidates.length ? candidates : [settings.apiBaseUrl ? new URL(settings.apiBaseUrl).origin : "http://localhost:3000"];
  let lastError = "Could not reach the AutoApply CV dashboard. Open it once and stay logged in.";
  for (const origin of targetOrigins) {
    try {
      const res = await fetch(`${origin}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(settings.authToken ? { Authorization: settings.authToken.startsWith("Bearer ") ? settings.authToken : `Bearer ${settings.authToken}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify(body || {}),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) return { ok: true, data: json.data };
      if (json?.message || json?.error) lastError = String(json.message || json.error);
    } catch {
      // try next origin
    }
  }
  return { ok: false, error: lastError };
}

// GET from the portal with the signed-in session (reads are allowed from the extension; writes go through
// postToPortal and the middleware's allow-list). Same origin order as postToPortal.
async function getFromPortal(path) {
  const settings = await getSettings();
  const preferred = getPortalOrigin();
  const candidates = preferred ? [preferred, ...(await detectPortalOriginsFromTabs()).filter((o) => o !== preferred)] : await detectPortalOriginsFromTabs();
  const targetOrigins = [...new Set([...candidates, ...(settings.apiBaseUrl ? [new URL(settings.apiBaseUrl).origin] : []), ...PORTAL_FALLBACK_ORIGINS])];
  let last = { ok: false, status: 0, error: "Could not reach the AutoApply CV dashboard. Open it once and stay logged in." };
  for (const origin of targetOrigins) {
    try {
      const res = await fetch(`${origin}${path}`, {
        method: "GET",
        headers: settings.authToken ? { Authorization: settings.authToken.startsWith("Bearer ") ? settings.authToken : `Bearer ${settings.authToken}` } : {},
        credentials: "include",
        signal: AbortSignal.timeout(8000),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) return { ok: true, data: json.data };
      // 404 = signed in, nothing saved: a real answer, stop here.
      if (res.status === 404) return { ok: false, status: 404, error: String(json?.message || "Not saved") };
      last = { ok: false, status: res.status, error: String(json?.message || last.error) };
    } catch {
      // try next origin
    }
  }
  return last;
}

// ── Team dashboard: the candidate open in the private window ─────────────────────
// Kept in chrome.storage.session (cleared when the browser closes). Private windows share one login, so there is
// at most one candidate. "open" = that window still exists.
const PRIVATE_CANDIDATE_KEY = "cpPrivateCandidate";
async function setPrivateCandidate(value) {
  try {
    await chrome.storage.session.set({ [PRIVATE_CANDIDATE_KEY]: value });
  } catch {
    // storage.session unavailable: nothing remembered
  }
}
async function getPrivateCandidate() {
  let saved = null;
  try {
    saved = (await chrome.storage.session.get(PRIVATE_CANDIDATE_KEY))[PRIVATE_CANDIDATE_KEY] || null;
  } catch {
    saved = null;
  }
  if (!saved?.windowId) return { open: false };
  const win = await chrome.windows.get(saved.windowId).catch(() => null);
  if (!win) {
    await chrome.storage.session.remove(PRIVATE_CANDIDATE_KEY).catch(() => null);
    return { open: false };
  }
  // The tab may have been closed while the window stays open: keep the window, forget the tab.
  const tab = saved.tabId ? await chrome.tabs.get(saved.tabId).catch(() => null) : null;
  return { open: true, candidateId: saved.candidateId, name: saved.name, windowId: saved.windowId, tabId: tab ? saved.tabId : null };
}
// After the one-time login link has logged the private window in (its tab left /api/team/login-link), open the
// job site in a new tab of the same window. The auto login script takes it from there (saved site login, OTP).
async function openSiteAfterLogin(windowId, loginTabId, siteUrl, message) {
  // Signed in = /team/campaign-signin set its title "Signed in" (after giving this extension the candidate's settings
  // and token, see its page); an expired or used link shows "Login link" instead. Older servers sent a static
  // "Signed in" page, so the title check covers both. If the page takes too long, go on anyway once it is there.
  const loggedIn = await new Promise((resolve) => {
    let lastUrl = "";
    const timer = setTimeout(() => done(/\/team\/campaign-signin/.test(lastUrl)), 30000);
    function done(value) {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve(value);
    }
    function onUpdated(tabId, info, tab) {
      if (tabId !== loginTabId) return;
      const url = String(tab?.url || "");
      if (url) lastUrl = url;
      if (tab?.title === "Signed in") done(true);
      else if (info.status === "complete" && tab?.title === "Login link") done(false);
      // Any other page that finished loading (not the link, not the sign-in page still working): signed in.
      else if (info.status === "complete" && url && !url.includes("/api/team/login-link") && !url.includes("/team/campaign-signin")) done(true);
    }
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
  if (!loggedIn) return false;
  try {
    // Same tab goes to the job site (the auto login script takes it from there: saved site login, OTP).
    const tab = await chrome.tabs.update(loginTabId, { url: siteUrl, active: true }).catch(() => chrome.tabs.create({ windowId, url: siteUrl, active: true }));
    await setPrivateCandidate({
      candidateId: String(message.candidateId || ""),
      name: String(message.name || ""),
      windowId,
      tabId: tab?.id ?? loginTabId,
      at: Date.now(),
    });
  } catch {
    // window closed meanwhile
  }
  return true;
}

try {
  chrome.windows.onRemoved.addListener(async (windowId) => {
    try {
      const saved = (await chrome.storage.session.get(PRIVATE_CANDIDATE_KEY))[PRIVATE_CANDIDATE_KEY];
      if (saved?.windowId === windowId) {
        await chrome.storage.session.remove(PRIVATE_CANDIDATE_KEY);
        // The candidate's bearer token (from /team/campaign-signin) goes with their window: server calls are the
        // normal window's account again. Their settings stay until that account's dashboard syncs again.
        await saveSettings({ authToken: "" });
      }
    } catch {
      // ignore
    }
  });
} catch {
  // windows API unavailable
}

// ── Auto login: OTP notifications (src/autologin/content_autologin.js) ─────────────
// One notification per site + tab every 3 minutes; clicking it brings that tab to the front.
const loginOtpNotices = new Map(); // notificationId -> { tabId, windowId }
const loginOtpLastShown = new Map(); // `${site}:${tabId}` -> ms
async function showLoginOtpNotification({ site, label, name }, sender) {
  const tabId = sender?.tab?.id;
  const key = `${site}:${tabId}`;
  if (Date.now() - (loginOtpLastShown.get(key) || 0) < 3 * 60 * 1000) return { ok: true, skipped: true };
  loginOtpLastShown.set(key, Date.now());
  const id = `cp-login-otp-${site}-${tabId}-${Date.now()}`;
  const siteLabel = String(label || site);
  try {
    await chrome.notifications.create(id, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("icons/icon128.png"),
      title: `${siteLabel} needs an OTP`,
      message: `${name ? `${name}: ` : ""}${siteLabel} sent a login code to the candidate's email or phone. Click here to open the tab and enter it.`,
      priority: 2,
      requireInteraction: true,
    });
    if (tabId) loginOtpNotices.set(id, { tabId, windowId: sender?.tab?.windowId });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}
try {
  chrome.notifications.onClicked.addListener(async (id) => {
    const target = loginOtpNotices.get(id);
    if (!target) return;
    loginOtpNotices.delete(id);
    await chrome.tabs.update(target.tabId, { active: true }).catch(() => null);
    if (target.windowId) await chrome.windows.update(target.windowId, { focused: true }).catch(() => null);
    chrome.notifications.clear(id);
  });
  chrome.notifications.onClosed.addListener((id) => loginOtpNotices.delete(id));
} catch {
  // notifications permission missing (older install): the in-page note still shows
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === UPWORK_WATCHDOG_ALARM) {
    try {
      await upworkWatchdog();
    } catch {
      // next alarm
    }
    return;
  }
  if (alarm.name === PORTAL_IMPORT_ALARM) {
    await flushPortalImports();
    await schedulePortalImports(await getPortalQueue());
    return;
  }
  if (alarm.name === ANSWER_UPLOAD_ALARM) {
    try {
      await flushAnswerUploads();
    } catch {
      // retried on the next alarm
    }
    return;
  }
  if (alarm.name !== "cpPortalAnswerPoll") return;
  try {
    const snap = await chrome.storage.local.get(["cpPendingQuestions", PORTAL_ANSWER_POLL_STARTED_KEY]);
    const pending = Array.isArray(snap?.cpPendingQuestions) ? snap.cpPendingQuestions : [];
    const startedAt = Number(snap?.[PORTAL_ANSWER_POLL_STARTED_KEY]) || 0;
    const expired = !startedAt || Date.now() - startedAt > PORTAL_ANSWER_POLL_MAX_MS;
    if (!pending.length || expired) {
      chrome.alarms.clear("cpPortalAnswerPoll");
      portalAnswerPollTimer = null;
      return;
    }
    await refreshPortalScreeningAnswersIntoSettings();
  } catch {
    // ignore
  }
});

// Per site: on job sites (LinkedIn jobs, Naukri, Indeed, Upwork) the toolbar icon opens that tab's side
// panel; everywhere else (the AutoApply CV website, any other site) it opens the popup. The side panel is
// set per tab, so it closes when the user moves to another site. Without a side panel (older Chrome /
// Edge) the popup is used everywhere.
// ── "Open AutoApply CV" bubble on job sites opened from AutoApply CV ──
// LinkedIn redirects its job search (/jobs/search -> /jobs/search-results) and drops the #autoapply-open=1
// marker on the way, so the page can't rely on its address. Instead the tab is remembered here (session
// storage, survives this worker restarting) and the page's bridge asks on load (CP_SIDEBAR_ATTENTION_CHECK).
const ATTENTION_KEY = "cpAttentionTabs";
const ATTENTION_TTL_MS = 3 * 60 * 1000;
let attentionRequestedAt = 0; // a dashboard click asked; the next new tab within a few seconds is the one
let lastCreatedTab = { id: null, at: 0 }; // ...or the tab was created just before the request arrived

async function readAttentionTabs() {
  try {
    return (await chrome.storage.session.get(ATTENTION_KEY))?.[ATTENTION_KEY] || {};
  } catch {
    return {};
  }
}

async function markAttentionTab(tabId) {
  if (tabId == null) return;
  const tabs = await readAttentionTabs();
  const now = Date.now();
  for (const [id, until] of Object.entries(tabs)) if (until < now) delete tabs[id];
  tabs[tabId] = now + ATTENTION_TTL_MS;
  await chrome.storage.session.set({ [ATTENTION_KEY]: tabs }).catch(() => {});
}

async function clearAttentionTab(tabId) {
  const tabs = await readAttentionTabs();
  if (!(tabId in tabs)) return;
  delete tabs[tabId];
  await chrome.storage.session.set({ [ATTENTION_KEY]: tabs }).catch(() => {});
}

chrome.tabs.onCreated.addListener((tab) => {
  lastCreatedTab = { id: tab.id, at: Date.now() };
  if (Date.now() - attentionRequestedAt < 10_000) {
    attentionRequestedAt = 0;
    void markAttentionTab(tab.id);
  }
});
chrome.tabs.onRemoved.addListener((tabId) => void clearAttentionTab(tabId));

// ── LinkedIn location IDs ──
// LinkedIn's public (logged-out) job search location autocomplete: name -> geoId, no login needed.
// Spellings it doesn't match are mapped first. Keep in sync with src/lib/linkedin-geo.ts on the website.
const GEO_NAME_ALIASES = {
  banglore: "Bengaluru", bangalore: "Bengaluru", bengalore: "Bengaluru",
  gurgaon: "Gurugram", bombay: "Mumbai", madras: "Chennai", calcutta: "Kolkata", poona: "Pune",
  cochin: "Kochi", trivandrum: "Thiruvananthapuram", vizag: "Visakhapatnam", baroda: "Vadodara",
  mysore: "Mysuru", "delhi ncr": "Delhi", ncr: "Delhi", uk: "United Kingdom", "u.k.": "United Kingdom",
  england: "United Kingdom", usa: "United States", us: "United States", "u.s.": "United States",
  uae: "United Arab Emirates",
};

/** { id, name } for a place, or null when LinkedIn doesn't know it. Throws on network errors. */
async function lookupLinkedInGeo(rawName) {
  const name = String(rawName || "").trim().slice(0, 80);
  if (!name) return null;
  const query = GEO_NAME_ALIASES[name.toLowerCase().replace(/\s+/g, " ")] || name;
  const url = `https://www.linkedin.com/jobs-guest/api/typeaheadHits?query=${encodeURIComponent(query)}` +
    "&typeaheadType=GEO&geoTypes=POPULATED_PLACE,ADMIN_DIVISION_2,MARKET_AREA,COUNTRY_REGION";
  const res = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`LinkedIn location lookup failed (HTTP ${res.status})`);
  const hits = await res.json();
  const first = Array.isArray(hits) ? hits.find((h) => /^\d+$/.test(String(h?.id || ""))) : null;
  return first ? { id: String(first.id), name: String(first.displayName || query) } : null;
}

const POPUP_PATH = "src/ui/popup.html";
const SIDE_PANEL_PATH = "src/sidepanel/sidepanel.html";
// All of LinkedIn, not only /jobs: the WhatsApp / Email outreach widgets use the side panel too (src/sidepanel/outreach-bridge.js).
const JOB_SITE_RE = /^https:\/\/([a-z0-9-]+\.)*(linkedin\.com|naukri\.com|indeed\.com|upwork\.com)(\/|$|\?|#)/i;
const isJobSite = (url) => JOB_SITE_RE.test(String(url || ""));

async function syncTabSurface(tabId, url) {
  if (tabId == null || tabId < 0) return;
  const jobSite = isJobSite(url);
  try {
    await chrome.action.setPopup({ tabId, popup: jobSite ? "" : POPUP_PATH });
    await chrome.sidePanel.setOptions({ tabId, path: SIDE_PANEL_PATH, enabled: jobSite });
  } catch {
    // the tab closed meanwhile
  }
}

if (chrome.sidePanel?.setPanelBehavior) {
  chrome.action.setPopup({ popup: POPUP_PATH });
  chrome.sidePanel.setOptions({ enabled: false }).catch(() => {});
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  chrome.tabs.query({}).then((tabs) => tabs.forEach((tab) => void syncTabSurface(tab.id, tab.url))).catch(() => {});
  chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (info.url || info.status === "loading" || info.status === "complete") void syncTabSurface(tabId, tab?.url || info.url);
  });
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    chrome.tabs.get(tabId).then((tab) => syncTabSurface(tabId, tab.url)).catch(() => {});
  });
} else {
  chrome.action.setPopup({ popup: POPUP_PATH });
}

// Chrome side panel (src/sidepanel): its own listener, answered at once. sidePanel.open must run in the same
// turn as the user's click on the page's "AutoApply" button, before anything is awaited.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "CP_SIDE_PANEL_SUPPORTED") {
    sendResponse({ supported: Boolean(chrome.sidePanel?.open) });
    return false;
  }
  if (message?.type === "CP_OPEN_SIDE_PANEL") {
    const tabId = sender?.tab?.id;
    if (chrome.sidePanel?.open && tabId != null) {
      // This tab's own panel (enabled for job sites by syncTabSurface). Opened before anything is awaited.
      chrome.sidePanel.open({ tabId }).then(
        () => sendResponse({ ok: true }),
        (error) => sendResponse({ ok: false, error: String(error?.message || error) })
      );
      return true;
    }
    sendResponse({ ok: false, error: "No side panel in this browser" });
    return false;
  }
  if (message?.type === "CP_OPEN_TAB" && /^https?:\/\//.test(String(message.url || ""))) {
    chrome.tabs.create({ url: message.url });
    sendResponse({ ok: true });
    return false;
  }
  return false;
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (!message || !message.type) return;


    if (message.type === "CP_GET_SELECTORS") {
      const selectors = await getRemoteSelectors();
      sendResponse({ ok: true, selectors: selectors?.selectors || null, version: selectors?.version || 0 });
      return;
    }

    if (message.type === "CP_GET_BOOTSTRAP") {
      const dailyCap = await getDailyCapState();
      const state = await getState();
      const runStore = await getRunSummariesState();
      const currentRunSummary = getCurrentRunSummary(runStore, state);
      const durableState = withDurableRunCounts(state, currentRunSummary);
      const history = await getRunHistory();
      const historySummary = summarizeHistoryForExport(history, durableState.startedAt, currentRunSummary);
      sendResponse({
        ok: true,
        state: durableState,
        settings: await getSettings(),
        dailyCap: {
          cap: dailyCap.cap,
          used: dailyCap.used,
          remaining: Math.max(0, dailyCap.cap - dailyCap.used),
          resetAt: dailyCap.resetAt,
        },
        currentRunSummary,
        runSummaries: runStore,
        historySummary,
        portalQuota: getPortalQuota(),
      });
      return;
    }

    if (message.type === "CP_SET_PORTAL_QUOTA") {
      setPortalQuota(message.data || null);
      sendResponse({ ok: true, portalQuota: getPortalQuota() });
      // Best-effort: if we have queued applies, try syncing now that we have an origin and likely auth cookies.
      void getPortalQueue().then(schedulePortalImports);
      return;
    }

    if (message.type === "CP_TESTER_REPORT") {
      // Tester mode (src/tester/tester.js): one applied / failed / stuck result for Admin > Test reports.
      sendResponse(await sendTesterReport(message.report));
      return;
    }

    if (message.type === "CP_GET_PORTAL_QUOTA") {
      // refresh: true = ask the portal for the current Hires balance first (Naukri checks before each apply).
      if (message.refresh) await refreshPortalQuota().catch(() => false);
      sendResponse({ ok: true, portalQuota: getPortalQuota() });
      return;
    }

    if (message.type === "CP_ENSURE_PREFERENCES") {
      const settings = await ensurePreferencesFromPortal();
      sendResponse({ ok: true, hasTitles: normalizeArray(settings.searchTerms).length > 0 });
      return;
    }

    if (message.type === "CP_START") {
      let settings = await ensurePreferencesFromPortal().catch(() => getSettings());
      const dailyCap = await getDailyCapState();
      const remaining = Math.max(0, dailyCap.cap - dailyCap.used);
      let spendable = portalSpendable();
      if (remaining <= 0 && spendable <= 0) {
        // If we don't yet have portal quota loaded, refresh once before blocking (fresh: they may have just bought Hires).
        await refreshPortalQuota({ force: true });
        spendable = portalSpendable();
      }
      if (remaining <= 0 && spendable <= 0) {
        await pushLog("Out of Hires: run blocked. Upgrade to continue.", "warn");
        sendResponse({
          ok: false,
          error: "Out of Hires: your free applications are used up and you have no Hires left. Upgrade to keep applying.",
          errorCode: "DAILY_CAP_REACHED",
          dailyCap: {
            cap: dailyCap.cap,
            used: dailyCap.used,
            remaining,
            resetAt: dailyCap.resetAt,
          },
        });
        return;
      }
      // If the user has spendable Hires/free credits, lift the per-run apply limit automatically
      // so runs don't stop after 3. User can still override in settings.
      if (spendable > 3) {
        const desired = Math.min(200, Math.max(5, Math.floor(spendable)));
        const currentMax = Number(settings.maxApplicationsPerRun || 0);
        if (!Number.isFinite(currentMax) || currentMax < desired) {
          settings = await saveSettings({ maxApplicationsPerRun: desired });
          await pushLog(`Auto-adjusted max applies per run to ${desired}`, "info");
        }
      }

      const state = await getState();
      const forceRestart = Boolean(message.forceRestart);
      const modeText = settings.dryRun
        ? "dry-run (no submit)"
        : settings.autoSubmit
        ? "auto-submit (will click Submit)"
        : "manual submit (no auto-submit)";
      if (state.running && !state.paused) {
        if (forceRestart) {
          if (state.startedAt) {
            await finishRunSummary(state.startedAt, nowIso());
          }
          const nextRunId = nowIso();
          const reset = await setState({
            ...state,
            running: false,
            paused: false,
            startedAt: null,
            applied: 0,
            skipped: 0,
            failed: 0,
            lastError: null
          });
          await pushLog("Run force-restarted by operator", "warn");
          const next = await setState({
            ...reset,
            running: true,
            paused: false,
            startedAt: nextRunId,
            lastError: null
          });
          await activateRunSummary(nextRunId, nextRunId);
        await pushLog(`Run started: ${modeText}`, "info");
        sendResponse({ ok: true, state: next });
        return;
      }
      await pushLog("Start ignored (already running)", "warn");
      sendResponse({ ok: true, state: withDurableRunCounts(state, getCurrentRunSummary(await getRunSummariesState(), state)) });
      return;
    }
      const nextRunId = String(state.startedAt || "").trim() || nowIso();
      const next = await setState({
        ...state,
        running: true,
        paused: false,
        startedAt: nextRunId,
        lastError: null
      });
      await activateRunSummary(nextRunId, nextRunId);
      await pushLog(`Run started: ${modeText}`, "info");
      sendResponse({ ok: true, state: next });
      return;
    }

    if (message.type === "CP_PAUSE") {
      const state = await getState();
      const next = await setState({
        ...state,
        paused: true,
        running: false
      });
      if (state.startedAt) {
        await activateRunSummary(state.startedAt, state.startedAt);
      }
      await pushLog("Run paused", "warn");
      sendResponse({ ok: true, state: next });
      return;
    }

    if (message.type === "CP_RESUME") {
      const dailyCap = await getDailyCapState();
      const remaining = Math.max(0, dailyCap.cap - dailyCap.used);
      let spendable = portalSpendable();
      if (remaining <= 0 && spendable <= 0) {
        await refreshPortalQuota({ force: true });
        spendable = portalSpendable();
      }
      if (remaining <= 0 && spendable <= 0) {
        await pushLog("Resume blocked: daily apply cap reached.", "warn");
        sendResponse({
          ok: false,
          error: "Daily application cap reached (3/day).",
          errorCode: "DAILY_CAP_REACHED",
          dailyCap: {
            cap: dailyCap.cap,
            used: dailyCap.used,
            remaining,
            resetAt: dailyCap.resetAt,
          },
        });
        return;
      }
      const state = await getState();
      const nextRunId = String(state.startedAt || "").trim() || nowIso();
      const next = await setState({
        ...state,
        startedAt: nextRunId,
        paused: false,
        running: true
      });
      await activateRunSummary(nextRunId, nextRunId);
      await pushLog("Run resumed", "info");
      sendResponse({ ok: true, state: next });
      return;
    }

    if (message.type === "CP_STOP") {
      const state = await getState();
      if (state.startedAt) {
        await finishRunSummary(state.startedAt, nowIso());
      }
      const next = await resetRunState();
      await pushLog("Run stopped", "warn");
      sendResponse({ ok: true, state: next });
      return;
    }

    if (message.type === "CP_LOG") {
      await pushLog(message.message || "log", message.level || "info", message.meta);
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "CP_CLEAR_LOGS") {
      const rawState = await getState();
      const next = await setState({
        ...rawState,
        logs: [],
        applied: 0,
        skipped: 0,
        failed: 0,
        lastError: null
      });
      sendResponse({ ok: true, state: next });
      return;
    }

    if (message.type === "CP_PROGRESS") {
      const rawState = await getState();
      const runStore = await getRunSummariesState();
      const currentRunSummary = getCurrentRunSummary(runStore, rawState);
      const state = withDurableRunCounts(rawState, currentRunSummary);
      const incomingApplied = Math.max(0, Number(message.applied ?? state.applied ?? 0));
      const appliedDelta = Math.max(0, incomingApplied - Number(state.applied || 0));

      if (appliedDelta > 0) {
        const dailyCap = await getDailyCapState();
        const remaining = Math.max(0, dailyCap.cap - dailyCap.used);
        let spendable = portalSpendable();
        if (remaining <= 0 && spendable <= 0) {
          await refreshPortalQuota();
          spendable = portalSpendable();
        }
        if (remaining <= 0 && spendable <= 0) {
          const blocked = await setState({
            ...rawState,
            applied: state.applied,
            skipped: state.skipped,
            failed: state.failed,
            running: false,
            paused: true,
            lastError: "Daily application cap reached (3/day)",
          });
          sendResponse({
            ok: false,
            error: "Daily application cap reached (3/day).",
            errorCode: "DAILY_CAP_REACHED",
            state: blocked,
            dailyCap: {
              cap: dailyCap.cap,
              used: dailyCap.used,
              remaining: 0,
              resetAt: dailyCap.resetAt,
            },
          });
          return;
        }
        await setDailyCapUsed(dailyCap.used + Math.min(appliedDelta, remaining));
      }

      const next = await persistProgress(message.applied, message.skipped, message.failed);
      const dailyCap = await getDailyCapState();
      let spendable = portalSpendable();
      if (dailyCap.used >= dailyCap.cap && next.running && spendable <= 0) {
        await refreshPortalQuota();
        spendable = portalSpendable();
      }
      if (dailyCap.used >= dailyCap.cap && next.running && spendable <= 0) {
          const blocked = await setState({
          ...next,
          running: false,
          paused: true,
          lastError: "Daily application cap reached (3/day)",
        });
        sendResponse({
          ok: false,
          error: "Daily application cap reached (3/day).",
          errorCode: "DAILY_CAP_REACHED",
          state: blocked,
          dailyCap: {
            cap: dailyCap.cap,
            used: dailyCap.used,
            remaining: 0,
            resetAt: dailyCap.resetAt,
          },
        });
        return;
      }
      sendResponse({
        ok: true,
        state: next,
        dailyCap: {
          cap: dailyCap.cap,
          used: dailyCap.used,
          remaining: Math.max(0, dailyCap.cap - dailyCap.used),
          resetAt: dailyCap.resetAt,
        },
      });
      return;
    }

    if (message.type === "CP_RECORD_OUTCOME") {
      const outcomeType = String(message.outcomeType || "SKIPPED").toUpperCase();
      // The Naukri (src/naukri) and Indeed (src/indeed) modules send their own provider; the rest is LinkedIn.
      const data = {
        ...(message.data && typeof message.data === "object" ? message.data : {}),
        provider: ["naukri", "indeed", "upwork"].includes(message.data?.provider) ? message.data.provider : EXTENSION_PROVIDER,
      };
      const state = await getState();
      const runStore = await getRunSummariesState();
      const runId =
        String(state.startedAt || "").trim() ||
        String(runStore.currentRunId || "").trim() ||
        nowIso();
      if (runId) {
        await activateRunSummary(runId, runId);
      }
      const entry = await appendRunHistory(outcomeType, data, { runId });
      await upsertRunSummary(runId, (existing) => {
        const counts = normalizeRunCounts(existing.counts);
        if (outcomeType === "APPLIED") counts.applied += 1;
        else if (outcomeType === "FAILED") counts.failed += 1;
        else if (outcomeType === "EXTERNAL") counts.external += 1;
        else counts.skipped += 1;
        if (outcomeType === "APPLIED" && String(data.reasonCode || "").toUpperCase() === "SUBMITTED") {
          counts.submitted += 1;
        }
        return {
          ...existing,
          runId,
          startedAt: String(existing.startedAt || runId || "").trim() || runId,
          lastUpdatedAt: nowIso(),
          counts,
          lastOutcome: buildRunOutcomeSnapshot(entry),
        };
      });

      // Always enqueue outcome for portal import so Hires deduction stays in sync even if the dashboard isn't open.
      try {
        await enqueuePortalImport({
          ts: String(entry?.ts || nowIso()),
          outcomeType,
          data,
          entryId: String(entry?.entryId || buildPortalImportEntryId({ ts: entry?.ts || nowIso(), outcomeType, data })),
        });
      } catch {
        // ignore enqueue failures
      }

      // Optimistic portal quota updates so the panel shows live Hires usage even if dashboard isn't refreshed yet.
      try {
        const q = portalQuotaCache?.data;
        const reasonCode = String(data?.reasonCode || "").toUpperCase();
        // Paid unlimited plans (portalSpendable() treats them as unlimited even without the `unlimited` flag) are
        // never estimated down: rebuilding spendable from hireBalance + freeRemaining turned them into "out of Hires".
        if (outcomeType === "APPLIED" && reasonCode === "SUBMITTED" && q && typeof q === "object" && portalSpendable() < 1000000 && q.teamCovered) {
          // Agency team plan: the team pays up to its daily limit, so only that allowance goes down.
          q.spendable = Math.max(0, Number(q.spendable ?? 0) - 1);
          q._extEstimatedAt = nowIso();
          setPortalQuota(q);
        } else if (outcomeType === "APPLIED" && reasonCode === "SUBMITTED" && q && typeof q === "object" && portalSpendable() < 1000000) {
          const freeRemaining = Math.max(0, Number(q.freeRemaining ?? 0));
          const quotaUsed = Math.max(0, Number(q.quotaUsed ?? 0));
          const quotaTotal = Math.max(1, Number(q.quotaTotal ?? 3));
          const hireBalance = Math.max(0, Number(q.hireBalance ?? 0));
          const dailyRemaining = Math.max(0, Number(q.dailyRemaining ?? 0));

          if (freeRemaining > 0) {
            q.freeRemaining = freeRemaining - 1;
            q.quotaUsed = Math.min(quotaTotal, quotaUsed + 1);
            // dailyRemaining tracks the free daily allowance only.
            q.dailyRemaining = Math.max(0, dailyRemaining - 1);
          } else if (hireBalance > 0) {
            q.hireBalance = hireBalance - 1;
          }
          q.spendable = Math.max(0, Number(q.hireBalance ?? 0) + Number(q.freeRemaining ?? 0));
          q._extEstimatedAt = nowIso();
          setPortalQuota(q);
        }
      } catch {
        // ignore optimistic quota update failures
      }

      sendResponse({ ok: true, entry });
      return;
    }

    if (message.type === "CP_GET_RUN_HISTORY") {
      sendResponse({ ok: true, history: await getRunHistory() });
      return;
    }

    if (message.type === "CP_GET_APPLIED_JOB_IDS") {
      const limit = Math.max(1, Math.min(10000, Number(message.limit || 5000)));
      sendResponse({ ok: true, jobIds: await getKnownAppliedJobIds(limit) });
      return;
    }

    if (message.type === "CP_CLEAR_RUN_HISTORY") {
      await chrome.storage.local.set({
        cpAppliedHistory: [],
        cpFailedHistory: [],
        cpExternalHistory: [],
        cpSkippedHistory: [],
        [RUN_SUMMARY_STORAGE_KEY]: { currentRunId: null, runs: [], updatedAt: nowIso() },
      });
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "CP_SET_ERROR") {
      const state = await getState();
      const next = await setState({
        ...state,
        lastError: message.error || "Unknown error",
        running: false
      });
      await pushLog(`Error: ${next.lastError}`, "error");
      await appendRunHistory("FAILED", {
        reasonCode: "ENGINE_ERROR",
        reason: next.lastError
      });
      sendResponse({ ok: true, state: next });
      return;
    }

    if (message.type === "CP_SAVE_SETTINGS") {
      const next = await saveSettings(message.settings || {});
      sendResponse({ ok: true, settings: next });
      return;
    }

    if (message.type === "CP_GET_OUTREACH_SETTINGS") {
      sendResponse({ ok: true, settings: await loadOutreachSettings() });
      return;
    }

    if (message.type === "CP_SAVE_OUTREACH_SETTINGS") {
      await chrome.storage.local.remove(OUTREACH_DETAILS_KEY); // new messages: read the details again
      sendResponse({ ok: true, settings: await saveOutreachSettings(message.settings || {}) });
      return;
    }

    if (message.type === "CP_LOAD_SETTINGS") {
      sendResponse({ ok: true, settings: await getSettings() });
      return;
    }

    if (message.type === "CP_CLEAR_LOGS") {
      const state = await getState();
      await setState({ ...state, logs: [], lastError: null });
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "CP_GET_LOG_EXPORT") {
      const logsJson = await exportLogs();
      sendResponse({ ok: true, logsJson });
      return;
    }

    if (message.type === "CP_GET_PENDING_QUESTIONS") {
      const { cpPendingQuestions } = await chrome.storage.local.get("cpPendingQuestions");
      sendResponse({ ok: true, questions: Array.isArray(cpPendingQuestions) ? cpPendingQuestions : [] });
      return;
    }

    if (message.type === "CP_REGISTER_PENDING_QUESTIONS") {
      const incoming = Array.isArray(message.questions) ? message.questions : [];
      const { cpPendingQuestions } = await chrome.storage.local.get("cpPendingQuestions");
      const merged = Array.isArray(cpPendingQuestions) ? [...cpPendingQuestions] : [];
      for (const q of incoming) {
        const key = String(q.questionKey || "").trim();
        const label = String(q.questionLabel || "").trim();
        if (!key || !label) continue;
        const details = {
          validationMessage: String(q.validationMessage || "").trim(),
          fieldType: String(q.fieldType || "").trim().slice(0, 30),
          options: Array.isArray(q.options) ? q.options.map((o) => String(o || "").trim().slice(0, 120)).filter(Boolean).slice(0, 40) : [],
          hint: String(q.hint || "").trim().slice(0, 160),
          rejectedAnswer: String(q.rejectedAnswer || "").trim().slice(0, 300)
        };
        const existing = merged.find((m) => String(m.questionKey) === key);
        if (!existing) {
          merged.push({ questionKey: key, questionLabel: label, ...details, createdAt: nowIso() });
        } else {
          // Asked again (for example LinkedIn rejected the answer): keep the newest message and field details.
          existing.validationMessage = details.validationMessage || existing.validationMessage || "";
          existing.rejectedAnswer = details.rejectedAnswer;
          if (details.fieldType) existing.fieldType = details.fieldType;
          if (details.options.length) existing.options = details.options;
          if (details.hint) existing.hint = details.hint;
        }
      }
      await chrome.storage.local.set({ cpPendingQuestions: merged });

      // Best effort: notify portal/admin about new unknown questions, and pull latest saved answers so the run can continue.
      void reportPendingQuestionsToPortal(merged);
      void refreshPortalScreeningAnswersIntoSettings();
      ensurePortalAnswerPoller();

      sendResponse({ ok: true, questions: merged });
      return;
    }

    if (message.type === "CP_SAVE_QUESTION_ANSWER") {
      const questionKey = String(message.questionKey || "").trim();
      const questionLabel = String(message.questionLabel || "").trim();
      const answer = String(message.answer || "").trim();
      if (!questionKey || !answer) {
        sendResponse({ ok: false, error: "questionKey and answer are required" });
        return;
      }
      // The field label read as the answer (or "Skip"): saving it made every later form copy the question.
      if (cpIsBadAnswer(questionLabel || questionKey.replace(/_/g, " "), answer)) {
        sendResponse({ ok: false, error: "Not a real answer (repeats the question)" });
        return;
      }

      const settings = await getSettings();
      const nextSettings = {
        ...settings,
        screeningAnswers: {
          ...(settings.screeningAnswers || {}),
          [questionKey]: answer,
          ...(questionLabel ? {
            [questionLabel.toLowerCase()]: answer,
            [normalizeLabel(questionLabel)]: answer,
            // Not for Naukri's own-words questions: "Do you have 7+ years of X?" maps to years_of_experience,
            // and a Yes / No answer must not overwrite the user's real years of experience.
            ...(message.source !== "naukri" && questionKeyFromLabel(questionLabel) ? { [questionKeyFromLabel(questionLabel)]: answer } : {}),
          } : {})
        }
      };
      await chrome.storage.local.set({ cpSettings: nextSettings });
      if (message.fromPanel) {
        // Saved on the account too (so the dashboard shows it and it is used for future jobs); retried until it lands.
        await queueAnswerUpload({ questionKey, questionLabel, answer, answerType: String(message.answerType || "") });
        void flushAnswerUploads();
      }

      const { cpPendingQuestions } = await chrome.storage.local.get("cpPendingQuestions");
      const nextQuestions = (Array.isArray(cpPendingQuestions) ? cpPendingQuestions : []).filter(
        (q) => String(q.questionKey || "") !== questionKey
      );
      await chrome.storage.local.set({ cpPendingQuestions: nextQuestions });

      const state = await getState();
      let nextState = state;
      // Naukri answers (src/naukri) must not resume a paused LinkedIn run.
      if (message.source !== "naukri" && nextSettings.autoResumeOnAnswer && nextQuestions.length === 0 && state.paused) {
        nextState = await setState({
          ...state,
          paused: false,
          running: true,
          startedAt: state.startedAt || nowIso(),
          lastError: null
        });
        await pushLog("Run auto-resumed after required answer saved", "info");
      }

      sendResponse({ ok: true, settings: nextSettings, questions: nextQuestions, state: nextState });
      return;
    }

    if (message.type === "CP_AI_ANSWER") {
      const settings = await getSettings();
      // Answers LinkedIn already rejected for this field (retry): never return one of them again.
      const avoid = Array.isArray(message.avoid) ? message.avoid.map((a) => String(a || "").trim().toLowerCase()).filter(Boolean) : [];
      // Salary amounts: the website answers them from your one Current CTC / Expected CTC answer, in the unit asked.
      // Old per-question copies saved here ("current CTC in Lacs": 4.5) are not used.
      const salaryAmount =
        /\b(ctc|cctc|ectc|salary|compensation|lpa|lakhs?|lacs?|package|take[\s-]?home|in[\s-]?hand)\b/i.test(String(message.question || "")) &&
        !/\b(comfortable|okay|ok with|agree|accept|align|fine with|willing|negotiable\?)\b/i.test(String(message.question || ""));
      const screeningAnswer = message.skipSaved || salaryAmount ? "" : resolveScreeningAnswer(settings.screeningAnswers || {}, message.question);
      if (screeningAnswer && !avoid.includes(String(screeningAnswer).trim().toLowerCase())) {
        sendResponse({ ok: true, answer: screeningAnswer, source: "screening_answers" });
        return;
      }

      // The site that answered last first, then every known one.
      const targetOrigins = [...new Set([getPortalOrigin(), ...(await portalTargetOrigins(settings))].filter(Boolean))];
      let reached = 0;
      let signedOut = 0;

      for (const origin of targetOrigins) {
        try {
          const res = await fetch(`${origin}/api/ai/answer`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(settings.authToken ? { Authorization: settings.authToken.startsWith("Bearer ") ? settings.authToken : `Bearer ${settings.authToken}` } : {})
            },
            credentials: "include",
            body: JSON.stringify({
              question: String(message.question || "").trim(),
              questionType: String(message.questionType || "text").trim(),
              options: Array.isArray(message.options) ? message.options : [],
              validationMessage: String(message.validationMessage || "").trim(),
              avoid: avoid.slice(0, 10),
              wantAlternatives: Boolean(message.wantAlternatives),
              skipSaved: Boolean(message.skipSaved),
              jobContext: message.jobContext && typeof message.jobContext === "object" ? message.jobContext : {}
            })
          });
          reached += 1;
          if (res.status === 401) signedOut += 1;
          const body = await res.json().catch(() => null);
          if (res.ok && body?.success && body?.data?.answer) {
            sendResponse({
              ok: true,
              answer: body.data.answer,
              alternatives: Array.isArray(body.data.alternatives) ? body.data.alternatives : [],
              source: body.data.source || "ai_resume"
            });
            return;
          }
          // Signed in there, but it has no answer: another site would say the same.
          if (res.status !== 401 && res.status !== 404 && !(res.status >= 500 && /localhost|127\.0\.0\.1/.test(origin))) break;
        } catch {
          // try next origin
        }
      }

      // Signed out everywhere: the run pauses instead of failing every question (3 minutes each).
      if (reached > 0 && signedOut === reached) {
        sendResponse({ ok: false, reason: "NOT_SIGNED_IN", error: "You are signed out of AutoApply CV. Sign in at autoapplycv.in, then press Resume." });
        return;
      }
      sendResponse({ ok: false, error: "AI answer request failed" });
      return;
    }

    // Auto login: the signed-in account's saved Naukri / LinkedIn / Indeed login (team dashboard).
    if (message.type === "CP_JOB_LOGIN_GET") {
      const site = String(message.site || "").toLowerCase();
      if (!["naukri", "linkedin", "indeed"].includes(site)) {
        sendResponse({ ok: false, error: "Unknown site" });
        return;
      }
      sendResponse(await getFromPortal(`/api/extension/job-login?site=${site}`));
      return;
    }

    // Naukri profile optimizer (src/naukri/content_naukri_profile.js): the signed-in account's optimized profile draft,
    // and "filled and saved" back to the dashboard (Team > Candidates "Naukri" check).
    if (message.type === "CP_NAUKRI_PROFILE_GET") {
      sendResponse(await getFromPortal("/api/extension/naukri-profile"));
      return;
    }
    // The candidate's CV file from its signed link (/api/cv/..., our own site only), for "Update resume" on Naukri.
    if (message.type === "CP_FETCH_CV") {
      const url = String(message.url || "");
      if (!/^https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|([a-z0-9-]+\.)*autoapplycv\.in|autoapplycv\.vercel\.app)\/api\/cv\/[\w.-]+$/i.test(url)) {
        sendResponse({ ok: false, error: "Not a CV link" });
        return;
      }
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) {
          sendResponse({ ok: false, error: `CV link answered ${res.status}` });
          return;
        }
        const bytes = new Uint8Array(await res.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        const disposition = res.headers.get("content-disposition") || "";
        const name = decodeURIComponent((disposition.match(/filename\*=UTF-8''([^;]+)/i) || [])[1] || "CV.pdf");
        sendResponse({ ok: true, name, mime: res.headers.get("content-type") || "application/pdf", base64: btoa(binary) });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
      return;
    }
    if (message.type === "CP_NAUKRI_PROFILE_DONE") {
      const fields = Array.isArray(message.fields) ? message.fields.map(String).slice(0, 10) : [];
      const failed = message.failed ? String(message.failed).slice(0, 380) : undefined;
      sendResponse(await postToPortal("/api/extension/naukri-profile", { fields, ...(failed ? { failed } : {}) }));
      return;
    }

    // Team dashboard: is the extension here, which version, may it open private windows.
    if (message.type === "CP_EXT_STATUS") {
      let incognitoAllowed = false;
      try {
        incognitoAllowed = await chrome.extension.isAllowedIncognitoAccess();
      } catch {
        // older Chrome: treat as not allowed
      }
      sendResponse({ ok: true, version: chrome.runtime.getManifest().version, incognitoAllowed });
      return;
    }

    // Team dashboard: Chrome has no prompt for "Allow in Incognito", so open this extension's own settings page
    // (chrome://extensions/?id=...) where the person flips the switch.
    if (message.type === "CP_OPEN_EXTENSION_SETTINGS") {
      try {
        await chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}`, active: true });
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
      return;
    }

    // Team dashboard > Login: open a candidate's one-time login link in a private window, so the agency's own
    // session stays in the normal window. Only the portal's /api/team/login-link links are opened.
    if (message.type === "CP_OPEN_PRIVATE_WINDOW") {
      let target;
      try {
        target = new URL(String(message.url || ""));
      } catch {
        sendResponse({ ok: false, reason: "BAD_URL", error: "Not a login link" });
        return;
      }
      const host = target.hostname.toLowerCase();
      const portalHost =
        host === "autoapplycv.in" || host.endsWith(".autoapplycv.in") || host === "autoapplycv.vercel.app" || host === "localhost" || host === "127.0.0.1";
      if (!portalHost || target.pathname !== "/api/team/login-link") {
        sendResponse({ ok: false, reason: "BAD_URL", error: "Not a login link" });
        return;
      }
      let allowed = false;
      try {
        allowed = await chrome.extension.isAllowedIncognitoAccess();
      } catch {
        allowed = false;
      }
      if (!allowed) {
        sendResponse({ ok: false, reason: "NOT_ALLOWED", error: "Turn on 'Allow in Incognito' for AutoApply CV" });
        return;
      }
      // Optional job site to open after the login (Naukri / LinkedIn / Indeed only).
      let siteUrl = "";
      try {
        const site = message.siteUrl ? new URL(String(message.siteUrl)) : null;
        const h = site ? site.hostname.toLowerCase() : "";
        if (site && site.protocol === "https:" && (/(^|\.)naukri\.com$/.test(h) || /(^|\.)linkedin\.com$/.test(h) || /(^|\.)indeed\.com$/.test(h))) siteUrl = site.href;
      } catch {
        siteUrl = "";
      }
      // With a job site to open, the link shows a tiny "Signed in" page (not the whole dashboard) and this same tab
      // then goes to the site: one light tab instead of the dashboard plus a second tab.
      if (siteUrl) target.searchParams.set("to", "site");
      try {
        const win = await chrome.windows.create({ url: target.href, incognito: true, focused: true });
        const loginTabId = win?.tabs?.[0]?.id ?? null;
        // All private windows share one login, so this candidate is now "the one in the private window".
        await setPrivateCandidate({
          candidateId: String(message.candidateId || ""),
          name: String(message.name || ""),
          windowId: win?.id ?? null,
          tabId: loginTabId,
          at: Date.now(),
        });
        sendResponse({ ok: true, windowId: win?.id });
        if (siteUrl && win?.id && loginTabId) void openSiteAfterLogin(win.id, loginTabId, siteUrl, message);
      } catch (error) {
        sendResponse({ ok: false, reason: "OPEN_FAILED", error: String(error?.message || error) });
      }
      return;
    }

    // Team dashboard: which candidate is open in the private window right now (if that window still exists).
    if (message.type === "CP_PRIVATE_WINDOW_STATUS") {
      sendResponse({ ok: true, ...(await getPrivateCandidate()) });
      return;
    }

    // Team dashboard > Go to tab: bring the candidate's private window (and its tab) to the front.
    if (message.type === "CP_FOCUS_PRIVATE_WINDOW") {
      const current = await getPrivateCandidate();
      if (!current.open || (message.candidateId && current.candidateId !== String(message.candidateId))) {
        sendResponse({ ok: false, reason: "NOT_OPEN" });
        return;
      }
      try {
        if (current.tabId) await chrome.tabs.update(current.tabId, { active: true }).catch(() => null);
        await chrome.windows.update(current.windowId, { focused: true, state: "normal" }).catch(() => chrome.windows.update(current.windowId, { focused: true }));
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, reason: "FOCUS_FAILED", error: String(error?.message || error) });
      }
      return;
    }

    // Auto login: the site asked for an OTP; tell the person with a Chrome notification.
    if (message.type === "CP_LOGIN_OTP_NOTIFY") {
      sendResponse(await showLoginOtpNotification(message, sender));
      return;
    }

    // Upwork: cover letter + fit from the dashboard (app/api/ai/upwork-proposal).
    if (message.type === "CP_UPWORK_PROPOSAL") {
      sendResponse(await postToPortal("/api/ai/upwork-proposal", message.payload || {}));
      return;
    }

    // Upwork watcher on / off: the watchdog alarm runs only while watching.
    if (message.type === "CP_UPWORK_WATCHER") {
      try {
        if (message.enabled) chrome.alarms.create(UPWORK_WATCHDOG_ALARM, { periodInMinutes: 5 });
        else chrome.alarms.clear(UPWORK_WATCHDOG_ALARM);
      } catch {
        // alarms unavailable
      }
      sendResponse({ ok: true });
      return;
    }

    // Upwork alert to the user's OWN WhatsApp (number saved in the Upwork panel), sent from WhatsApp Web
    // on this PC. Not outreach: no Hire, no "already contacted" check (src/whatsapp cp_self_alert).
    if (message.type === "CP_UPWORK_WHATSAPP_ALERT") {
      const { [UPWORK_PREFS_KEY]: prefs } = await chrome.storage.local.get(UPWORK_PREFS_KEY);
      const phone = cleanPhoneNumber(prefs?.alertPhone || "");
      const text = String(message.text || "").slice(0, 1800);
      if (!prefs?.whatsappAlerts || !phone || !text) {
        sendResponse({ ok: false, error: "WhatsApp alerts are off or no number is saved." });
        return;
      }
      const url = `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}&app_absent=0&cp_auto_send=1&cp_auto_close=1&cp_self_alert=1`;
      // Active like the outreach tab: WhatsApp Web only takes typed text in the focused tab. It closes itself after sending.
      const tab = await chrome.tabs.create({ url, active: true }).catch(() => null);
      sendResponse({ ok: Boolean(tab?.id) });
      return;
    }

    // Outreach billing: 1 Hire per WhatsApp message / email / LinkedIn comment, charged BEFORE the
    // content script sends. Fails closed: nothing is sent unless the portal confirmed the charge.
    // The portal charges each recipient once, so retries for the same target are free.
    if (message.type === "CP_OUTREACH_CHARGE") {
      if (await hrqOwnsTab(sender?.tab?.id)) {
        sendResponse(await hrqCharge(sender.tab.id, message.channel, message.targetId));
        return;
      }
      const target = String(message.targetId || "").trim().toLowerCase();
      let task = null;
      if (message.channel === "whatsapp" && activeOutreachTask && digitsOf(activeOutreachTask.phone) === digitsOf(target)) task = activeOutreachTask;
      if (message.channel === "email" && activeEmailOutreachTask && String(activeEmailOutreachTask.email || "").toLowerCase() === target) task = activeEmailOutreachTask;
      sendResponse(await chargeOutreachViaPortal(message.channel, message.targetId, outreachContactFrom(task)));
      return;
    }

    // Dashboard numbers for the outreach panels: can another message be sent right now?
    if (message.type === "CP_OUTREACH_STATUS") {
      sendResponse(await outreachStatusShared());
      return;
    }

    if (message.type === "CP_LINKEDIN_STATUS") {
      const tabs = await chrome.tabs.query({ url: "https://www.linkedin.com/*" });
      const hasLinkedInTab = tabs.length > 0;
      const hasJobsTab = tabs.some((t) => String(t.url || "").includes("/jobs"));
      sendResponse({
        ok: true,
        provider: EXTENSION_PROVIDER,
        data: {
          hasLinkedInTab,
          hasJobsTab
        }
      });
      return;
    }

    // A job-site link was clicked on the dashboard: the tab it opens (new, or this one) gets the bubble.
    if (message.type === "CP_SIDEBAR_ATTENTION_REQUEST") {
      if (Date.now() - lastCreatedTab.at < 3000) {
        await markAttentionTab(lastCreatedTab.id); // the new tab opened before this message arrived
      } else {
        attentionRequestedAt = Date.now(); // onCreated marks the next new tab
      }
      await markAttentionTab(sender.tab?.id); // in case the link opens in this same tab
      sendResponse({ ok: true });
      return;
    }

    // The popup's "Open LinkedIn / Naukri / Indeed / Upwork jobs": open the tab here and mark it.
    if (message.type === "CP_OPEN_WITH_ATTENTION") {
      const url = String(message.url || "");
      if (!/^https:\/\/([a-z0-9-]+\.)*(linkedin\.com|naukri\.com|indeed\.com|upwork\.com)\//i.test(url)) {
        sendResponse({ ok: false, error: "Not a job site" });
        return;
      }
      const tab = await chrome.tabs.create({ url, active: true }).catch(() => null);
      if (tab?.id != null) await markAttentionTab(tab.id);
      sendResponse({ ok: Boolean(tab?.id) });
      return;
    }

    // The job-site page asks on load: was this tab opened from AutoApply CV?
    if (message.type === "CP_SIDEBAR_ATTENTION_CHECK") {
      const tabs = await readAttentionTabs();
      const until = Number(tabs[sender.tab?.id] || 0);
      sendResponse({ attention: until > Date.now() });
      return;
    }

    // The user clicked the bubble / opened the side panel: stop showing it in this tab.
    if (message.type === "CP_SIDEBAR_ATTENTION_DONE") {
      await clearAttentionTab(sender.tab?.id);
      sendResponse({ ok: true });
      return;
    }

    // LinkedIn location ID (geoId) for a place name; used by the LinkedIn run (15-search-url.js) and the
    // Options page. LinkedIn's new job search only takes the location as ?geoId=.
    if (message.type === "CP_LOOKUP_GEO") {
      try {
        sendResponse({ ok: true, geo: await lookupLinkedInGeo(message.name) });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
      return;
    }

    if (message.type === "CP_INDEED_STATUS") {
      const tabs = await chrome.tabs.query({ url: "*://*.indeed.com/*" });
      const hasIndeedTab = tabs.length > 0;
      const hasJobsTab = tabs.some((t) => String(t.url || "").includes("/jobs") || String(t.url || "").includes("/viewjob"));
      sendResponse({
        ok: true,
        provider: "indeed",
        data: {
          hasIndeedTab,
          hasJobsTab
        }
      });
      return;
    }

    if (message.type === "CP_CLOUDFLARE_CHALLENGE_DETECTED") {
      await pushLog(`Cloudflare challenge detected on Indeed (Ray ID: ${message.payload?.cfRayId || 'unknown'})`, 'warn');
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "CP_SAFE_REDIRECT_SMARTAPPLY") {
      const targetUrl = String(message.url || "").trim();
      if (targetUrl && (targetUrl.includes("smartapply.indeed.com") || targetUrl.includes("indeed.com"))) {
        const tab = await chrome.tabs.create({ url: targetUrl, active: true });
        sendResponse({ ok: true, tabId: tab.id });
      } else {
        sendResponse({ ok: false, error: "Invalid redirect URL" });
      }
      return;
    }

    // ── WhatsApp Outreach Message Handlers ──
    if (message.type === "DISPATCH_WHATSAPP_MESSAGE") {
      if (await outreachTextMissing("wa", message.payload)) {
        sendResponse({ success: false, reason: "NO_TEMPLATE", error: NO_WA_TEXT_ERROR });
        return;
      }
      const allowance = await outreachAllowanceForSend();
      if (!allowance.allowed) {
        sendResponse({ success: false, reason: allowance.reason, error: allowance.error, topUpUrl: allowance.topUpUrl });
        return;
      }
      let result;
      try {
        result = await handleDispatchWhatsApp(message.payload, sender);
      } catch (error) {
        // No message saved: every lead would be refused the same way, so the batch stops (OUTREACH_STOP_REASONS).
        if (/write your whatsapp message/i.test(String(error?.message || ""))) {
          sendResponse({ success: false, reason: "NO_TEMPLATE", error: error.message });
          return;
        }
        throw error;
      }
      sendResponse(result);
      return;
    }

    if (message.type === "WHATSAPP_MESSAGE_SENT") {
      if (await hrqOwnsTab(sender?.tab?.id)) {
        const confirmed = message.payload?.confirmed !== false;
        if (confirmed) reportWhatsAppStatus(message.payload?.phone, "valid").catch(() => {});
        await hrqResult(sender.tab.id, confirmed ? "sent" : "unsure");
        sendResponse({ success: true });
        return;
      }
      reportWhatsAppStatus(message.payload?.phone || activeOutreachTask?.phone, "valid").catch(() => {});
      const result = await handleMessageSent(message.payload, sender);
      sendResponse(result);
      return;
    }

    if (message.type === "WA_NUMBER_INVALID") {
      const phone = message.payload?.phone || '';
      reportWhatsAppStatus(phone, "invalid").catch(() => {});
      const data = await chrome.storage.local.get(['invalidPhones']);
      const invalidPhones = data.invalidPhones || [];
      if (phone && !invalidPhones.includes(phone)) {
        invalidPhones.push(phone);
        await chrome.storage.local.set({ invalidPhones });
      }
      if (sender?.tab?.id) await hrqResult(sender.tab.id, "invalid");
      sendResponse({ success: true });
      return;
    }

    if (message.type === "DUPLICATE_WA_DETECTED") {
      const phone = message.payload?.phone || '';
      const data = await chrome.storage.local.get(['duplicateStats', 'contactedPhones']);
      const duplicateStats = data.duplicateStats || { skippedCount: 0 };
      duplicateStats.skippedCount = (duplicateStats.skippedCount || 0) + 1;
      await chrome.storage.local.set({ duplicateStats });
      if (sender?.tab?.id) await hrqResult(sender.tab.id, "already");
      sendResponse({ success: true, skippedCount: duplicateStats.skippedCount });
      return;
    }

    if (message.type === "WA_CHECK_TAB_STATUS") {
      const tabId = message.payload?.tabId;
      if (!tabId) {
        sendResponse({ open: false });
        return;
      }
      try {
        const tab = await chrome.tabs.get(tabId);
        sendResponse({ open: Boolean(tab && tab.id) });
      } catch {
        sendResponse({ open: false });
      }
      return;
    }

    if (message.type === "WA_CLOSE_TAB") {
      if (sender && sender.tab && sender.tab.id) {
        chrome.tabs.remove(sender.tab.id).catch(() => {});
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "WA_CLOSE_TAB_ID") {
      const tabId = message.payload?.tabId;
      if (tabId) {
        chrome.tabs.remove(tabId).catch(() => {});
      }
      sendResponse({ ok: true });
      return;
    }

    // A contact found in a post the user's filters skipped: not a lead to send, still a contact for the pool.
    if (message.type === "CP_POOL_LEAD") {
      const p = message.payload || {};
      await queueForPool(p.kind === "email" ? "email" : "phone", p.value, p.lead);
      sendResponse({ success: true });
      return;
    }

    if (message.type === "SAVE_LEAD") {
      void queueForPool("phone", message.payload?.cleanPhone || message.payload?.phone, message.payload);
      const result = await saveLeadToStorage(message.payload);
      sendResponse(result);
      return;
    }

    if (message.type === "WA_GET_STATUS" || (message.type === "GET_STATUS" && message.module === "wa")) {
      const data = await chrome.storage.local.get(['waSettings', 'waLeads', 'contactedPhones', 'contactedLog', 'duplicateStats']);
      sendResponse({
        settings: stripBuiltInOutreachText("wa", { ...DEFAULT_WA_SETTINGS, ...(data.waSettings || {}) }),
        totalLeads: (data.waLeads || []).length,
        contactedCount: (data.contactedPhones || []).length,
        contactedLog: data.contactedLog || [],
        duplicateStats: data.duplicateStats || { skippedCount: 0 },
        activeTask: activeOutreachTask
      });
      return;
    }

    if (message.type === "WA_SAVE_SETTINGS") {
      const current = (await chrome.storage.local.get('waSettings')).waSettings || DEFAULT_WA_SETTINGS;
      const merged = { ...current, ...(message.payload?.settings || {}) };
      await chrome.storage.local.set({ waSettings: merged });
      sendResponse({ success: true, settings: merged });
      return;
    }

    // ── Email Outreach Pro Message Handlers ──
    if (message.type === "DISPATCH_EMAIL_MESSAGE") {
      if (await outreachTextMissing("email", message.payload)) {
        sendResponse({ success: false, reason: "NO_TEMPLATE", error: NO_EMAIL_TEXT_ERROR });
        return;
      }
      if (message.payload?.client === "mailto") {
        const charge = await chargeOutreachViaPortal("email", message.payload?.lead?.email, outreachContactFrom(message.payload?.lead));
        if (!charge.ok) {
          sendResponse({ success: false, reason: charge.reason, error: charge.error, topUpUrl: charge.topUpUrl });
          return;
        }
      } else {
        const allowance = await outreachAllowanceForSend();
        if (!allowance.allowed) {
          sendResponse({ success: false, reason: allowance.reason, error: allowance.error, topUpUrl: allowance.topUpUrl });
          return;
        }
      }
      let result;
      try {
        result = await handleDispatchEmail(message.payload, sender);
      } catch (error) {
        if (/write your email subject and message/i.test(String(error?.message || ""))) {
          sendResponse({ success: false, reason: "NO_TEMPLATE", error: error.message });
          return;
        }
        throw error;
      }
      sendResponse(result);
      return;
    }

    if (message.type === "EMAIL_SEND_CLICKED") {
      if (activeEmailOutreachTask && sender?.tab?.id && activeEmailOutreachTask.tabId === sender.tab.id) {
        activeEmailOutreachTask.clicked = true; // see the onRemoved listener below
      }
      await hrqRun(async () => {
        const q = await hrqGet();
        if (!sender?.tab?.id || q?.current?.tabId !== sender.tab.id) return;
        q.current.clicked = true;
        await hrqSave(q);
      });
      sendResponse({ success: true });
      return;
    }

    if (message.type === "EMAIL_MESSAGE_SENT") {
      if (await hrqOwnsTab(sender?.tab?.id)) {
        await hrqResult(sender.tab.id, message.payload?.confirmed === false ? "unsure" : "sent");
        sendResponse({ success: true });
        return;
      }
      const result = await handleEmailMessageSent(message.payload, sender);
      sendResponse(result);
      return;
    }

    if (message.type === "DUPLICATE_EMAIL_DETECTED") {
      const data = await chrome.storage.local.get(['duplicateEmailStats']);
      const duplicateStats = data.duplicateEmailStats || { skippedCount: 0 };
      duplicateStats.skippedCount = (duplicateStats.skippedCount || 0) + 1;
      await chrome.storage.local.set({ duplicateEmailStats: duplicateStats });
      sendResponse({ success: true, skippedCount: duplicateStats.skippedCount });
      return;
    }

    if (message.type === "EMAIL_CHECK_TAB_STATUS") {
      const tabId = message.payload?.tabId;
      if (!tabId) {
        sendResponse({ open: false });
        return;
      }
      try {
        const tab = await chrome.tabs.get(tabId);
        sendResponse({ open: Boolean(tab && tab.id) });
      } catch {
        sendResponse({ open: false });
      }
      return;
    }

    if (message.type === "SAVE_EMAIL_LEAD") {
      void queueForPool("email", message.payload?.email, message.payload);
      const result = await saveEmailLeadToStorage(message.payload);
      sendResponse(result);
      return;
    }

    if (message.type === "EMAIL_GET_STATUS" || (message.type === "GET_STATUS" && message.module === "email")) {
      const data = await chrome.storage.local.get(['emailSettings', 'emailLeads', 'contactedEmails', 'contactedEmailLog', 'duplicateEmailStats']);
      sendResponse({
        settings: stripBuiltInOutreachText("email", { ...DEFAULT_EMAIL_SETTINGS, ...(data.emailSettings || {}) }),
        totalLeads: (data.emailLeads || []).length,
        contactedCount: (data.contactedEmails || []).length,
        contactedLog: data.contactedEmailLog || [],
        duplicateStats: data.duplicateEmailStats || { skippedCount: 0 },
        activeTask: activeEmailOutreachTask
      });
      return;
    }

    if (message.type === "EMAIL_SAVE_SETTINGS") {
      await chrome.storage.local.set({ emailSettings: message.payload?.settings || DEFAULT_EMAIL_SETTINGS });
      sendResponse({ success: true });
      return;
    }

    // ── Auto Commenter Message Handlers ──
    if (message.type === "AC_GET_STATUS" || (message.type === "GET_STATUS" && message.module === "ac")) {
      const data = await chrome.storage.local.get(['autoCommentSettings', 'totalCommentedCount', 'commentedUrns']);
      sendResponse({
        state: acAppState,
        settings: stripBuiltInOutreachText("comment", { ...DEFAULT_AC_SETTINGS, ...(data.autoCommentSettings || {}) }),
        totalCount: data.totalCommentedCount || 0,
        savedUrnsCount: (data.commentedUrns || []).length,
        debugLogs: acAppState.debugLogs
      });
      return;
    }

    if (message.type === "START_COMMENTING") {
      acAppState.isRunning = true;
      acAppState.isPaused = false;
      acAppState.sessionCount = 0;
      addAcLog('🚀 Auto commenting started', 'success');

      const tabId = sender.tab ? sender.tab.id : null;
      if (tabId) {
        acAppState.activeTabId = tabId;
        chrome.tabs.sendMessage(tabId, { type: 'CMD_START', payload: { settings: message.payload?.settings } }).catch(() => {});
      } else {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]?.id) {
            acAppState.activeTabId = tabs[0].id;
            chrome.tabs.sendMessage(tabs[0].id, { type: 'CMD_START', payload: { settings: message.payload?.settings } }).catch(() => {});
          }
        });
      }
      sendResponse({ success: true, state: acAppState });
      return;
    }

    if (message.type === "PAUSE_COMMENTING") {
      acAppState.isPaused = true;
      addAcLog('⏸️ Auto commenting paused', 'warning');
      if (acAppState.activeTabId) {
        chrome.tabs.sendMessage(acAppState.activeTabId, { type: 'CMD_PAUSE' }).catch(() => {});
      }
      sendResponse({ success: true, state: acAppState });
      return;
    }

    if (message.type === "RESUME_COMMENTING") {
      acAppState.isPaused = false;
      addAcLog('▶️ Auto commenting resumed', 'info');
      if (acAppState.activeTabId) {
        chrome.tabs.sendMessage(acAppState.activeTabId, { type: 'CMD_RESUME' }).catch(() => {});
      }
      sendResponse({ success: true, state: acAppState });
      return;
    }

    if (message.type === "STOP_COMMENTING") {
      acAppState.isRunning = false;
      acAppState.isPaused = false;
      addAcLog(`⏹️ Stopped commenting. Completed ${acAppState.sessionCount} comments.`, 'info');
      if (acAppState.activeTabId) {
        chrome.tabs.sendMessage(acAppState.activeTabId, { type: 'CMD_STOP' }).catch(() => {});
      }
      sendResponse({ success: true, state: acAppState });
      return;
    }

    if (message.type === "TEST_SINGLE_POST") {
      const tabId = sender.tab ? sender.tab.id : acAppState.activeTabId;
      if (tabId) {
        chrome.tabs.sendMessage(tabId, { type: 'CMD_TEST_SINGLE', payload: { settings: message.payload?.settings } }).catch(() => {});
      } else {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]?.id) {
            chrome.tabs.sendMessage(tabs[0].id, { type: 'CMD_TEST_SINGLE', payload: { settings: message.payload?.settings } }).catch(() => {});
          }
        });
      }
      sendResponse({ success: true });
      return;
    }

    if (message.type === "EVENT_COMMENTED") {
      acAppState.sessionCount += 1;
      const urn = message.payload?.urn;
      const author = message.payload?.author || 'Author';
      addAcLog(`💬 Commented on post by ${author}`, 'success');

      const data = await chrome.storage.local.get(['totalCommentedCount', 'commentedUrns']);
      const total = (data.totalCommentedCount || 0) + 1;
      const urns = data.commentedUrns || [];
      if (urn && !urns.includes(urn)) urns.push(urn);
      await chrome.storage.local.set({ totalCommentedCount: total, commentedUrns: urns });
      acAppState.totalCount = total;

      sendResponse({ success: true, sessionCount: acAppState.sessionCount });
      return;
    }

    if (message.type === "EVENT_LOG") {
      addAcLog(message.payload?.message, message.payload?.logType || 'info');
      sendResponse({ success: true });
      return;
    }

    if (message.type === "DEBUG_LOG") {
      addAcDebugLog(message.payload?.category || 'DOM', message.payload?.message, message.payload?.details);
      sendResponse({ success: true });
      return;
    }

    if (message.type === "RESET_HISTORY") {
      await chrome.storage.local.set({ totalCommentedCount: 0, commentedUrns: [] });
      acAppState.sessionCount = 0;
      acAppState.totalCount = 0;
      acAppState.recentLogs = [];
      acAppState.debugLogs = [];
      sendResponse({ success: true });
      return;
    }

    // ── Jobs Smart HR Outreach Message Handlers ──
    if (message.type === "JSO_GET_CONTACTS") {
      const contacts = await getJsoContacts();
      sendResponse({ contacts, count: contacts.length, max: MAX_JSO_CONTACTS });
      return;
    }

    if (message.type === "JSO_ADD_CONTACT" || message.type === "JSO_QUEUE_PROFILE_FOR_EMAIL") {
      if (message.contact?.name || message.contact?.email) {
        const result = await addJsoContact(message.contact);
        sendResponse(result);
      } else {
        sendResponse({ skipped: true });
      }
      return;
    }

    if (message.type === "JSO_CLEAR_CONTACTS") {
      await chrome.storage.local.set({ [JSO_STORAGE_KEY]: [], jso_is_collecting: false, jso_active_run_id: '' });
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "JSO_START_COLLECTING") {
      const contacts = await getJsoContacts();
      if (contacts.length >= MAX_JSO_CONTACTS) {
        sendResponse({ ok: false, reason: 'capped' });
        return;
      }
      const kw = message.keyword || 'we are hiring';
      const cat = message.category || '';
      await chrome.storage.local.set({
        jso_is_collecting: true,
        jso_keyword: kw,
        jso_category: cat,
        jso_last_error: '',
        jso_active_run_id: Date.now().toString()
      });

      // Broadcast to LinkedIn tabs to start scraping
      chrome.tabs.query({ url: "https://*.linkedin.com/*" }, (tabs) => {
        tabs.forEach((t) => {
          chrome.tabs.sendMessage(t.id, { type: 'JSO_START_SCRAPE', keyword: kw, category: cat }).catch(() => {});
        });
      });
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "JSO_STOP_COLLECTING") {
      await chrome.storage.local.set({ jso_is_collecting: false, jso_last_error: '', jso_active_run_id: '' });
      chrome.tabs.query({ url: "https://*.linkedin.com/*" }, (tabs) => {
        tabs.forEach((t) => {
          chrome.tabs.sendMessage(t.id, { type: 'JSO_STOP_SCRAPE' }).catch(() => {});
        });
      });
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "JSO_GET_STATUS") {
      const contacts = await getJsoContacts();
      const stored = await chrome.storage.local.get(['jso_is_collecting', 'jso_keyword', 'jso_category', 'jso_preferred_origin', 'jso_last_error']);
      sendResponse({
        count: contacts.length,
        max: MAX_JSO_CONTACTS,
        isCollecting: !!stored.jso_is_collecting,
        keyword: stored.jso_keyword ?? 'we are hiring',
        category: stored.jso_category ?? '',
        preferredOrigin: stored.jso_preferred_origin ?? '',
        lastError: String(stored.jso_last_error || '')
      });
      return;
    }

    if (message.type === "JSO_SCRAPE_DONE") {
      await chrome.storage.local.set({ jso_is_collecting: false, jso_active_run_id: '' });
      const contacts = await getJsoContacts();
      chrome.runtime.sendMessage({ type: 'JSO_COLLECTING_DONE', count: contacts.length }).catch(() => {});
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "JSO_SYNC_TO_DASHBOARD") {
      const origin = getPortalOrigin() || PORTAL_DEFAULT_ORIGIN;
      const targetUrl = `${origin}/dashboard/cold-emails`;
      const tabs = await chrome.tabs.query({});
      const dashTab = tabs.find(t => String(t.url || '').startsWith(origin));
      if (dashTab?.id) {
        chrome.tabs.update(dashTab.id, { active: true, url: targetUrl });
        chrome.windows.update(dashTab.windowId, { focused: true });
      } else {
        chrome.tabs.create({ url: targetUrl });
      }
      sendResponse({ ok: true });
      return;
    }
  })().catch(async (error) => {
    await pushLog(error?.message || String(error), "error");
    sendResponse({ ok: false, error: error?.message || "Internal extension error" });
  });

  return true;
});

// ── Campaign automatic mode: this Chrome profile as one campaign worker ───────────────────────────────────────
// Turned on in the side panel ("Campaign mode"). Loop: take a task from the dashboard (the agency's login in the
// normal window) -> open a private window logged in as that candidate -> the job site (auto login fills the saved
// login; the Naukri page script starts the run by itself) -> heartbeat every 30 s; the dashboard counts confirmed
// applications and says stop at the target -> close the window -> next task.
// Gives a task back (it waits on the dashboard, then is retried) when the site asks for an OTP, no jobs are left,
// there are no applies left today, the window is closed, or nothing moves for 25 minutes.
const CW_KEY = "cpCampaignWorker";
const cwSite = (p) => ({ naukri: "Naukri", linkedin: "LinkedIn", indeed: "Indeed" })[p] || p;
const CW_ALARM = "cpCampaignWorkerTick";
const CW_STUCK_MS = 25 * 60 * 1000;
/** Minutes between "any task?" checks after this many empty answers in a row. */
function cwIdlePeriod(idleStreak) {
  const n = Number(idleStreak || 0);
  return n <= 2 ? 5.0 : n <= 5 ? 15.0 : 30.0;
}
let cwBusy = false;

async function cwGet() {
  const saved = (await chrome.storage.local.get(CW_KEY))[CW_KEY] || {};
  if (!saved.workerId) {
    saved.workerId = `w-${crypto.randomUUID()}`;
    await chrome.storage.local.set({ [CW_KEY]: saved });
  }
  return saved;
}
async function cwSet(patch) {
  const next = { ...(await cwGet()), ...patch, updatedAt: Date.now() };
  await chrome.storage.local.set({ [CW_KEY]: next });
  return next;
}
async function cwLog(text) {
  const s = await cwGet();
  const log = [...(s.log || []), { at: Date.now(), text: String(text).slice(0, 200) }].slice(-30);
  await cwSet({ log, message: String(text).slice(0, 200) });
}

// Calls go out with the normal window's cookies (the agency's dashboard login) and NO bearer token: the saved
// token can belong to the candidate signed in in the private window.
async function cwPost(body) {
  // The dashboard that started the worker first (localhost while testing, the live site otherwise).
  const startedFrom = (await cwGet()).origin;
  const preferred = getPortalOrigin();
  const origins = [...new Set([startedFrom, preferred, ...(await detectPortalOriginsFromTabs().catch(() => [])), ...PORTAL_FALLBACK_ORIGINS].filter(Boolean))];
  let last = { ok: false, error: "Open the AutoApply CV team dashboard in this Chrome and log in as the agency." };
  for (const origin of origins) {
    // One try per origin: the server already renews an expired login from the refresh cookie on this same call,
    // so a 401 means there is no usable login in this Chrome (calling /api/auth/refresh again cannot fix it).
    for (let attempt = 0; attempt < 1; attempt++) {
      let res;
      try {
        res = await fetch(`${origin}/api/extension/campaign-worker`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(body),
          // A claim can write the candidate's AI Naukri profile first (a few seconds).
          signal: AbortSignal.timeout(45000),
        });
      } catch {
        break; // not reachable: next origin
      }
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) return { ok: true, data: json.data, origin };
      last = {
        ok: false,
        status: res.status,
        error: res.status === 401
          ? `Not logged in to ${new URL(origin).host} in this Chrome. Open the team dashboard there and log in as the agency.`
          : String(json?.message || last.error),
      };
      if (res.status !== 404) return last; // a real answer from the dashboard
      break;
    }
  }
  return last;
}

// Is the account logged in to the dashboard (this Chrome's cookies) an agency owner or staff member?
// { hasTeam, teamName, role, checkedAt }. hasTeam is false when logged out or on a normal account.
const CW_TEAM_KEY = "cpCampaignTeamAccess";
async function cwTeamAccess(fresh = false) {
  const cached = (await chrome.storage.local.get(CW_TEAM_KEY))[CW_TEAM_KEY];
  // "fresh" (side panel just opened) still reuses an answer under 2 min old: the panel is reopened often and every
  // check is a server call (2026-12-14 logs: /api/team/me 11% of all calls, two thirds of them logged-out 401s).
  const age = Date.now() - Number(cached?.checkedAt || 0);
  if (cached && age < (fresh ? 2 * 60 * 1000 : 10 * 60 * 1000)) return cached;
  const startedFrom = (await cwGet()).origin;
  const origins = [...new Set([startedFrom, getPortalOrigin(), ...(await detectPortalOriginsFromTabs().catch(() => [])), ...PORTAL_FALLBACK_ORIGINS].filter(Boolean))];
  let result = { hasTeam: false, teamName: null, role: null, checkedAt: Date.now() };
  for (const origin of origins) {
    try {
      const res = await fetch(`${origin}/api/team/me`, { credentials: "include", signal: AbortSignal.timeout(10000) });
      if (res.status === 404) continue; // not this dashboard
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        // signedIn: the dashboard answered for a logged-in account (hasTeam false then really means "no team").
        result = { hasTeam: Boolean(json.data?.hasTeam), teamName: json.data?.teamName || null, role: json.data?.role || null, signedIn: true, checkedAt: Date.now() };
        if (result.hasTeam) break;
      }
    } catch {
      // not reachable: next origin
    }
  }
  await chrome.storage.local.set({ [CW_TEAM_KEY]: result });
  return result;
}

async function cwWindowAlive(windowId) {
  if (!windowId) return false;
  try {
    await chrome.windows.get(windowId);
    return true;
  } catch {
    return false;
  }
}

async function cwCloseWindow(windowId) {
  if (!windowId) return;
  try {
    await chrome.windows.remove(windowId);
  } catch {
    // already closed
  }
}

/** Ends the current task here and on the dashboard. */
async function cwFinish(s, reason, message) {
  const cur = s.current;
  if (!cur) return;
  if (cur.tabId) chrome.tabs.sendMessage(cur.tabId, { type: "CP_CAMPAIGN_STOP", reason: message }).catch(() => null);
  if (reason !== "done") await cwPost({ action: "release", workerId: s.workerId, taskId: cur.taskId, reason, message: message || "" });
  await cwCloseWindow(cur.windowId);
  await cwSet({ current: null, doneCount: (s.doneCount || 0) + (reason === "done" ? 1 : 0) });
  await cwLog(`${cur.name} · ${cwSite(cur.platform)}: ${message || reason}`);
}

async function cwTakeNext(s) {
  let allowed = false;
  try {
    allowed = await chrome.extension.isAllowedIncognitoAccess();
  } catch {
    allowed = false;
  }
  if (!allowed) {
    await cwSet({ status: "blocked" });
    await cwLog("Turn on 'Allow in Incognito' for AutoApply CV (chrome://extensions), then campaign mode can open candidates.");
    return;
  }
  await cwSet({ lastCheckAt: Date.now() });
  const r = await cwPost({ action: "claim", workerId: s.workerId });
  if (!r.ok) {
    // Not logged in / not an agency account: nothing will change by itself, so ask every 5 minutes, not every minute.
    const needsLogin = r.status === 401 || r.status === 404;
    await cwSet({ status: needsLogin ? "needs_login" : "error" });
    if (needsLogin) {
      try {
        // 30 min: asking every 5 min kept the database awake all night (Neon sleeps after 5 idle minutes).
        chrome.alarms.create(CW_ALARM, { periodInMinutes: 30.0 });
      } catch {
        // ignore
      }
    }
    await cwLog(r.error);
    return;
  }
  const task = r.data?.task;
  if (!task) {
    await cwSet({ status: "idle" });
    // Which site answered, so a worker talking to the wrong site / account is easy to spot on the campaign page.
    let host = "";
    try {
      host = r.origin ? new URL(r.origin).host : "";
    } catch {
      host = "";
    }
    await cwLog(`${r.data?.reason || "Nothing to do right now."}${host ? ` (asked ${host})` : ""}`);
    // Idle: back off 5 -> 15 -> 30 minutes. A worker left on with nothing to do asked every 5 minutes, day and
    // night, so the database never slept. A campaign started on the dashboard is still picked up at once (the open
    // campaign page asks every 20 s, see the "status" action below).
    const idleStreak = Number(s.idleStreak || 0) + 1;
    await cwSet({ idleStreak });
    try {
      chrome.alarms.create(CW_ALARM, { periodInMinutes: cwIdlePeriod(idleStreak) });
    } catch {
      // ignore
    }
    return;
  }
  if (s.idleStreak) await cwSet({ idleStreak: 0 });
  // Reset alarm to active cadence (1.0 minute) while running a task
  try {
    chrome.alarms.create(CW_ALARM, { periodInMinutes: 1.0 });
  } catch {
    // ignore
  }
  // One private login per Chrome: close the window of an earlier candidate if it is still open.
  const prev = await getPrivateCandidate().catch(() => null);
  if (prev?.open && prev.windowId) await cwCloseWindow(prev.windowId);
  let win;
  try {
    const url = new URL(task.loginUrl);
    url.searchParams.set("to", "site");
    // In front, so the person running the worker sees the candidate's window open (it used to open behind).
    win = await chrome.windows.create({ url: url.href, incognito: true, focused: true, width: 1280, height: 900 });
  } catch (error) {
    await cwPost({ action: "release", workerId: s.workerId, taskId: task.taskId, reason: "error", message: `Could not open a private window: ${error?.message || error}` });
    await cwLog(`Could not open a private window: ${error?.message || error}`);
    return;
  }
  const tabId = win?.tabs?.[0]?.id ?? null;
  await setPrivateCandidate({ candidateId: task.candidateId, name: task.name, windowId: win.id, tabId, at: Date.now() });
  await cwSet({
    status: "running",
    current: { ...task, windowId: win.id, tabId, startedAt: Date.now(), lastProgressAt: Date.now(), flag: null, step: "Private window open: signing in the candidate…" },
  });
  await cwLog(`Started ${task.name} · ${cwSite(task.platform)} (${task.submitted}/${task.target}): private window open, signing in.`);
  if (task.profileNote) await cwLog(`${task.name}: ${task.profileNote}`);
  void openSiteAfterLogin(win.id, tabId, task.siteUrl, { candidateId: task.candidateId, name: task.name }).then(async (signedIn) => {
    // Shown on the campaign page's progress steps.
    const now = await cwGet();
    if (now.current?.taskId !== task.taskId) return;
    const step = signedIn ? `Signed in as ${task.name}: opening ${cwSite(task.platform)}…` : "The candidate's sign-in link didn't work (expired or used).";
    await cwSet({ current: { ...now.current, step } });
    await cwLog(`${task.name}: ${step}`);
  });
}

async function cwKeepGoing(s) {
  const cur = s.current;
  if (!(await cwWindowAlive(cur.windowId))) return cwFinish(s, "window_closed", "The private window was closed.");
  if (cur.flag) {
    const text = {
      otp: `${cwSite(cur.platform)} asked for an OTP. Retrying in 30 min (or type the OTP in the window first).`,
      ran_out: "No more matching jobs for now. Retrying in 3 hours.",
      no_hires: "No applies left today. Retrying later.",
    }[cur.flag.event] || cur.flag.detail || cur.flag.event;
    // The OTP case leaves the window open a little for a person to type the code; the task moves on either way.
    return cwFinish(s, cur.flag.event, text);
  }
  const hb = await cwPost({ action: "heartbeat", workerId: s.workerId, taskId: cur.taskId });
  if (!hb.ok) {
    await cwLog(hb.error);
    return;
  }
  if (hb.data.stop) return cwFinish(s, "done", hb.data.reason || "Done.");
  const moved = Number(hb.data.submitted) > Number(cur.submitted);
  const next = { ...cur, submitted: hb.data.submitted, target: hb.data.target, skipped: Number(hb.data.skipped || 0), failed: Number(hb.data.failed || 0), lastProgressAt: moved ? Date.now() : cur.lastProgressAt };
  await cwSet({ current: next, status: "running", message: `${cur.name} · ${cwSite(cur.platform)}: ${hb.data.submitted} applied · ${Math.max(0, hb.data.target - hb.data.submitted)} left` });
  if (Date.now() - next.lastProgressAt > CW_STUCK_MS) return cwFinish(await cwGet(), "stuck", "No new application for 25 minutes. Retrying in 10 min.");
}

async function cwTick() {
  if (cwBusy) return;
  cwBusy = true;
  try {
    const s = await cwGet();
    if (!s.enabled) return;
    if (s.current) await cwKeepGoing(s);
    else await cwTakeNext(s);
  } catch (error) {
    await cwLog(`Worker error: ${error?.message || error}`).catch(() => null);
  } finally {
    cwBusy = false;
  }
}

async function cwSetEnabled(enabled) {
  const s = await cwGet();
  if (enabled) {
    await cwSet({ enabled: true, status: "starting", doneCount: 0, idleStreak: 0 });
    chrome.alarms.create(CW_ALARM, { periodInMinutes: 1.0 });
    await cwLog("Campaign mode on. Looking for a task…");
    void cwTick();
  } else {
    chrome.alarms.clear(CW_ALARM);
    if (s.current) await cwFinish(s, "stopped", "Campaign mode turned off.");
    await cwSet({ enabled: false, status: "off", current: null });
    await cwLog("Campaign mode off.");
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CW_ALARM) void cwTick();
});
// Chrome drops an extension's alarms when it is reloaded or updated (and after a restart), while the "on" state is
// kept in storage: then nothing would ever tick again. Re-create the alarm whenever the worker should be running.
async function cwEnsureAlarm() {
  const s = await cwGet();
  if (!s.enabled) return false;
  const existing = await chrome.alarms.get(CW_ALARM).catch(() => null);
  if (!existing) {
    const period = s.current ? 1.0 : s.status === "needs_login" ? 30.0 : s.status === "idle" ? cwIdlePeriod(s.idleStreak) : 1.0;
    chrome.alarms.create(CW_ALARM, { periodInMinutes: period });
    // The old private window (if any) did not survive a reload: let the dashboard retry that task.
    if (s.current && !(await cwWindowAlive(s.current.windowId))) await cwFinish(s, "window_closed", "The extension was reloaded; starting again.");
    void cwTick();
  }
  return true;
}
chrome.runtime.onStartup?.addListener(() => void cwEnsureAlarm());
chrome.runtime.onInstalled?.addListener(() => void cwEnsureAlarm());
void cwEnsureAlarm();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const type = message?.type;
  if (type === "CP_CAMPAIGN_WORKER") {
    (async () => {
      // Started from a dashboard page: remember that site (talk to it first).
      try {
        const from = sender?.tab?.url ? new URL(sender.tab.url).origin : "";
        if (from && /^https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|([a-z0-9-]+\.)*autoapplycv\.in|autoapplycv\.vercel\.app)$/i.test(from)) {
          // Saved without touching updatedAt / lastCheckAt: this runs on every status poll (every 5 s).
          const saved = await cwGet();
          if (saved.origin !== from) await chrome.storage.local.set({ [CW_KEY]: { ...saved, origin: from } });
        }
      } catch {
        // ignore
      }
      if (message.action === "start") {
        try { chrome.alarms.create(CW_ALARM, { periodInMinutes: 1.0 }); } catch {}
        await cwSetEnabled(true);
      }
      else if (message.action === "status") {
        // The campaign page asks every few seconds: also make sure the worker is really ticking.
        await cwEnsureAlarm();
        const now = await cwGet();
        // While the page is open, a waiting worker asks the server again every 20 s (the idle alarm is 5 min), so a
        // campaign started or restarted on the page is picked up at once.
        if (now.enabled && !now.current && Date.now() - Number(now.lastCheckAt || 0) > 20000) void cwTick();
      }
      else if (message.action === "team") {
        // Side panel: show Campaign mode only to agency owners / staff (cached 10 min).
        const team = await cwTeamAccess(Boolean(message.fresh));
        // A worker left on (e.g. from testing) on an account that is signed in and has no team can never run:
        // switch it off, so the side panel stops showing "Campaign mode · Log in needed". A logged-out agency
        // worker (signedIn false) stays on.
        const w = await cwGet();
        if (w.enabled && !team.hasTeam && (team.signedIn || /no team/i.test(String(w.message || "")))) await cwSetEnabled(false);
        sendResponse({ ok: true, team, worker: await cwGet() });
        return;
      }
      else if (message.action === "stop") await cwSetEnabled(false);
      else if (message.action === "skip") {
        const s = await cwGet();
        if (s.current) await cwFinish(s, "stuck", "Skipped by you. Retrying in 10 min.");
        try { chrome.alarms.create(CW_ALARM, { periodInMinutes: 1.0 }); } catch {}
        void cwTick();
      }
      sendResponse({ ok: true, worker: await cwGet() });
    })();
    return true;
  }
  if (type === "CP_CAMPAIGN_PROFILE_DONE") {
    (async () => {
      const s = await cwGet();
      const cur = s.enabled ? s.current : null;
      if (!cur || sender?.tab?.windowId !== cur.windowId) return sendResponse({ ok: false });
      const detail = String(message.detail || "").slice(0, 160) || "Profile step done.";
      await cwSet({ current: { ...cur, profileDone: true, step: `Campaign: profile ${message.result === "saved" ? "updated" : "step done"}, going to the job search…` } });
      await cwLog(`${cur.name}: ${detail}`);
      sendResponse({ ok: true });
    })();
    return true;
  }
  if (type === "CP_CAMPAIGN_ROLE") {
    (async () => {
      const s = await cwGet();
      const cur = s.enabled ? s.current : null;
      const mine = Boolean(cur && sender?.tab?.windowId && sender.tab.windowId === cur.windowId);
      sendResponse(
        mine
          ? {
              auto: true,
              siteUrl: cur.searchUrl || cur.siteUrl,
              loginUrl: "https://www.naukri.com/nlogin/login",
              platform: cur.platform,
              name: cur.name,
              // Naukri profile first (content_naukri_profile.js), then apply.
              profileStep: Boolean(cur.profileNeeded && !cur.profileDone),
              submitted: Number(cur.submitted || 0),
              target: Number(cur.target || 0),
            }
          : { auto: false },
      );
    })();
    return true;
  }
  if (type === "CP_CAMPAIGN_EVENT" || type === "CP_LOGIN_OTP_NOTIFY") {
    (async () => {
      const s = await cwGet();
      const cur = s.enabled ? s.current : null;
      if (!cur || sender?.tab?.windowId !== cur.windowId) return;
      const event = type === "CP_LOGIN_OTP_NOTIFY" ? "otp" : String(message.event || "");
      if (event === "step") {
        const text = String(message.detail || "").slice(0, 160);
        await cwSet({ current: { ...cur, step: text }, message: `${cur.name} · ${cwSite(cur.platform)}: ${text.replace(/^Campaign:\s*/, "")}` });
        await cwLog(`${cur.name}: ${text.replace(/^Campaign:\s*/, "")}`);
        return;
      }
      if (event === "login_failed") {
        await cwSet({ current: { ...cur, flag: { event: "error", detail: String(message.detail || "Login failed") } } });
        setTimeout(() => void cwTick(), 2000);
        return;
      }
      if (event === "started") {
        await cwSet({ current: { ...cur, lastProgressAt: Date.now() } });
        await cwLog(`${cur.name}: applying on ${cwSite(cur.platform)}.`);
        return;
      }
      if (["otp", "ran_out", "no_hires"].includes(event)) {
        await cwSet({ current: { ...cur, flag: { event, detail: String(message.detail || "") } } });
        setTimeout(() => void cwTick(), event === "otp" ? 60000 : 2000);
      }
    })();
    // The OTP notification itself is answered by the main listener.
    if (type === "CP_CAMPAIGN_EVENT") sendResponse({ ok: true });
    return false;
  }
  return false;
});


// ── Dashboard bridge in tabs that were already open ─────────────────────────────────────────────
// Chrome only adds content scripts to pages loaded AFTER the extension was installed / reloaded /
// updated. A dashboard tab open from before then gets no answer ("Extension did not acknowledge settings
// sync") until it is refreshed. Inject the bridge into those tabs right away instead.
const DASHBOARD_BRIDGE_FILE = "src/dashboard/dashboard-bridge.js";
async function injectDashboardBridgeIntoOpenTabs() {
  const entry = (chrome.runtime.getManifest().content_scripts || []).find((c) => (c.js || []).includes(DASHBOARD_BRIDGE_FILE));
  if (!entry || !chrome.scripting?.executeScript) return;
  const tabs = await chrome.tabs.query({ url: entry.matches }).catch(() => []);
  for (const tab of tabs) {
    if (!tab.id || tab.discarded) continue;
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [DASHBOARD_BRIDGE_FILE] }).catch(() => null);
  }
}
chrome.runtime.onInstalled.addListener(() => void injectDashboardBridgeIntoOpenTabs());


// ── HR Contacts: message many recruiters in one click ───────────────────────────────────────────
// The dashboard's HR Contacts page hands over a list; one WhatsApp Web / Gmail tab is opened per contact, with a
// random gap of a few seconds. Everything is kept in storage and driven by an alarm, because Chrome unloads this script
// between messages. Each item carries the contact's delivery id, which is sent back once the message went out,
// so the contact is marked "Sent" and skipped next time.
// No daily limit (the owner's choice): the page shows advice about WhatsApp bans and how many went out today.
// Item status: waiting | sending | sent | already | invalid | unsure
//   unsure = the send was started but not confirmed. A WhatsApp one goes to the end of the list once more: its chat is
//   opened again and only gets the message if it isn't there (item.checked, cp_verify in content_whatsapp.js).
const HRQ_KEY = "cpHrQueue";
const HRQ_ALARM = "cpHrQueue";
const HRQ_GAP_MS = { phone: [8000, 20000], email: [5000, 12000] }; // random, so it doesn't look automatic
const HRQ_TIMEOUT_MS = { phone: 200000, email: 90000 };
const HRQ_ORIGIN_RE = /^https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|([a-z0-9-]+\.)*autoapplycv\.in|autoapplycv\.vercel\.app)$/i;

// One change at a time: results, tab closes, alarms and buttons can arrive together.
let hrqLock = Promise.resolve();
function hrqRun(fn) {
  const next = hrqLock.then(fn);
  hrqLock = next.catch(() => {});
  return next;
}
async function hrqGet() {
  return (await chrome.storage.local.get(HRQ_KEY))[HRQ_KEY] || null;
}
const hrqSave = (q) => chrome.storage.local.set({ [HRQ_KEY]: q });
function hrqWake(at) {
  const ms = Math.max(1000, at - Date.now());
  // Chrome runs alarms after 30 s at the earliest: a short wait uses a timer, the alarm is the safety net.
  if (ms < 25000) setTimeout(() => void hrqRun(hrqTick), ms);
  chrome.alarms.create(HRQ_ALARM, { when: Date.now() + ms });
}
const hrqCurrentItem = (q) => q?.current && q.items.find((i) => i.id === q.current.id);
const hrqCloseTab = (tabId, ms) => setTimeout(() => chrome.tabs.remove(tabId).catch(() => {}), ms);

/** Is this tab the one the queue opened for the message being sent now? */
async function hrqOwnsTab(tabId) {
  return Boolean(tabId) && (await hrqGet())?.current?.tabId === tabId;
}

/** Messages sent today, the ones from LinkedIn posts too. */
async function hrqSentToday() {
  const { contactedLog = [], contactedEmailLog = [] } = await chrome.storage.local.get(["contactedLog", "contactedEmailLog"]);
  const today = new Date().toDateString();
  const sent = (log) => log.filter((e) => e?.sentAt && new Date(e.sentAt).toDateString() === today).length;
  return { phone: sent(contactedLog), email: sent(contactedEmailLog) };
}

/** Same history the LinkedIn outreach uses, so neither of them messages a recruiter the other one did. */
async function hrqRemember(item, sentNow) {
  const phone = item.kind === "phone";
  const listKey = phone ? "contactedPhones" : "contactedEmails";
  const logKey = phone ? "contactedLog" : "contactedEmailLog";
  const data = await chrome.storage.local.get([listKey, logKey]);
  const list = data[listKey] || [];
  if (!list.includes(item.value)) list.push(item.value);
  const patch = { [listKey]: list };
  if (sentNow) {
    const entry = { [phone ? "phone" : "email"]: item.value, recruiterName: item.name || "Recruiter", jobTitle: item.jobTitle || "Role", company: item.company || "", urn: "", sentAt: nowIso() };
    patch[logKey] = [entry, ...(data[logKey] || []).filter((e) => (phone ? e.phone : e.email) !== item.value)];
  }
  await chrome.storage.local.set(patch);
}

/** Sends the ids of messaged contacts back to HR Contacts. Unreported ones are tried again with the next message. */
async function hrqReport(q) {
  const ids = q.items.filter((i) => (i.status === "sent" || i.status === "already") && !i.reported).map((i) => i.id);
  if (!ids.length || !q.origin) return;
  try {
    const res = await portalFetch(`${q.origin}/api/user/hr-contacts/sent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await portalAuth()) },
      credentials: "include",
      body: JSON.stringify({ deliveryIds: ids })
    });
    if (!res.ok) return;
    for (const item of q.items) if (ids.includes(item.id)) item.reported = true;
    await hrqSave(q);
  } catch {
    // tried again with the next message
  }
}

async function hrqPause(q, reason) {
  const item = hrqCurrentItem(q);
  if (item && item.status === "sending") item.status = "waiting";
  q.current = null;
  q.status = "paused";
  q.reason = reason;
  await hrqSave(q);
}

/** The result for the message being sent. Called inside hrqRun. */
async function hrqFinish(q, status) {
  const item = hrqCurrentItem(q);
  const tabId = q.current?.tabId;
  if (!item) return;
  item.status = status;
  if (status === "unsure" && item.kind === "phone" && !item.checked) {
    item.checked = true;
    item.status = "waiting";
    q.items = [...q.items.filter((i) => i !== item), item];
  }
  q.current = null;
  const [min, max] = status === "sent" || status === "unsure" ? HRQ_GAP_MS[item.kind] : [1500, 3000];
  q.nextAt = Date.now() + min + Math.floor(Math.random() * (max - min));
  await hrqSave(q);
  if (status === "sent" || status === "already") await hrqRemember(item, status === "sent");
  if (tabId) hrqCloseTab(tabId, item.kind === "email" ? 3000 : 1000);
  if (q.status === "running") hrqWake(q.nextAt);
  await hrqReport(q);
  if (q.status === "running" && !q.items.some((i) => i.status === "waiting")) {
    q.status = "done";
    await hrqSave(q);
  }
}

const hrqResult = (tabId, status) =>
  hrqRun(async () => {
    const q = await hrqGet();
    if (q?.current?.tabId === tabId) await hrqFinish(q, status);
  });

/** Asked by the WhatsApp / Gmail page right before it sends: the last moment a Stop still works. */
const hrqCharge = (tabId, channel, targetId) =>
  hrqRun(async () => {
    const q = await hrqGet();
    if (q?.current?.tabId !== tabId || q.status !== "running") {
      if (q?.current?.tabId === tabId) {
        const item = hrqCurrentItem(q);
        if (item) item.status = "waiting";
        q.current = null;
        await hrqSave(q);
      }
      hrqCloseTab(tabId, 500);
      return { ok: false, reason: "STOPPED", error: "Stopped from the dashboard." };
    }
    // "hr_contacts": the contact came from HR Contacts, so the portal must not save it there again as a new find.
    const charge = await chargeOutreachViaPortal(channel, targetId, null, "hr_contacts");
    if (charge.ok) {
      q.current.started = true;
      await hrqSave(q);
    } else {
      await hrqPause(q, charge.error || "Could not confirm Hires.");
      hrqCloseTab(tabId, 2500);
    }
    return charge;
  });

async function hrqTick() {
  const q = await hrqGet();
  if (!q) return;
  if (q.current) {
    const item = hrqCurrentItem(q);
    const deadline = q.current.startedAt + (HRQ_TIMEOUT_MS[item?.kind] || 60000);
    if (Date.now() < deadline) return hrqWake(deadline);
    if (q.current.started) return hrqFinish(q, "unsure");
    const tabId = q.current.tabId;
    await hrqPause(
      q,
      item?.kind === "phone"
        ? "WhatsApp Web didn't open the chat. Check that it is signed in and not open in another tab, then press Resume."
        : "Gmail didn't open the email. Check that Gmail is signed in, then press Resume."
    );
    if (tabId) hrqCloseTab(tabId, 0);
    return;
  }
  if (q.status !== "running") return;
  if (Date.now() < (q.nextAt || 0) - 500) return hrqWake(q.nextAt);

  const { contactedPhones = [], contactedEmails = [], invalidPhones = [] } = await chrome.storage.local.get(["contactedPhones", "contactedEmails", "invalidPhones"]);
  const done = new Set([...contactedPhones.map(digitsOf), ...contactedEmails.map((e) => String(e).toLowerCase().trim())]);
  const invalid = new Set(invalidPhones.map(digitsOf));
  let next = null;
  for (const item of q.items) {
    if (item.status !== "waiting") continue;
    if (done.has(item.value)) item.status = "already";
    else if (invalid.has(item.value)) item.status = "invalid";
    else {
      next = item;
      break;
    }
  }
  if (!next) {
    q.status = "done";
    await hrqSave(q);
    return hrqReport(q);
  }

  // A LinkedIn outreach message is being sent right now: wait, WhatsApp Web works in one tab at a time.
  const busy = next.kind === "phone" ? activeOutreachTask : activeEmailOutreachTask;
  if (busy && Date.now() - Number(busy.startTime || 0) < 180000) {
    q.nextAt = Date.now() + 30000;
    await hrqSave(q);
    return hrqWake(q.nextAt);
  }

  const url =
    next.kind === "phone"
      ? `https://web.whatsapp.com/send?phone=${next.value}&text=${encodeURIComponent(next.text)}&app_absent=0&cp_auto_send=1&cp_auto_close=1${next.checked ? "&cp_verify=1" : ""}`
      : `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(next.value)}&su=${encodeURIComponent(next.subject)}&body=${encodeURIComponent(next.text)}`;
  // Active: WhatsApp Web only takes text in the active tab. It opens in the dashboard's window, so a user
  // working in another Chrome window is not interrupted. The dashboard tab comes back afterwards.
  const dashWin = typeof q.windowId === "number" ? await chrome.windows.get(q.windowId).catch(() => null) : null;
  const useDashWin = dashWin && dashWin.state !== "minimized";
  const [before] = await chrome.tabs
    .query(useDashWin ? { active: true, windowId: dashWin.id } : { active: true, lastFocusedWindow: true })
    .catch(() => []);
  const tab = await chrome.tabs.create(useDashWin ? { url, active: true, windowId: dashWin.id } : { url, active: true }).catch(() => null);
  if (!tab?.id) return hrqPause(q, "Chrome could not open a new tab. Open a Chrome window, then press Resume.");
  next.status = "sending";
  q.current = { id: next.id, tabId: tab.id, startedAt: Date.now(), started: false };
  await hrqSave(q);
  if (before?.id) await rememberOutreachOrigin(tab.id, before.id);
  hrqWake(q.current.startedAt + HRQ_TIMEOUT_MS[next.kind]);
}

function hrqItem(raw) {
  const kind = raw?.kind === "email" ? "email" : "phone";
  const text = (v, max) => String(v || "").trim().slice(0, max);
  const value = kind === "phone" ? cleanPhoneNumber(String(raw?.value || "")) : text(raw?.value, 200).toLowerCase();
  const valid = kind === "phone" ? /^\d{8,15}$/.test(value) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  const item = { id: text(raw?.id, 60), kind, value, text: text(raw?.text, 3000), subject: text(raw?.subject, 200), name: text(raw?.name, 120), company: text(raw?.company, 160), jobTitle: text(raw?.jobTitle, 160), status: "waiting" };
  return item.id && valid && item.text && (kind === "phone" || item.subject) ? item : null;
}

async function hrqAction(message, sender) {
  let q = await hrqGet();
  if (message.action === "start") {
    if (q && (q.current || q.status === "running")) return "Messages are already being sent.";
    let origin = "";
    try {
      origin = new URL(sender?.tab?.url || "").origin;
    } catch {
      // not a web page
    }
    if (!HRQ_ORIGIN_RE.test(origin)) return "Start this from your dashboard.";
    const seen = new Set();
    const items = (Array.isArray(message.items) ? message.items : [])
      .slice(0, 500)
      .map(hrqItem)
      .filter((i) => i && !seen.has(i.value) && seen.add(i.value));
    if (!items.length) return "No contacts to message.";
    // Unconfirmed messages stay listed until the user says whether they went out.
    const userId = String(message.userId || "").slice(0, 60);
    for (const item of items) if (item.kind === "phone" && q?.items.some((i) => i.value === item.value && (i.status === "unsure" || i.checked))) item.checked = true;
    const unsure = q && q.userId === userId ? q.items.filter((i) => i.status === "unsure" && !seen.has(i.value)) : [];
    q = { userId, origin, windowId: sender?.tab?.windowId, status: "running", reason: "", current: null, nextAt: 0, items: [...items, ...unsure] };
    await hrqSave(q);
    await hrqTick();
    return "";
  }
  if (!q) return "";
  if (message.action === "resume") {
    if (typeof sender?.tab?.windowId === "number") q.windowId = sender.tab.windowId;
    q.status = "running";
    q.reason = "";
    await hrqSave(q);
    await hrqTick();
  } else if (message.action === "pause" || message.action === "stop") {
    if (q.status === "running" || q.status === "paused") q.status = message.action === "pause" ? "paused" : "stopped";
    q.reason = "";
    await hrqSave(q);
  } else if (message.action === "resolve") {
    const item = q.items.find((i) => i.id === message.id && i.status === "unsure");
    if (item) {
      item.status = message.sent ? "sent" : "waiting";
      if (!message.sent && q.status === "done") q.status = "stopped"; // Resume sends it
      await hrqSave(q);
      if (message.sent) {
        await hrqRemember(item, true);
        await hrqReport(q);
      }
    }
  } else if (message.action === "status" && ((q.current && Date.now() - q.current.startedAt > 60000) || (!q.current && q.status === "running" && Date.now() > (q.nextAt || 0)))) {
    await hrqTick(); // the alarm is late
  }
  return "";
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "CP_HR_QUEUE") return false;
  (async () => {
    let error = "";
    try {
      error = await hrqRun(() => hrqAction(message, sender));
    } catch (e) {
      error = String(e?.message || e);
    }
    const q = await hrqGet();
    const queue = q && { userId: q.userId, status: q.status, reason: q.reason, nextAt: q.nextAt, items: q.items.map(({ text, subject, ...rest }) => rest) };
    sendResponse({ ok: !error, error, queue, sentToday: await hrqSentToday() });
  })();
  return true;
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === HRQ_ALARM) void hrqRun(hrqTick);
});

// The tab was closed before it reported a result (after a result the queue has already moved on).
chrome.tabs.onRemoved.addListener((tabId) => {
  void hrqRun(async () => {
    const q = await hrqGet();
    if (q?.current?.tabId !== tabId) return;
    // Gmail closes its own tab once it has accepted the email.
    if (q.current.started) await hrqFinish(q, q.current.clicked ? "sent" : "unsure");
    else await hrqPause(q, "The tab was closed before the message was sent. Press Resume to continue.");
  });
});
