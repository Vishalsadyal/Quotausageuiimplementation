// Chrome side panel mode (src/sidepanel): the copilot runs off-screen in the page (which keeps its full
// width), the side panel shows a live copy, and clicks / typing in the side panel act on the real sidebar.
// The real side panel can't be opened from a test, so sidepanel.html?tab=<id> is opened in a normal tab.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const listHtml = `<!doctype html><html><head><title>React jobs</title></head><body><main><h1>React Developer jobs</h1></main></body></html>`;

test("Side panel mirrors the Naukri copilot and sends clicks and typing back", async () => {
  test.setTimeout(120000);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-sidepanel-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 15000 });
    const extensionId = new URL(sw.url()).host;
    await context.route("https://www.naukri.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: listHtml }));

    const page = await context.newPage();
    await page.goto("https://www.naukri.com/react-developer-jobs");
    await expect(page.locator("#cp-linkedin-copilot-panel")).toBeAttached({ timeout: 20000 });

    // Side panel mode: sidebar off-screen, page not pushed left, the page's own toggle hidden, "AutoApply" button shown.
    await expect(page.locator("html")).toHaveClass(/cp-remote-panel/, { timeout: 10000 });
    await expect(page.locator("#cp-linkedin-copilot-panel")).toBeHidden();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).marginRight)).toBe("0px");
    await expect(page.locator("#cp-sidepanel-open")).toBeVisible();
    await expect(page.locator("#cp-linkedin-copilot-toggle")).toBeHidden();

    const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: "https://www.naukri.com/*" }))[0].id);
    const side = await context.newPage();
    await side.goto(`chrome-extension://${extensionId}/src/sidepanel/sidepanel.html?tab=${tabId}`);
    const mirror = side.locator("#cp-linkedin-copilot-panel");
    await expect(mirror.locator("#cp-start")).toBeVisible({ timeout: 15000 });
    await expect(mirror.locator("#cp-tab-results")).toBeVisible();
    // Connected: the floating button goes away.
    await expect(page.locator("#cp-sidepanel-open")).toHaveCount(0, { timeout: 10000 });

    // A click in the side panel switches the real sidebar's tab, and the copy follows.
    await mirror.locator("#cp-tab-results").click();
    await expect(page.locator("#cp-linkedin-copilot-panel #cp-tab-results")).toHaveClass(/cp-active/, { timeout: 10000 });
    await expect(mirror.locator("#cp-tab-results")).toHaveClass(/cp-active/, { timeout: 10000 });

    // Typing in the side panel lands in the real field.
    await page.evaluate(() => {
      const field = document.createElement("input");
      field.id = "cp-test-field";
      document.getElementById("cp-linkedin-copilot-panel").appendChild(field);
    });
    await expect(mirror.locator("#cp-test-field")).toBeVisible({ timeout: 10000 });
    await mirror.locator("#cp-test-field").fill("30 days");
    await expect.poll(() => page.evaluate(() => document.getElementById("cp-test-field").value), { timeout: 10000 }).toBe("30 days");

    // "Show in the page instead": the sidebar comes back in the page.
    await sw.evaluate(() => chrome.storage.local.set({ cpSidePanelMode: false }));
    await expect(page.locator("html")).not.toHaveClass(/cp-remote-panel/, { timeout: 10000 });
    await expect(page.locator("#cp-linkedin-copilot-panel")).toBeVisible();
    await expect(page.locator("#cp-to-sidepanel")).toBeVisible();
  } finally {
    await context.close();
  }
});
