// Results are sent to the dashboard in groups: applies at once, skipped / failed jobs every few minutes.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

// CP_EXT_PATH: run the same simulation against another copy of the extension (before / after comparison).
const EXTENSION_PATH = process.env.CP_EXT_PATH || path.resolve(__dirname, "..");

async function withWorker(run) {
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-import-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    await sw.evaluate(() => {
      self.sent = [];
      self.mode = "ok";
      self.delay = 0;
      self.fetch = async (url, init) => {
        const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
        if (!String(url).includes("/api/extension/import")) return json(200, { success: true, data: { spendable: 50 } });
        const entries = JSON.parse(init.body).entries;
        self.sent.push(entries.map((e) => `${e.outcomeType}:${e.data.jobId}`));
        if (self.delay) await new Promise((r) => setTimeout(r, self.delay));
        if (self.mode === "fail") return json(500, { success: false });
        return json(200, { success: true, data: { imported: entries.length, processed: entries.length, results: [], billing: {} } });
      };
      self.add = (type, id) => enqueuePortalImport({ outcomeType: type, ts: new Date().toISOString(), data: { jobId: String(id), jobUrl: `https://www.linkedin.com/jobs/view/${id}/` } });
      self.wait = (ms) => new Promise((r) => setTimeout(r, ms));
    });
    return await run(sw);
  } finally {
    await context.close();
  }
}

test("simulated run: 30 jobs, 2 applied", async () => {
  test.setTimeout(120000);
  const r = await withWorker((sw) => sw.evaluate(async () => {
    for (let i = 1; i <= 30; i += 1) {
      await add(i === 12 || i === 25 ? "APPLIED" : i % 9 === 0 ? "FAILED" : "SKIPPED", 4000000000 + i);
      await wait(1300);
    }
    return { calls: sent.length, delivered: sent.flat().length, left: (await getPortalQueue()).length };
  }));
  console.log("SIMULATION", JSON.stringify(r));
  expect(r.delivered + r.left).toBe(30);
  if (!process.env.CP_EXT_PATH) expect(r).toEqual({ calls: 2, delivered: 25, left: 5 });
});

test("the alarm sends waiting skipped jobs", async () => {
  test.setTimeout(60000);
  const r = await withWorker((sw) => sw.evaluate(async () => {
    await add("SKIPPED", 4100000001);
    await wait(1500);
    const before = sent.length;
    const alarm = await chrome.alarms.get(PORTAL_IMPORT_ALARM);
    const minutes = Math.round((alarm.scheduledTime - Date.now()) / 60000);
    await chrome.alarms.create(PORTAL_IMPORT_ALARM, { when: Date.now() + 300 });
    for (let i = 0; i < 80 && !sent.length; i += 1) await wait(500);
    await wait(500);
    return { before, minutes, after: sent.length, left: (await getPortalQueue()).length };
  }));
  expect(r).toEqual({ before: 0, minutes: 5, after: 1, left: 0 });
});

test("a full batch goes out without waiting, applies first", async () => {
  test.setTimeout(60000);
  const r = await withWorker((sw) => sw.evaluate(async () => {
    const entry = (type, id) => ({ outcomeType: type, ts: new Date().toISOString(), data: { jobId: String(id) } });
    await setPortalQueue(Array.from({ length: 60 }, (_, i) => entry("SKIPPED", 4200000000 + i)));
    await add("APPLIED", 4200000099);
    await wait(2500);
    return { calls: sent.length, size: sent[0].length, first: sent[0][0], left: (await getPortalQueue()).length };
  }));
  expect(r).toEqual({ calls: 1, size: 50, first: "APPLIED:4200000099", left: 11 });
});

test("results recorded during a sync are kept, and a failed sync loses nothing", async () => {
  test.setTimeout(60000);
  const r = await withWorker((sw) => sw.evaluate(async () => {
    delay = 2000;
    await add("APPLIED", 4300000001);
    await wait(1500); // the call is running now
    await add("APPLIED", 4300000002);
    await wait(6000);
    const delivered = sent.flat();
    delay = 0;
    mode = "fail";
    await add("APPLIED", 4300000003);
    await wait(1500);
    return { delivered, left: (await getPortalQueue()).map((e) => e.data.jobId), retry: Boolean(await chrome.alarms.get(PORTAL_IMPORT_ALARM)) };
  }));
  expect(r).toEqual({ delivered: ["APPLIED:4300000001", "APPLIED:4300000002"], left: ["4300000003"], retry: true });
});
