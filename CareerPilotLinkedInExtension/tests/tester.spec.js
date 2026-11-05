// Tester mode (src/tester/tester.js) on a mocked Naukri list page and a mocked dashboard API: the streak
// counts applies in a row, a failure resets it, pauses the run and sends a report with the step log and
// the form's HTML (with what was typed).
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");

const listHtml = `<!doctype html><html><head><title>React jobs</title></head><body>
  <main><h1>React Developer jobs</h1></main>
  <div class="chatbot_DrawerContentWrapper">
    <div class="chatbot_ListItem">What is your notice period?</div>
    <label for="np">Notice period</label><input id="np" type="text" />
    <button type="button" id="save">Save</button>
  </div>
</body></html>`;

function startApi({ tester = true } = {}) {
  const calls = { reports: [] };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url.startsWith("/api/user/quota")) {
        return res.end(JSON.stringify({ success: true, data: { plan: "free", spendable: 1000000, unlimited: true, isTester: tester } }));
      }
      if (req.url.startsWith("/api/extension/tester-report")) {
        calls.reports.push(JSON.parse(body || "{}"));
        return res.end(JSON.stringify({ success: true, data: { id: `r${calls.reports.length}` } }));
      }
      res.end(JSON.stringify({ success: true, data: {} }));
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, calls, port: server.address().port })));
}

async function launch(api) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-tester-test-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 15000 });
  await sw.evaluate(() => new Promise((resolve) => setTimeout(resolve, 3000)));
  await sw.evaluate(async (port) => {
    // In-page sidebar (these tests click it); side panel mode has its own test (sidepanel.spec.js).
    await chrome.storage.local.set({ cpSettings: { apiBaseUrl: `http://127.0.0.1:${port}/api` }, cpSidePanelMode: false });
    // eslint-disable-next-line no-undef
    portalOrigin = `http://127.0.0.1:${port}`;
  }, api.port);
  await context.route("https://www.naukri.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: listHtml }));
  return { context, sw };
}

/** Run code in the extension's content-script world (where cpTesterNoteOutcome lives). */
async function contentWorld(page) {
  const cdp = await page.context().newCDPSession(page);
  const contexts = [];
  cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
  await cdp.send("Runtime.enable");
  await expect.poll(() => contexts.some((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name)), { timeout: 15000 }).toBe(true);
  const id = contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name)).id;
  return async (expression) => (await cdp.send("Runtime.evaluate", { expression, contextId: id, returnByValue: true, awaitPromise: true })).result.value;
}

