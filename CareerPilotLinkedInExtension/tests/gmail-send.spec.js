// LinkedIn email outreach through Gmail (ext 3.15.7). Real Gmail closes its own compose tab right after it accepts
// the email, usually before content_gmail.js can report back. That used to leave every email "not sent" (Sent: 0)
// and Auto mode then retried them, emailing the same recruiters twice. LinkedIn and Gmail are mocked pages.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const post = (id, author, text) => `<div class="feed-shared-update-v2" data-urn="urn:li:activity:${id}"><div class="update-components-actor"><a href="https://www.linkedin.com/in/${id}/"><span class="update-components-actor__name"><span dir="ltr">${author}</span></span></a></div><div class="update-components-text"><span dir="ltr">${text}</span></div></div>`;
const feedHtml = `<!doctype html><html><body><main>
  ${post("7003", "Neha Gupta", "We are hiring Node.js developer, remote. Share your resume at jobs.neha@example.org")}
  ${post("7004", "Amit Rao", "Hiring Java developer, Bangalore. Mail hr@acme-example.org")}
</main></body></html>`;
// Compose form with a Send button; the compose never disappears, the tab is closed instead (like Gmail).
const gmailHtml = `<!doctype html><html><body><div role="textbox" contenteditable="true" aria-label="Message Body">hi</div>
  <div role="button" data-tooltip="Send (Ctrl-Enter)" style="width:60px;height:30px;background:blue">Send</div>
  <script>document.querySelector('[role=button]').addEventListener('click', () => { window.__sent = true; });</script></body></html>`;

test("Gmail closing its own tab after Send counts as sent, and nobody is emailed twice", async () => {
  test.setTimeout(180000);
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-gmail-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  const opened = [];
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    await context.route("https://www.linkedin.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: feedHtml }));
    await sw.evaluate(() => new Promise((r) => setTimeout(r, 3000))); // first-install defaults are written first
    // Portal: every charge / balance call succeeds.
    await sw.evaluate(() => {
      self.fetch = async () => new Response(JSON.stringify({ success: true, data: { spendable: 50, unlimited: false, sent: {}, charged: 1 } }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    await sw.evaluate(() => chrome.storage.local.set({
      cpOwSidePanelMode: false,
      cpOwPostFilters: { workMode: "any", myYears: "any", minLpa: "any", batch: "5" },
      emailSettings: { subjectTemplate: "Application for {job_title}", messageTemplate: "Hello {name}", targetKeywords: [], emailClient: "gmail_web" },
    }));

    const page = await context.newPage();
    // Tabs the extension opens skip context.route: load the mock compose page in them by hand, then close the
    // tab right after Send is pressed, the way Gmail does.
    context.on("page", async (p) => {
      if (p === page) return;
      try {
        await p.route(/mail\.google\.com/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: gmailHtml }));
        const email = await sw.evaluate(() => activeEmailOutreachTask && activeEmailOutreachTask.email);
        opened.push(email);
        await p.goto(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=x&body=y`);
        await p.waitForFunction(() => window.__sent === true, null, { timeout: 30000 });
        await p.waitForTimeout(300);
        await p.close();
      } catch {}
    });

    await page.goto("https://www.linkedin.com/search/results/content/?keywords=node#autoapply-module=email");
    await expect(page.locator("#cp-email-auto")).toBeVisible({ timeout: 20000 });
    await page.locator("#cp-email-auto").click();

    await expect
      .poll(async () => ((await sw.evaluate(() => chrome.storage.local.get("contactedEmails"))).contactedEmails || []).sort(), { timeout: 120000 })
      .toEqual(["hr@acme-example.org", "jobs.neha@example.org"]);
    await expect(page.locator("#cp-email-auto")).toContainText("2 sent", { timeout: 20000 });
    await page.waitForTimeout(8000); // no retry round after this
    expect(opened.sort()).toEqual(["hr@acme-example.org", "jobs.neha@example.org"]);
    await expect(page.locator("body")).not.toContainText("didn't go through");
  } finally {
    await context.close();
  }
});
