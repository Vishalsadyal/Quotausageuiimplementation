// Hard questions on LinkedIn's late-2026 Easy Apply form (errors are plain text like "Invalid input" under the
// field). Per question: ask the user; LinkedIn refuses -> ask again saying what it wants (a number); refused
// again -> one value of the right kind is tried; still refused -> the job is skipped with
// 'Could not resolve "<question>"'. "NP" is read as notice period.
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");

// One step with one required box; Review checks it like LinkedIn and shows the error under it.
function formHtml(question, accepts, error) {
  return `<!doctype html><html><head><title>Job | LinkedIn</title></head><body><h1>Engineer</h1>
  <dialog data-testid="dialog" aria-labelledby="dialog-header" open style="width:600px">
    <header id="dialog-header"><h2>Apply to Acme</h2></header>
    <div data-testid="dialog-content"><div data-sdui-screen="com.linkedin.sdui.flagshipnav.jobs.easyapply.EasyApply">
      <div id="step1">
        <p>Additional Questions</p>
        <div><div>
          <p>${question}*</p>
          <div><input id="q1" type="text" required aria-label="${question}" componentkey="easyApplyFieldFocus_ea_validation_p2_0_1" /></div>
          <p id="q1-err" hidden>${error}</p>
          <p>0/20</p>
        </div></div>
        <footer><button type="button" id="review">Review</button></footer>
      </div>
      <div id="step2" hidden><p>Review your application</p><footer><button type="button" id="submit">Submit application</button></footer></div>
    </div></div>
  </dialog>
  <script>
    // Like LinkedIn: the field is checked when it loses focus, and again on Review.
    const check = () => {
      const v = document.getElementById("q1").value.trim();
      const ok = (${accepts.toString()})(v);
      document.getElementById("q1-err").hidden = ok;
      return ok;
    };
    for (const type of ["blur", "focusout", "change"]) document.getElementById("q1").addEventListener(type, check);
    document.getElementById("review").addEventListener("click", () => {
      if (check()) { document.getElementById("step1").hidden = true; document.getElementById("step2").hidden = false; }
    });
  </script></body></html>`;
}

function startApi() {
  const asked = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url.startsWith("/api/ai/answer")) {
        asked.push(JSON.parse(body || "{}").question || "");
        return res.end(JSON.stringify({ success: true, data: { answer: "not a number", alternatives: ["still text"] } }));
      }
      res.end(JSON.stringify({ success: true, data: {} }));
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, asked, port: server.address().port })));
}

async function setup(html) {
  const api = await startApi();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-hard-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 30000 });
  await sw.evaluate(() => new Promise((r) => setTimeout(r, 2500)));
  await sw.evaluate(async (port) => {
    const { cpSettings } = await chrome.storage.local.get("cpSettings");
    await chrome.storage.local.set({
      cpSidePanelMode: false,
      cpSettings: { ...(cpSettings || {}), apiBaseUrl: `http://127.0.0.1:${port}/api`, dryRun: true, autoSubmit: false, pauseAtFailedQuestion: true, noticePeriodDays: "45" },
    });
    // eslint-disable-next-line no-undef
    portalOrigin = `http://127.0.0.1:${port}`;
  }, api.port);
  await context.route("https://www.linkedin.com/jobs/view/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: html }));
  const page = await context.newPage();
  await page.goto("https://www.linkedin.com/jobs/view/123/");
  await expect(page.locator("#cp-linkedin-copilot-panel")).toBeAttached({ timeout: 20000 });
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
  return { api, context, page, run };
}

/** Answer the panel's question card when it shows (returns the error the card showed before, if any). */
async function answerCard(page, value) {
  const input = page.locator("#cp-ask #cp-ask-input");
  await expect(input).toBeVisible({ timeout: 30000 });
  const text = await page.locator("#cp-ask").innerText();
  await input.fill(value);
  await page.locator("#cp-ask #cp-ask-submit").click();
  return text;
}

