// "Max applicants" preference: jobs with more applicants than the user's limit are skipped on LinkedIn.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const pageFor = (applicants, classes) => `<!doctype html><html><head><title>Job | LinkedIn</title></head><body><main><div class="jobs-search__job-details">
<a href="https://www.linkedin.com/jobs/view/4400000001/"><h1>PHP Developer</h1></a><a href="/company/acme">Acme</a>
<div ${classes ? 'class="job-details-jobs-unified-top-card__primary-description-container"' : ""}><span>Pune, Maharashtra, India</span> · <span>2 days ago</span> · <span>${applicants}</span></div>
<button class="jobs-apply-button" aria-label="Easy Apply to PHP Developer at Acme">Easy Apply</button><h2>About the job</h2><div class="jobs-description__content">${"We need a PHP developer for web applications. ".repeat(20)}</div></div></main></body></html>`;

test("Jobs over the applicant limit are skipped", async () => {
  test.setTimeout(120000);
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-max-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    await sw.evaluate(() => new Promise((r) => setTimeout(r, 3000)));
    let html = "";
    await context.route("https://www.linkedin.com/jobs/**", (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }));
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    let contexts = [];
    cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
    cdp.on("Runtime.executionContextsCleared", () => (contexts = []));
    await cdp.send("Runtime.enable");
    const check = async (applicants, limit, classes) => {
      html = pageFor(applicants, classes);
      await sw.evaluate((maxApplicants) => saveSettings({ maxApplicants }), limit); // eslint-disable-line no-undef
      await page.goto("https://www.linkedin.com/jobs/view/4400000001/");
      const mine = () => contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name));
      await expect.poll(() => Boolean(mine()), { timeout: 15000 }).toBe(true);
      const r = await cdp.send("Runtime.evaluate", { contextId: mine().id, awaitPromise: true, returnByValue: true, expression: `(async () => { const { settings } = await getBootstrap(); const d = shouldSkipByDescription(getJobDescriptionText(), settings); return d.skip ? d.reasonCode + ": " + d.reason : ""; })()` });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
      return r.result.value;
    };
    for (const classes of [true, false]) {
      expect(await check("Over 100 applicants", 50, classes)).toBe("TOO_MANY_APPLICANTS: Over 100 applicants (your limit is 50)");
      expect(await check("Over 100 applicants", 0, classes)).toBe("");
      expect(await check("38 applicants", 50, classes)).toBe("");
    }
  } finally {
    await context.close();
  }
});
