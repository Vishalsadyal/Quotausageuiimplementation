// Salary questions in another currency: the dashboard's converted figure is used, never an old saved rupee answer.
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const PAGE = `<!doctype html><html><head><title>Job | LinkedIn</title></head><body><h1>Developer</h1><dialog open data-testid="dialog"><h2>Apply to Acme</h2>
<div><label for="a">What is your expected monthly salary in USD?</label><input id="a" type="text" required></div>
<div><label for="b">What is your expected CTC?</label><input id="b" type="text" required></div><button>Next</button></dialog></body></html>`;

test("Dollar salary question ignores the saved rupee answer", async () => {
  test.setTimeout(120000);
  const asked = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (!req.url.startsWith("/api/ai/answer")) return res.end(JSON.stringify({ success: true, data: {} }));
      const q = JSON.parse(body);
      asked.push([q.question, q.skipSaved]);
      res.end(JSON.stringify({ success: true, data: { answer: "560" } }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-usd-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    await sw.evaluate(() => new Promise((r) => setTimeout(r, 3000)));
    await sw.evaluate(async (port) => {
      const { cpSettings } = await chrome.storage.local.get("cpSettings");
      const screeningAnswers = { what_is_your_expected_monthly_salary_in_usd: "50000", "what is your expected monthly salary in usd?": "50000", expected_ctc: "600000" };
      await chrome.storage.local.set({ cpSettings: { ...(cpSettings || {}), apiBaseUrl: `http://127.0.0.1:${port}/api`, desiredSalary: "600000", screeningAnswers } });
      // eslint-disable-next-line no-undef
      portalOrigin = `http://127.0.0.1:${port}`;
    }, server.address().port);
    await context.route("https://www.linkedin.com/jobs/view/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: PAGE }));
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/jobs/view/4497662459/");
    const cdp = await context.newCDPSession(page);
    const contexts = [];
    cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
    await cdp.send("Runtime.enable");
    const mine = () => contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name));
    await expect.poll(() => Boolean(mine()), { timeout: 15000 }).toBe(true);
    const r = await cdp.send("Runtime.evaluate", {
      contextId: mine().id,
      awaitPromise: true,
      expression: `(async () => { const { settings } = await getBootstrap(); for (const b of collectQuestionBlocks(getActiveModal())) await fillQuestionBlock(b, settings); })()`,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    expect(await page.inputValue("#a")).toBe("560");
    expect(await page.inputValue("#b")).toBe("600000"); // rupee questions still use the saved answer
    expect(asked).toEqual([["What is your expected monthly salary in USD?", true]]);
  } finally {
    await context.close();
    server.close();
  }
});
