// Signed out of AutoApply CV during a run: the AI answer request says so (the run pauses), and answers the user typed
// are kept for later instead of being dropped after 5 tries.
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");

test("Signed out: run pauses, typed answers are kept", async () => {
  test.setTimeout(120000);
  let status = 401;
  const calls = [];
  const server = http.createServer((req, res) => {
    calls.push(req.url.split("?")[0]);
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(status === 200 ? { success: true, data: { answer: "Yes" } } : { success: false }));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-out-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    await sw.evaluate(() => new Promise((r) => setTimeout(r, 3000)));
    const origin = `http://127.0.0.1:${server.address().port}`;
    await sw.evaluate((o) => {
      // Only the test server: never the live site.
      portalTargetOrigins = async () => [o]; // eslint-disable-line no-undef
      detectPortalOriginsFromTabs = async () => [o]; // eslint-disable-line no-undef
      portalOrigin = o; // eslint-disable-line no-undef
    }, origin);
    await context.route("https://www.linkedin.com/jobs/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Job</h1>" }));
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/jobs/view/1/");
    const cdp = await context.newCDPSession(page);
    const contexts = [];
    cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
    await cdp.send("Runtime.enable");
    const mine = () => contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name));
    await expect.poll(() => Boolean(mine()), { timeout: 15000 }).toBe(true);
    const ask = async () => (await cdp.send("Runtime.evaluate", { contextId: mine().id, awaitPromise: true, returnByValue: true, expression: `sendMessage({ type: "CP_AI_ANSWER", question: "Do you have a bike?", questionType: "text" })` })).result.value;
    expect((await ask()).reason).toBe("NOT_SIGNED_IN");
    status = 200;
    expect((await ask()).answer).toBe("Yes");

    status = 401;
    calls.length = 0;
    const kept = await sw.evaluate(async () => {
      const items = [1, 2, 3].map((i) => ({ questionKey: `q${i}`, questionLabel: `Question ${i}?`, answer: "a", attempts: 4 }));
      await chrome.storage.local.set({ cpAnswerUploadQueue: items, cpAnswerUploadAuthPauseUntil: 0 });
      await flushAnswerUploads(); // eslint-disable-line no-undef
      return (await chrome.storage.local.get("cpAnswerUploadQueue")).cpAnswerUploadQueue.length;
    });
    expect(kept).toBe(3);
    expect(calls.filter((u) => u.includes("screening/answers")).length).toBe(1);
  } finally {
    await context.close();
    server.close();
  }
});