test("Tester mode: streak, failure report with step log and form HTML, run paused", async () => {
  test.setTimeout(120000);
  const api = await startApi();
  const { context, sw } = await launch(api);
  try {
    const page = await context.newPage();
    await page.goto("https://www.naukri.com/react-developer-jobs");
    const bar = page.locator("#cp-linkedin-copilot-panel #cp-tester-bar");
    await expect(bar).toContainText("Tester mode", { timeout: 20000 });
    await expect(bar).toContainText("Naukri streak 0 / 30");
    const run = await contentWorld(page);

    // Two applies in a row.
    await run(`cpTesterNoteOutcome("applied", { title: "React Developer", company: "Acme", url: "https://www.naukri.com/job-listings-1" }, "Applied")`);
    await run(`cpTesterNoteOutcome("applied", { title: "Frontend Engineer", company: "Beta" }, "Applied")`);
    await expect(bar).toContainText("Naukri streak 2 / 30");
    // Skips (filters, already applied) don't touch the streak.
    expect(await run(`cpTesterNoteOutcome("skipped", { title: "Old job" }, "Already applied.")`)).toBe(false);

    // Steps of the next apply: the chatbot question is answered, then Naukri never confirms.
    await page.locator("#np").fill("30 days");
    await page.locator("#np").dispatchEvent("change");
    await page.locator("#save").click();
    const pause = await run(`cpTesterNoteOutcome("failed", { jobId: "3", title: "UI Developer", company: "Gamma", url: "https://www.naukri.com/job-listings-3" }, "Naukri did not confirm within 20 s.")`);
    expect(pause).toBe(true); // the site pauses its run on the broken page
    await expect(bar).toContainText("Naukri streak 0 / 30 · best 2");
    await expect(bar).toContainText("Stopped at a failure: Naukri did not confirm within 20 s.");

    await expect.poll(() => api.calls.reports.length, { timeout: 20000 }).toBe(3);
    const [first, , failure] = api.calls.reports;
    expect(first).toMatchObject({ provider: "naukri", outcome: "applied", streak: 1, best: 1, title: "React Developer" });
    expect(first.html).toBeUndefined(); // successes carry no HTML
    expect(failure).toMatchObject({ provider: "naukri", outcome: "failed", streak: 0, best: 2, title: "UI Developer", company: "Gamma" });
    expect(failure.extVersion).toMatch(/^\d+\.\d+\.\d+$/);
    // The form as it was: the chatbot drawer with the typed answer, without the sidebar.
    expect(failure.html).toContain("chatbot_DrawerContentWrapper");
    expect(failure.html).toContain('value="30 days"');
    expect(failure.html).not.toContain("cp-linkedin-copilot-panel");
    const log = failure.stepLog.map((s) => `${s.kind}: ${s.text}`).join("\n");
    expect(log).toContain('filled: Notice period = "30 days"');
    expect(log).toContain("you clicked: Save");
    expect(log).toContain("FAILED: UI Developer");
    expect(log).not.toContain("React Developer"); // each apply's log starts clean

    // Pre-checks: Big / Small problems listed (no job titles saved in this test = Big).
    await expect(bar).toContainText("Pre-checks:");
    await expect(bar).toContainText("Job titles to search");
    await expect(bar.locator("li.is-big")).toContainText("Job titles to search");
    await expect(bar.locator("li.is-small").filter({ hasText: "Current CTC" })).toHaveCount(1);
    await expect(bar.locator("li.is-ok").filter({ hasText: "Logged in to Naukri" })).toHaveCount(1);

    // The streak survives a reload.
    await page.reload();
    await expect(page.locator("#cp-tester-bar")).toContainText("Naukri streak 0 / 30 · best 2", { timeout: 20000 });
    const stored = await sw.evaluate(async () => (await chrome.storage.local.get("cpTesterStreak")).cpTesterStreak);
    expect(stored.naukri).toMatchObject({ streak: 0, best: 2 });

    // Re-test: the failed job goes back as the next one of the (paused) Naukri run, and the run resumes.
    const run2 = await contentWorld(page);
    await run2(`saveNaukriRun({ status: "paused", index: 3, queue: [{ jobId: "1", url: "https://www.naukri.com/job-listings-1", title: "React Developer" }, { jobId: "2", title: "Frontend Engineer", url: "https://www.naukri.com/job-listings-2" }, { jobId: "3", title: "UI Developer", url: "https://www.naukri.com/job-listings-3" }], results: [], feed: [], returnUrl: location.href })`);
    await page.locator("#cp-tester-bar [data-cp-tester='retest']").click();
    await expect
      .poll(async () => page.url().includes("job-listings-3") || (await run2(`(() => { const r = loadNaukriRun(); return r.status + ":" + r.queue[r.index]?.jobId; })()`)) === "running:3", { timeout: 15000 })
      .toBe(true);
    const retestFlag = await sw.evaluate(async () => (await chrome.storage.local.get("cpTesterRetest")).cpTesterRetest);
    expect(retestFlag).toMatchObject({ provider: "naukri", job: { jobId: "3" } });
  } finally {
    await context.close();
    api.server.close();
  }
});

test("Tester mode is off for normal users", async () => {
  test.setTimeout(90000);
  const api = await startApi({ tester: false });
  const { context } = await launch(api);
  try {
    const page = await context.newPage();
    await page.goto("https://www.naukri.com/react-developer-jobs");
    await expect(page.locator("#cp-linkedin-copilot-panel")).toBeVisible({ timeout: 20000 });
    const run = await contentWorld(page);
    expect(await run(`cpTesterNoteOutcome("failed", { title: "X" }, "boom")`)).toBe(false);
    await page.waitForTimeout(3000);
    await expect(page.locator("#cp-tester-bar")).toHaveCount(0);
    expect(api.calls.reports.length).toBe(0);
  } finally {
    await context.close();
    api.server.close();
  }
});
