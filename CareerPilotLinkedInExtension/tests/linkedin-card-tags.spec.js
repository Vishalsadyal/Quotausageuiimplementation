// Job card tags (11-card-tags.js): each skip says why in plain words, and clicks in the sidebar never reach
// LinkedIn's page listeners (its Easy Apply dialog closed with "Save this application?" on a sidebar click).
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const FIXTURE = fs.readFileSync(path.resolve(__dirname, "fixtures", "linkedin-jobs-search.html"), "utf8");

test("LinkedIn card tags explain skips; sidebar clicks stay in the sidebar", async () => {
  test.setTimeout(90000);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-tags-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 15000 });
    // In-page sidebar (this test clicks and drags it); side panel mode: sidepanel.spec.js.
    await sw.evaluate(() => chrome.storage.local.set({ cpSidePanelMode: false }));
    await context.route("https://www.linkedin.com/jobs/search/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: FIXTURE }));
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/jobs/search/?keywords=frontend");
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

    // Plain sentences from the reason codes + the run's reason text.
    const texts = await run(`[
      describeCardOutcome("skipped", "EXPERIENCE_TOO_HIGH", { reason: "Required experience 6 > allowed 4" }),
      describeCardOutcome("skipped", "BAD_WORD_TITLE", { reason: '"calling" found in the job title', matchedWord: "calling" }),
      describeCardOutcome("skipped", "KEYWORD_MISMATCH", { reason: 'Title "Sales Executive" does not match active keyword "Full Stack Developer" or related dictionary skills' }),
      describeCardOutcome("skipped", "BLACKLISTED_COMPANY", { reason: "Company blacklisted: acme staffing" }),
      describeCardOutcome("skipped", "PENDING_USER_INPUT", { reason: "Could not progress modal" }),
      describeCardOutcome("skipped", "Already Applied"),
      describeCardOutcome("applied", "Applied"),
    ]`);
    expect(texts[0]).toMatchObject({ tone: "skip", title: "Skipped: experience" });
    expect(texts[0].detail).toBe("This job needs 6+ years. Your experience is set to 4 years on the dashboard.");
    expect(texts[1].detail).toBe('The title has "calling", which is in your exclude words on the dashboard.');
    expect(texts[2].detail).toContain('your search "Full Stack Developer"');
    expect(texts[3].detail).toBe("acme staffing is on your blocked companies list.");
    expect(texts[4]).toMatchObject({ tone: "warn", title: "Needs your answer" });
    expect(texts[5]).toMatchObject({ tone: "applied", title: "Already applied" });
    expect(texts[6]).toMatchObject({ tone: "applied", title: "Applied" });

    // The tag on a card: title + reason, coloured by tone.
    await run(`markJobCardStatus(document.querySelector(".jobs-search-results__list-item"), "skipped", "EXPERIENCE_TOO_HIGH", { reason: "Required experience 6 > allowed 4" })`);
    const tag = page.locator(".jobs-search-results__list-item .cp-card-outcome-tag").first();
    await expect(tag).toHaveClass(/cp-tag-skip/);
    await expect(tag.locator(".cp-tag-title")).toHaveText("Skipped: experience");
    await expect(tag.locator(".cp-tag-detail")).toHaveText("This job needs 6+ years. Your experience is set to 4 years on the dashboard.");

    // LinkedIn's 2026 cards: logo | title | dismiss in one flex row. The tag goes on its own line below the
    // row; inside the row it squeezed the title into a one-letter column.
    await page.evaluate(() => {
      const li = document.querySelectorAll(".jobs-search-results__list-item")[1];
      const link = li.querySelector("a");
      const row = document.createElement("div");
      row.style.cssText = "display:flex;flex-direction:row;gap:8px;align-items:flex-start";
      const logo = document.createElement("div");
      logo.style.cssText = "width:48px;height:48px;background:#ddd;flex:none";
      const dismiss = document.createElement("button");
      dismiss.textContent = "x";
      li.prepend(row);
      row.append(logo, link, dismiss);
    });
    await run(`markJobCardStatus(document.querySelectorAll(".jobs-search-results__list-item")[1], "applied", "Applied")`);
    const rowCard = page.locator(".jobs-search-results__list-item").nth(1);
    const titleBox = await rowCard.locator("a").first().boundingBox();
    const tagBox = await rowCard.locator(".cp-card-outcome-tag").boundingBox();
    expect(titleBox.width).toBeGreaterThan(100);
    expect(tagBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height - 1); // below, not beside
    expect(tagBox.width).toBeGreaterThan(300);
    if (process.env.CP_SHOT) await rowCard.screenshot({ path: process.env.CP_SHOT.replace(/\.png$/, "-row.png") });

    if (process.env.CP_SHOT) await page.locator(".jobs-search-results__list-item").first().screenshot({ path: process.env.CP_SHOT });

    // A page listener (like LinkedIn's "click outside the dialog") never hears sidebar presses.
    await page.evaluate(() => {
      window.__outside = [];
      for (const type of ["pointerdown", "mousedown", "click", "focusin"]) document.addEventListener(type, (e) => window.__outside.push(type));
    });
    await page.evaluate(() => {
      const panel = document.getElementById("cp-linkedin-copilot-panel");
      panel.classList.remove("cp-sidebar-collapsed", "cp-hidden");
      const input = document.createElement("input");
      input.id = "cp-test-input";
      panel.prepend(input); // top: the panel is exactly the window height, its bottom edge is the window edge
    });
    // The sidebar slides in (0.3 s transform) after the collapsed class is removed: click once it is in place.
    await expect.poll(async () => (await page.locator("#cp-test-input").boundingBox())?.x ?? 9999, { timeout: 5000 }).toBeLessThan(1440 - 300);
    await page.locator("#cp-test-input").click({ force: true });
    expect(await page.evaluate(() => window.__outside)).toEqual([]);
    // Outside the sidebar the page still hears clicks.
    await page.locator("h1").click();
    expect(await page.evaluate(() => window.__outside.length)).toBeGreaterThan(0);

    // Drag the header to resize, release over the sidebar: moving the mouse afterwards must not resize.
    const head = page.locator("#cp-linkedin-copilot-panel .cp-head");
    const box = await head.boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 40, y);
    await page.mouse.down();
    await page.mouse.move(box.x - 60, y, { steps: 5 });
    await page.mouse.up();
    const widthAfterDrag = await page.evaluate(() => document.getElementById("cp-linkedin-copilot-panel").getBoundingClientRect().width);
    await page.mouse.move(box.x - 300, y + 100, { steps: 8 });
    await page.mouse.move(box.x + 200, y + 150, { steps: 8 });
    const widthLater = await page.evaluate(() => document.getElementById("cp-linkedin-copilot-panel").getBoundingClientRect().width);
    expect(widthLater).toBe(widthAfterDrag);
    // The clear-logs button does not start a resize either.
    await page.locator("#cp-clear-logs").click();
    await page.mouse.move(box.x - 250, y + 50, { steps: 8 });
    expect(await page.evaluate(() => document.getElementById("cp-linkedin-copilot-panel").getBoundingClientRect().width)).toBe(widthAfterDrag);
  } finally {
    await context.close();
  }
});
