// LinkedIn WhatsApp / Email outreach (ext 3.15.5): side panel by default with the "Open AutoApply CV" flag, the search
// box adding "hiring whatsapp", the "Send only to" filters, and every found contact queued for the HR Contacts pool
// (filtered-out posts too). LinkedIn is a mocked page; nothing is sent.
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
  ${post("7001", "Priya Sharma", "We are hiring a React Developer at Acme Tech. Remote. 2-4 years experience. Salary 10-12 LPA. WhatsApp your CV to 9876543210")}
  ${post("7002", "Rahul Verma", "Hiring React Developer for our Pune office (on-site, work from office). 3+ years. Call or WhatsApp 9123456780")}
  ${post("7003", "Neha Gupta", "We are hiring Node.js developer, remote. Share your resume at jobs.neha@example.org")}
</main></body></html>`;

async function launch(prefix) {
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
  const searches = [];
  await context.route("https://www.linkedin.com/**", (route) => {
    searches.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "text/html", body: feedHtml });
  });
  // No real portal: every site call fails fast (the pool queue keeps the contacts).
  await context.route(/autoapplycv|localhost:3000/, (route) => route.fulfill({ status: 503, body: "" }));
  return { context, sw, searches };
}

test("Outreach opens in the Chrome side panel: hidden in the page, flag shown, live copy in the panel", async () => {
  test.setTimeout(120000);
  const { context, sw } = await launch("cp-ow-sp-");
  const errors = [];
  try {
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=react#autoapply-module=whatsapp");
    await expect(page.locator("#li-wa-widget")).toBeAttached({ timeout: 20000 });
    await expect(page.locator("html")).toHaveClass(/cp-ow-remote/, { timeout: 10000 });
    // Not on screen in the page, the same flag as the jobs pages instead.
    const box = await page.locator("#li-wa-widget").boundingBox();
    expect(!box || box.x >= 1440 || box.x + box.width <= 0 || box.y >= 900 || box.y + box.height <= 0).toBe(true);
    await expect(page.locator("#cp-sidepanel-open")).toBeVisible();
    await expect(page.locator("#cp-sidepanel-hint")).toContainText("Click here to open AutoApply CV");

    const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: "https://www.linkedin.com/*" }))[0].id);
    const extensionId = new URL(sw.url()).host;
    const side = await context.newPage();
    side.on("pageerror", (e) => errors.push(`sidepanel: ${e}`));
    await side.goto(`chrome-extension://${extensionId}/src/sidepanel/sidepanel.html?tab=${tabId}`);
    const mirror = side.locator("#li-wa-widget");
    await expect(mirror).toBeVisible({ timeout: 15000 });
    await expect(mirror).toContainText("Find hiring posts");
    await expect(mirror).toContainText("Start auto-send");
    // Side panel open: the flag goes away.
    await expect(page.locator("#cp-sidepanel-open")).toHaveCount(0, { timeout: 10000 });

    // Typing in the side panel reaches the real box in the page, and the preview shows the full search.
    await side.locator("#widget-search-query").fill("developer");
    await expect(page.locator("#widget-search-query")).toHaveValue("developer", { timeout: 10000 });
    await expect(mirror.locator("[data-search-preview]")).toContainText("developer hiring whatsapp", { timeout: 10000 });
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("Search adds 'hiring whatsapp', filters skip on-site posts, every number goes to the HR Contacts queue", async () => {
  test.setTimeout(120000);
  const { context, sw, searches } = await launch("cp-ow-in-");
  const errors = [];
  try {
    await sw.evaluate(() => chrome.storage.local.set({ cpOwSidePanelMode: false, cpOwPostFilters: { workMode: "remote", myYears: "any", minLpa: "any", batch: "10" } }));
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=react#autoapply-module=whatsapp");
    const widget = page.locator("#li-wa-widget");
    await expect(widget).toBeVisible({ timeout: 20000 });
    await expect(page.locator("html")).toHaveClass(/cp-ow-inpage/);
    await expect(page.locator("#cp-sidepanel-open")).toHaveCount(0);
    await expect(page.locator("#wa-f-workMode")).toHaveValue("remote");

    // Scan the posts on screen without sending.
    await page.locator(".cp-ow.is-visible details.cp-ow-more > summary").click();
    await page.locator("#wa-start").click();
    await expect(widget).toContainText("Priya", { timeout: 15000 });
    // The remote post is a lead; the on-site one is skipped by the filter.
    await expect
      .poll(async () => ((await sw.evaluate(() => chrome.storage.local.get("waLeads"))).waLeads || []).some((l) => String(l.cleanPhone).includes("9876543210")), { timeout: 10000 })
      .toBe(true);
    await expect(page.locator(".cp-ow-skip-badge")).toContainText(/not remote/i);
    const leads = (await sw.evaluate(() => chrome.storage.local.get("waLeads"))).waLeads || [];
    expect(leads.some((l) => String(l.cleanPhone).includes("9123456780"))).toBe(false);
    await expect
      .poll(async () => ((await sw.evaluate(() => chrome.storage.local.get("waLeads"))).waLeads || []).find((l) => String(l.cleanPhone).includes("9876543210"))?.workMode, { timeout: 10000 })
      .toBe("remote");

    // Both numbers (the filtered one too) wait in the queue for /api/user/hr-contacts/collect, with the post details.
    await expect
      .poll(async () => ((await sw.evaluate(() => chrome.storage.local.get("cpPoolQueue"))).cpPoolQueue || []).map((q) => q.value).sort(), { timeout: 15000 })
      .toEqual(expect.arrayContaining([expect.stringContaining("9123456780"), expect.stringContaining("9876543210")]));
    const queue = (await sw.evaluate(() => chrome.storage.local.get("cpPoolQueue"))).cpPoolQueue;
    const rahul = queue.find((q) => q.value.includes("9123456780"));
    expect(rahul.kind).toBe("phone");
    expect(rahul.contact.postSnippet).toContain("Pune office");
    expect(rahul.contact.recruiterName).toContain("Rahul");

    // "developer" searches LinkedIn for "developer hiring whatsapp", newest first.
    await page.locator("#widget-search-query").fill("developer");
    await expect(widget.locator("[data-search-preview]")).toContainText("developer hiring whatsapp");
    await page.locator("#btn-exec-search").click();
    await expect.poll(() => searches.map((u) => decodeURIComponent(u)).find((u) => u.includes("keywords=developer")) || "", { timeout: 15000 }).toContain("keywords=developer hiring whatsapp");
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("Email outreach: search adds 'hiring email', the address is found and queued for HR Contacts", async () => {
  test.setTimeout(120000);
  const { context, sw, searches } = await launch("cp-ow-em-");
  const errors = [];
  try {
    await sw.evaluate(() => chrome.storage.local.set({ cpOwSidePanelMode: false, cpOwPostFilters: { workMode: "any", myYears: "any", minLpa: "any", batch: "10" } }));
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=node#autoapply-module=email");
    const widget = page.locator(".cp-ow.is-visible");
    await expect(widget).toBeVisible({ timeout: 20000 });
    await page.locator(".cp-ow.is-visible details.cp-ow-more > summary").click();
    await page.locator("#cp-email-start").click();
    await expect(widget).toContainText("jobs.neha@example.org", { timeout: 15000 });
    await expect
      .poll(async () => ((await sw.evaluate(() => chrome.storage.local.get("cpPoolQueue"))).cpPoolQueue || []).map((q) => q.value), { timeout: 15000 })
      .toContain("jobs.neha@example.org");

    await page.locator("#cp-email-query").fill("php developer");
    await page.locator("#cp-email-search").click();
    await expect.poll(() => searches.map((u) => decodeURIComponent(u)).find((u) => u.includes("keywords=php")) || "", { timeout: 15000 }).toContain("keywords=php developer hiring email");
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

// A user who never opened Auto Apply > Messages has no outreach keywords: the quick searches use their job titles.
test("Quick-search chips fall back to the Auto Apply job titles", async () => {
  test.setTimeout(90000);
  const { context, sw } = await launch("cp-ow-chips-");
  try {
    await sw.evaluate(() => chrome.storage.local.set({ cpOwSidePanelMode: false, waSettings: { targetKeywords: [] }, emailSettings: { targetKeywords: [] } }));
    await sw.evaluate(() => new Promise((r) => setTimeout(r, 3000))); // first-install defaults are written first
    await sw.evaluate(async () => {
      const { cpSettings } = await chrome.storage.local.get("cpSettings");
      await chrome.storage.local.set({ cpSettings: { ...(cpSettings || {}), searchTerms: ["PLC Programmer", "SCADA Engineer"] } });
    });
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=plc#autoapply-module=whatsapp");
    await expect(page.locator("#li-wa-chips .cp-ow-chip").first()).toHaveText("PLC Programmer", { timeout: 20000 });
    await expect(page.locator('#li-wa-chips .cp-ow-chip[data-q="SCADA Engineer hiring whatsapp"]')).toHaveCount(1);
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=plc#autoapply-module=email");
    await expect(page.locator('#cp-email-chips .cp-ow-chip[data-q="PLC Programmer hiring email"]')).toHaveCount(1, { timeout: 20000 });
    // Keywords saved in Messages win over the job titles.
    await sw.evaluate(() => chrome.storage.local.set({ waSettings: { targetKeywords: ["Automation Engineer"] } }));
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=plc#autoapply-module=whatsapp");
    await expect(page.locator("#li-wa-chips .cp-ow-chip").first()).toHaveText("Automation Engineer", { timeout: 20000 });
    await expect(page.locator("#li-wa-chips .cp-ow-chip")).toHaveCount(1);
  } finally {
    await context.close();
  }
});

test("Saved message: the user's own text (even with the name Parveen) is kept; no message stops sending up front", async () => {
  test.setTimeout(120000);
  const { context, sw } = await launch("cp-ow-msg-");
  try {
    // Only the old starter text (with its portfolio link) counts as "no message".
    const kept = await sw.evaluate(() => stripBuiltInOutreachText("wa", { messageTemplate: "Hi {name}, I'm Parveen, a React developer." }).messageTemplate);
    expect(kept).toContain("I'm Parveen");
    const oldStarter = await sw.evaluate(() => stripBuiltInOutreachText("email", { subjectTemplate: "Application for {job_title} - Parveen", messageTemplate: "See https://parveen-portfolio-xi.vercel.app/" }));
    expect(oldStarter.subjectTemplate).toBe("");
    expect(oldStarter.messageTemplate).toBe("");

    await sw.evaluate(() => new Promise((r) => setTimeout(r, 3000))); // first-install defaults are written first
    await sw.evaluate(() => chrome.storage.local.set({ cpOwSidePanelMode: false, waSettings: { messageTemplate: "", targetKeywords: [] } }));

    // No message: the background refuses with NO_TEMPLATE, so a batch stops instead of failing lead after lead.
    const extensionId = new URL(sw.url()).host;
    const extPage = await context.newPage();
    await extPage.goto(`chrome-extension://${extensionId}/src/sidepanel/sidepanel.html`);
    const res = await extPage.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: "DISPATCH_WHATSAPP_MESSAGE", payload: { phone: "9876543210", recruiterName: "Priya" } }, r)));
    expect(res.success).toBe(false);
    expect(res.reason).toBe("NO_TEMPLATE");

    // Auto mode does not start; the widget asks for a message in the dashboard.
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=react#autoapply-module=whatsapp");
    const widget = page.locator("#li-wa-widget");
    await expect(widget).toBeVisible({ timeout: 20000 });
    await expect(page.locator("#li-wa-note-slot")).toContainText("Write your WhatsApp message in your dashboard first", { timeout: 10000 });
    await page.locator("#btn-auto-mode").click();
    await expect(widget).toContainText("Sending is off until you save a message there", { timeout: 10000 });
    await expect(widget).not.toContainText("Auto mode on");

    // Saving a message (the dashboard sync writes waSettings) turns sending back on, name and all.
    await sw.evaluate(() => chrome.storage.local.set({ waSettings: { messageTemplate: "Hi {name}, I'm Parveen. Interested in {job_title}.", targetKeywords: [] } }));
    await expect(page.locator("#li-wa-note-slot")).toBeEmpty({ timeout: 10000 });
  } finally {
    await context.close();
  }
});

test("Email Auto mode starts its rounds, and 'resume at name@x.org' is one email (not a fake 'resume@name')", async () => {
  test.setTimeout(120000);
  const { context, sw } = await launch("cp-ow-eauto-");
  const errors = [];
  try {
    await sw.evaluate(() => new Promise((r) => setTimeout(r, 3000))); // first-install defaults are written first
    await sw.evaluate(() => chrome.storage.local.set({
      cpOwSidePanelMode: false,
      cpOwPostFilters: { workMode: "any", myYears: "any", minLpa: "any", batch: "5" },
      emailSettings: { subjectTemplate: "Application for {job_title}", messageTemplate: "Hello {name}", targetKeywords: [] },
    }));
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=node#autoapply-module=email");
    await expect(page.locator("#cp-email-auto")).toBeVisible({ timeout: 20000 });
    await page.locator("#cp-email-auto").click();
    // It used to crash right here (expandAllSeeMoreButtons was missing in the email script) and sit on "Working...".
    await expect(page.locator("body")).toContainText("Looking for emails", { timeout: 20000 });
    const emails = ((await sw.evaluate(() => chrome.storage.local.get("emailLeads"))).emailLeads || []).map((l) => l.email);
    expect(emails).toContain("jobs.neha@example.org");
    expect(emails.filter((e) => !e.endsWith("@example.org"))).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
