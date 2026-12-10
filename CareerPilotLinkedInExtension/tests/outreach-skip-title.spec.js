// "Skip posts that mention" for WhatsApp outreach: the user's own words are checked in the job title only.
// A Full Stack Developer post whose description mentions "sales" is still a lead; a "Sales Executive" post is
// skipped; job-seeker phrases ("open to work") still look at the whole post. LinkedIn is mocked; nothing is sent.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");

const post = (id, author, text) => `
  <div class="feed-shared-update-v2" data-urn="urn:li:activity:${id}">
    <div class="update-components-actor"><a href="https://www.linkedin.com/in/${id}/"><span class="update-components-actor__name"><span dir="ltr">${author}</span></span></a></div>
    <div class="update-components-text"><span dir="ltr">${text}</span></div>
  </div>`;

const feedHtml = `<!doctype html><html><head><title>Search | LinkedIn</title></head><body><main>
  ${post("8001", "Priya Sharma", "We are hiring!<br>Position: Full Stack Developer<br>You will work closely with our sales and marketing teams. Remote. WhatsApp your CV to 9876543210")}
  ${post("8002", "Rahul Verma", "We are hiring!<br>Position: Sales Executive<br>Great developer tools company. WhatsApp 9123456780")}
  ${post("8003", "Amit Kumar", "Open to work as a Full Stack Developer, hiring managers please reach me on 9988776655")}
</main></body></html>`;

test("Skip words: title only for your words, whole post for job-seeker phrases", async () => {
  test.setTimeout(120000);
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-ow-skip-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    await context.route("https://www.linkedin.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: feedHtml }));
    await context.route(/autoapplycv|localhost:3000/, (route) => route.fulfill({ status: 503, body: "" }));
    await sw.evaluate(() =>
      chrome.storage.local.set({
        cpOwSidePanelMode: false,
        waSettings: { ignoreKeywords: ["open to work", "sales"], matchAllHiringPosts: true, filterJobSeekers: false },
      })
    );
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=developer#autoapply-module=whatsapp");
    await expect(page.locator("#li-wa-widget")).toBeVisible({ timeout: 20000 });
    await page.locator(".cp-ow.is-visible details.cp-ow-more > summary").click();
    await page.locator("#wa-start").click();

    const leads = async () => ((await sw.evaluate(() => chrome.storage.local.get("waLeads"))).waLeads || []).map((l) => String(l.cleanPhone));
    // "sales" only in the description: still a lead.
    await expect.poll(async () => (await leads()).some((p) => p.includes("9876543210")), { timeout: 15000 }).toBe(true);
    // "Sales Executive" title: skipped, and the badge says it was the title.
    await expect(page.locator('[data-urn="urn:li:activity:8002"] .cp-ow-skip-badge')).toContainText('ignored keyword "sales" in the title');
    // Job-seeker phrase anywhere in the post: skipped.
    await expect(page.locator('[data-urn="urn:li:activity:8003"] .cp-ow-skip-badge')).toContainText('ignored keyword "open to work"');
    const found = await leads();
    expect(found.some((p) => p.includes("9123456780"))).toBe(false);
    expect(found.some((p) => p.includes("9988776655"))).toBe(false);
  } finally {
    await context.close();
  }
});