test("Hard number field: asked, asked again as a number, then a valid number is tried", async () => {
  test.setTimeout(180000);
  // Accepts 0-90 only, with LinkedIn's bare "Invalid input".
  const html = formHtml("How many days of notice do you have?", (v) => /^\d+$/.test(v) && Number(v) <= 90, "Invalid input");
  const { api, context, page, run } = await setup(html);
  try {
    // Error text without any class or role is found; a "0/20" counter is not an error.
    await page.evaluate(() => { document.getElementById("q1-err").hidden = false; });
    expect(await run(`getQuestionBlockValidationMessage(collectQuestionBlocks(getActiveModal())[0])`)).toBe("Invalid input");
    await page.evaluate(() => { document.getElementById("q1-err").hidden = true; });
    expect(await run(`getQuestionBlockValidationMessage(collectQuestionBlocks(getActiveModal())[0])`)).toBe("");

    // "NP" is notice period (answered from the profile, 45 days here); the box takes numbers only.
    expect(await run(`answerCommonQuestion("What is your official NP?", { noticePeriodDays: "45" })`)).toBe("45");
    expect(await run(`isNumberOnlyQuestion({ questionLabel: "What is your official NP?", fieldType: "text" })`)).toBe(true);

    // Clear the profile answer so the run has to ask; then run the form.
    await page.evaluate(() => { document.getElementById("q1").setAttribute("aria-label", "Days you need before joining (count)?"); });
    const result = run(`(async () => { isRunActive = async () => true; /* a run is going */ const { settings } = await getBootstrap(); settings.noticePeriodDays = ""; settings.screeningAnswers = {}; return processEasyApplyModal({ ...settings, dryRun: true }); })()`).catch((e) => ({ error: String(e) }));

    // 1st ask: "no" is refused in the card (number only), then 120 goes to the form and LinkedIn refuses it.
    await answerCard(page, "no");
    await expect(page.locator("#cp-ask")).toContainText("needs a number");
    await page.locator("#cp-ask #cp-ask-input").fill("120");
    await page.locator("#cp-ask #cp-ask-submit").click();
    // 2nd ask (after LinkedIn refused 120 on Review) says what it wants.
    await expect(page.locator("#cp-ask")).toContainText(/number only/i, { timeout: 60000 });
    await answerCard(page, "200");
    // Refused again: a valid number is tried by itself and the form reaches Submit.
    const out = await result;
    expect(out.reachedSubmit).toBe(true);
    const finalValue = await page.evaluate(() => document.getElementById("q1").value);
    expect(Number(finalValue)).toBeLessThanOrEqual(90);
  } finally {
    await context.close();
    api.server.close();
  }
});

test("A field LinkedIn refuses every answer for: the job is skipped and the question named", async () => {
  test.setTimeout(180000);
  const html = formHtml("Your employee code at the current company?", () => false, "Invalid input");
  const { api, context, page, run } = await setup(html);
  try {
    const result = run(`(async () => { isRunActive = async () => true; /* a run is going */ const { settings } = await getBootstrap(); settings.screeningAnswers = {}; return processEasyApplyModal({ ...settings, dryRun: true }); })()`).catch((e) => ({ error: String(e) }));
    await answerCard(page, "A123");
    // Asked again with LinkedIn's message (a text answer refused as "Invalid input" reads as "number only").
    await expect(page.locator("#cp-ask")).toContainText(/LinkedIn says: Invalid input\. (Try a different|This field takes a number)/i, { timeout: 60000 });
    await answerCard(page, "456");
    const out = await result;
    expect(out.skipped).toBe(true);
    expect(out.reason).toBe('Could not resolve "Your employee code at the current company?", so skipping this job');
    expect(await run(`describeCardOutcome("skipped", "UNRESOLVED_QUESTION", { reason: ${JSON.stringify('Could not resolve "Your employee code at the current company?", so skipping this job')} }).title`)).toBe("Question not resolved");
  } finally {
    await context.close();
    api.server.close();
  }
});

test("Numbered choices in the question: the option number goes in, never the notice period", async () => {
  test.setTimeout(150000);
  const question = "Current work mode: 1.Remote 2.Hybrid 3.Onsite 4.Not working 5.Serving NP?";
  const html = formHtml(question, (v) => /^[1-5]$/.test(v), "Invalid input");
  const { api, context, page, run } = await setup(html);
  try {
    // "Serving NP" is a choice here, not a notice-period question.
    expect(await run(`canonicalQuestionKey(${JSON.stringify(question)})`)).not.toBe("notice_period_days");
    expect(await run(`labelEnumeratedOptions(${JSON.stringify(question)}).map((o) => o.text)`)).toEqual(["Remote", "Hybrid", "Onsite", "Not working", "Serving NP"]);
    // A saved notice period (30) like on a real account must not be used; work mode "Remote" picks 1.
    const out = await run(`(async () => { isRunActive = async () => true; const { settings } = await getBootstrap(); return processEasyApplyModal({ ...settings, dryRun: true, onSite: ["Remote"], screeningAnswers: { notice_period_days: "30" } }); })()`).catch((e) => ({ error: String(e) }));
    expect(out.reachedSubmit).toBe(true);
    await expect(page.locator("#cp-ask #cp-ask-input")).toHaveCount(0);
    expect(await page.evaluate(() => document.getElementById("q1").value)).toBe("1");
  } finally {
    await context.close();
    api.server.close();
  }
});
