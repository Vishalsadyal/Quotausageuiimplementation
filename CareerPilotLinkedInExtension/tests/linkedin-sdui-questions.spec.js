// LinkedIn's late-2026 Easy Apply step (fixtures/linkedin-sdui-textarea-questions.html, from a tester-mode
// failure report): componentkey="easyApplyFieldFocus_..." is on each <textarea> itself. Every question must
// be found with its own label, required flag and type, and filled.
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const FIXTURE = fs.readFileSync(path.resolve(__dirname, "fixtures", "linkedin-sdui-textarea-questions.html"), "utf8");

function startApi() {
  const asked = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url.startsWith("/api/ai/answer")) {
        const question = String(JSON.parse(body || "{}").question || "");
        asked.push(question);
        return res.end(JSON.stringify({ success: true, data: { answer: `Answer for: ${question.slice(0, 40)}` } }));
      }
      res.end(JSON.stringify({ success: true, data: {} }));
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, asked, port: server.address().port })));
}

test("LinkedIn SDUI step: textarea questions found, labelled and filled", async () => {
  test.setTimeout(120000);
  const api = await startApi();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-sdui-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 15000 });
    await sw.evaluate(() => new Promise((resolve) => setTimeout(resolve, 3000)));
    await sw.evaluate(async (port) => {
      const { cpSettings } = await chrome.storage.local.get("cpSettings");
      await chrome.storage.local.set({ cpSettings: { ...(cpSettings || {}), apiBaseUrl: `http://127.0.0.1:${port}/api` } });
      // eslint-disable-next-line no-undef
      portalOrigin = `http://127.0.0.1:${port}`;
    }, api.port);
    await context.route("https://www.linkedin.com/jobs/view/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: FIXTURE }));

    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/jobs/view/4483251449/");
    const cdp = await context.newCDPSession(page);
    const contexts = [];
    cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
    await cdp.send("Runtime.enable");
    await expect.poll(() => contexts.some((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name)), { timeout: 15000 }).toBe(true);
    const contextId = contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name)).id;
    const run = async (expression) => {
      const r = await cdp.send("Runtime.evaluate", { expression, contextId, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };

    const states = await run(`collectQuestionBlocks(document.querySelector("dialog")).map((b) => { const s = getQuestionBlockState(b); return { label: s.label, type: s.type, required: s.required }; })`);
    expect(states.map((s) => s.type)).toEqual(["textarea", "textarea", "textarea", "textarea"]);
    expect(states[0].label).toMatch(/experience with 3PL/i);
    expect(states[1].label).toMatch(/B2B\s+E-commerce/i);
    expect(states[2].label).toMatch(/current CTC/i);
    expect(states[3].label).toMatch(/notice period/i);
    expect(states.map((s) => s.required)).toEqual([true, true, false, false]);

    // Written-answer questions vs numeric years questions.
    const kinds = await run('["Tell us about your experience with 3PL.", "Describe your B2B experience", "What is your total years of experience?", "How many years of experience do you have with React?", "Experience with React (years)"].map(isNarrativeQuestion)');
    expect(kinds).toEqual([true, true, false, false, false]);

    // Fill every block the way the run does (answers from the mocked dashboard AI).
    await run(`(async () => { const { settings } = await getBootstrap(); for (const b of collectQuestionBlocks(document.querySelector("dialog"))) await fillQuestionBlock(b, settings); })()`);
    const values = await page.$$eval("dialog textarea", (els) => els.map((e) => e.value));
    expect(values[0]).toBeTruthy();
    expect(values[1]).toBeTruthy();
    console.log("filled:", JSON.stringify(values), "asked AI:", JSON.stringify(api.asked));
  } finally {
    await context.close();
    api.server.close();
  }
});
