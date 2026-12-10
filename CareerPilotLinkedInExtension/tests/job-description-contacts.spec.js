// Recruiter emails / WhatsApp numbers written in a job description (LinkedIn, Naukri, Indeed) go to the HR Contacts
// pool queue (cpPoolQueue -> /api/user/hr-contacts/collect). A number only counts as a phone with a contact word
// before it, so job IDs, salaries and dates are never taken. Pages are mocked; nothing is sent anywhere.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");

const DESCRIPTION = `We are hiring a Full Stack Developer (Job ID 9876501234).
Salary 6000000 - 8000000 per year. Posted 2026-12-01. Requisition 7012345678.
Interested candidates can WhatsApp their CV on +91 98765 43210 or call 9123456780.
Send your resume to hr.team@acmetech.in. Apply on naukri: jobs@naukri.com. Questions: noreply@acmetech.in`;

async function launch() {
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-jd-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
  const html = `<!doctype html><html><head><title>Job</title></head><body><h1>Full Stack Developer</h1><div id="jobDescriptionText">${DESCRIPTION.replace(/\n/g, "<br>")}</div></body></html>`;
  for (const url of ["https://www.linkedin.com/jobs/**", "https://www.naukri.com/**", "https://in.indeed.com/**"]) {
    await context.route(url, (route) => route.fulfill({ status: 200, contentType: "text/html", body: html }));
  }
  await context.route(/autoapplycv|localhost:3000/, (route) => route.fulfill({ status: 503, body: "" }));
  return { context, sw };
}

/** Runs `expression` in the extension's content-script world of `page`. */
async function inExtension(context, page, expression) {
  const cdp = await context.newCDPSession(page);
  const contexts = [];
  cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
  await cdp.send("Runtime.enable");
  await expect.poll(() => contexts.some((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name)), { timeout: 15000 }).toBe(true);
  const contextId = contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name)).id;
  const r = await cdp.send("Runtime.evaluate", { expression, contextId, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

test("Finds the real recruiter contacts only (no job IDs, salaries, site or no-reply emails)", async () => {
  test.setTimeout(90000);
  const { context } = await launch();
  try {
    const page = await context.newPage();
    await page.goto("https://in.indeed.com/viewjob?jk=abc");
    const found = await inExtension(context, page, `cpJobContactsIn(${JSON.stringify(DESCRIPTION)})`);
    expect(found.emails).toEqual(["hr.team@acmetech.in"]);
    expect(found.phones.sort()).toEqual(["919123456780", "919876543210"]);
    // A bare number with no contact word is not taken.
    expect((await inExtension(context, page, `cpJobContactsIn("Openings: 9876543210 roles across India")`)).phones).toEqual([]);
  } finally {
    await context.close();
  }
});

for (const [site, url] of [
  ["LinkedIn", "https://www.linkedin.com/jobs/view/4000000001/"],
  ["Naukri", "https://www.naukri.com/job-listings-full-stack-developer-acme-1"],
  ["Indeed", "https://in.indeed.com/viewjob?jk=abc"],
]) {
  test(`${site} job page: contacts in the description go to the HR Contacts queue with the job link`, async () => {
    test.setTimeout(90000);
    const { context, sw } = await launch();
    try {
      const page = await context.newPage();
      await page.goto(url);
      await inExtension(context, page, `cpReportJobContacts(document.getElementById("jobDescriptionText").innerText, { jobTitle: "Full Stack Developer", company: "Acme Tech", url: ${JSON.stringify(url)} })`);
      await expect
        .poll(async () => ((await sw.evaluate(() => chrome.storage.local.get("cpPoolQueue"))).cpPoolQueue || []).map((q) => q.value).sort(), { timeout: 10000 })
        .toEqual(["919123456780", "919876543210", "hr.team@acmetech.in"]);
      const queue = (await sw.evaluate(() => chrome.storage.local.get("cpPoolQueue"))).cpPoolQueue;
      const email = queue.find((q) => q.kind === "email");
      expect(email.contact.jobTitle).toBe("Full Stack Developer");
      expect(email.contact.company).toBe("Acme Tech");
      expect(email.contact.postUrl).toBe(url);
      expect(email.contact.postSnippet).toContain("WhatsApp their CV");
    } finally {
      await context.close();
    }
  });
}
