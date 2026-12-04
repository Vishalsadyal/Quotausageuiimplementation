// Export CSV in Email Outreach: a "#" in a job title cut the file off before the email column.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");

test("Email leads with # in the job title export with their email", async () => {
  test.setTimeout(90000);
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-csv-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    await sw.evaluate(() =>
      chrome.storage.local.set({
        cpSidePanelMode: false,
        emailLeads: ["madhvi@example.org", "hr@example.org"].map((email, i) => ({
          id: `l${i}`, urn: `u${i}`, email, recruiterName: "Hiring Manager", jobTitle: "#NodeJS #Java", company: "#1 Acme, Inc", matchedKeyword: "data engineer", status: "pending", postSnippet: "We are hiring #java\n₹10 LPA",
        })),
      })
    );
    await context.route("https://www.linkedin.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<html><body><main>Feed</main></body></html>" }));
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/feed/#autoapply-module=email");
    const button = page.locator("#cp-email-csv");
    await expect(button).toBeAttached({ timeout: 20000 });
    await page.waitForTimeout(1500);
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 10000 }), button.dispatchEvent("click")]);
    const csv = fs.readFileSync(await download.path(), "utf8");
    expect(download.suggestedFilename()).toMatch(/^linkedin_email_leads_\d+\.csv$/);
    expect(csv).toContain('"data engineer","#1 Acme, Inc","madhvi@example.org"');
    expect(csv).toContain("hr@example.org");
    expect(csv).toContain("₹10 LPA");

    // The email itself: no hashtags or "role role" where the job title goes. Gmail is not opened.
    const subjects = await sw.evaluate(async () => {
      const urls = [];
      const create = chrome.tabs.create;
      chrome.tabs.create = async ({ url }) => (urls.push(url), { id: 999999 });
      for (const jobTitle of ["#NodeJS #Java #DataEngineer #Freshe", "Job Role Role", "Data Analyst Role", "C# Developer"])
        await handleDispatchEmail({ lead: { email: "a@example.org", jobTitle, matchedKeyword: "Hiring Post" }, client: "gmail_web", subjectTemplate: "Application for {job_title}", messageTemplate: "Hi" });
      chrome.tabs.create = create;
      return urls.map((u) => new URL(u).searchParams.get("su"));
    });
    expect(subjects).toEqual(["Application for open position", "Application for open position", "Application for Data Analyst", "Application for C# Developer"]);
  } finally {
    await context.close();
  }
});
