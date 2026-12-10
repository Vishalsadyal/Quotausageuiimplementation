// "Scroll whole feed" in the WhatsApp / Email outreach tools must load more posts on both LinkedIn layouts:
// the page itself scrolls (classic), or the page is one screen tall and the feed scrolls inside a box.
// Fake LinkedIn: 5 posts at first, 5 more each time the feed is scrolled near its bottom (max 20).
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");

function feedHtml(innerBox) {
  return `<!doctype html><html><head><title>Search | LinkedIn</title><style>
    ${innerBox ? "html,body{height:100%;margin:0;overflow:hidden} #feed{height:100vh;overflow-y:auto}" : "body{margin:0}"}
    .feed-shared-update-v2{height:420px;border-bottom:1px solid #ddd}
  </style></head><body><main><div id="feed"></div></main>
  <script>
    const feed = document.getElementById("feed");
    let n = 0;
    window.__loads = 0;
    function addFive() {
      for (let i = 0; i < 5 && n < 20; i++) {
        n++;
        const id = 9000 + n;
        const d = document.createElement("div");
        d.className = "feed-shared-update-v2";
        d.setAttribute("data-urn", "urn:li:activity:" + id);
        d.innerHTML = '<div class="update-components-actor"><a href="https://www.linkedin.com/in/p' + id + '/"><span class="update-components-actor__name"><span dir="ltr">Recruiter ' + n + '</span></span></a></div>' +
          '<div class="update-components-text"><span dir="ltr">We are hiring a React Developer. Remote. Email jobs' + n + '@example.org or WhatsApp 98765432' + String(n).padStart(2, "0") + '</span></div>';
        feed.appendChild(d);
      }
      window.__loads++;
    }
    addFive();
    const scroller = ${innerBox ? "feed" : "document.scrollingElement"};
    (${innerBox ? "feed" : "window"}).addEventListener("scroll", () => {
      if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 600 && !window.__busy) {
        window.__busy = true;
        setTimeout(() => { addFive(); window.__busy = false; }, 400);
      }
    });
  </script></body></html>`;
}

async function launch(innerBox) {
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-ow-scroll-")), {
    channel: "chromium",
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
  await context.route("https://www.linkedin.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: feedHtml(innerBox) }));
  await context.route(/autoapplycv|localhost:3000/, (route) => route.fulfill({ status: 503, body: "" }));
  await sw.evaluate(() => chrome.storage.local.set({ cpOwSidePanelMode: false }));
  return { context, sw };
}

for (const innerBox of [false, true]) {
  const layout = innerBox ? "feed scrolls inside a box" : "page scrolls";
  test(`WhatsApp 'Scroll whole feed' loads every post (${layout})`, async () => {
    test.setTimeout(150000);
    const { context } = await launch(innerBox);
    try {
      const page = await context.newPage();
      await page.goto("https://www.linkedin.com/search/results/content/?keywords=react#autoapply-module=whatsapp");
      await expect(page.locator("#li-wa-widget")).toBeVisible({ timeout: 20000 });
      await page.locator(".cp-ow.is-visible details.cp-ow-more > summary").click();
      await page.locator("#btn-deep-scroll").click();
      await expect.poll(() => page.locator(".feed-shared-update-v2").count(), { timeout: 90000 }).toBe(20);
      const moved = await page.evaluate((inner) => (inner ? document.getElementById("feed").scrollTop : document.scrollingElement.scrollTop), innerBox);
      expect(moved).toBeGreaterThan(1000);
    } finally {
      await context.close();
    }
  });
}

test("Email 'Scroll whole feed' loads every post (feed scrolls inside a box)", async () => {
  test.setTimeout(150000);
  const { context } = await launch(true);
  try {
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/search/results/content/?keywords=react#autoapply-module=email");
    await expect(page.locator("#cp-email-scroll")).toBeAttached({ timeout: 20000 });
    await page.locator(".cp-ow.is-visible details.cp-ow-more > summary").click();
    await page.locator("#cp-email-scroll").click();
    await expect.poll(() => page.locator(".feed-shared-update-v2").count(), { timeout: 90000 }).toBe(20);
    expect(await page.evaluate(() => document.getElementById("feed").scrollTop)).toBeGreaterThan(1000);
  } finally {
    await context.close();
  }
});
