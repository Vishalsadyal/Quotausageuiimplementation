// Upwork Proposal Copilot (src/upwork) on mocked Upwork pages and a mocked dashboard API:
// watcher captures + scores new jobs, reads the job page activity, drafts the cover letter (client's hidden
// "start with" instruction followed), fills the apply form, never submits by itself, and logs the proposal
// once the user clicks Submit.
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const GOOD = "~021234567890abcdef";
const SCAM = "~029876543210fedcba";
const OLD = "~025555555555aaaaaa";

const tile = (id, title, posted, extra) => `
  <article data-test="JobTile">
    <small data-test="job-pubilshed-date"><span>Posted</span> <span>${posted}</span></small>
    <h2><a data-test="job-tile-title-link" href="/jobs/${title.replace(/\W+/g, "-")}_${id}/?referrer_url_path=/nx/search/jobs">${title}</a></h2>
    ${extra}
  </article>`;

const searchHtml = `<!doctype html><html><head><title>Upwork search</title></head><body><section data-test="JobsList">
  ${tile(GOOD, "Shopify store speed fix and Liquid theme cleanup", "3 minutes ago", `
    <ul><li data-test="job-type-label">Hourly: $25 - $45</li><li>Intermediate</li></ul>
    <div data-test="UpCLineClamp JobDescription"><p>Our Shopify store is slow. Clean up the Liquid theme and fix Core Web Vitals.</p></div>
    <div><span data-test="token">Shopify</span><span data-test="token">Liquid</span></div>
    <ul><li>Payment verified</li><li>$12K+ spent</li><li data-test="location">United States</li></ul>
    <div>Proposals: Less than 5</div>`)}
  ${tile(SCAM, "Shopify helper needed urgently", "5 minutes ago", `
    <div data-test="UpCLineClamp JobDescription"><p>Shopify work. Contact me on Telegram, payment outside Upwork.</p></div>
    <ul><li>Payment verified</li><li>$0 spent</li></ul><div>Proposals: Less than 5</div>`)}
  ${tile(OLD, "Shopify app review", "3 hours ago", `<div><p>Shopify app.</p></div><ul><li>Payment verified</li></ul>`)}
</section></body></html>`;

function jobHtml() {
  const viewed = new Date(Date.now() - 2 * 60000).toISOString();
  return `<!doctype html><html><head><title>Job</title>
    <script>window.__NUXT__={"buyer":{"createdOn":"2015-08-14T00:00:00Z","stats":{"totalHired":450,"totalInvitedToInterview":104}},"job":{"clientActivity":{"lastBuyerActivity":"${viewed}","invitationsSent":0,"unansweredInvites":0},"connectPrice":16}}</script>
  </head><body>
    <h1>Shopify store speed fix and Liquid theme cleanup</h1>
    <div>Posted 3 minutes ago</div><div>Worldwide</div><div>Needs to hire 2 Freelancers</div>
    <div data-test="Description">Our Shopify store is slow. Clean up the Liquid theme and fix Core Web Vitals. To show you read this, start your proposal with the word "Banana".</div>
    <section><h5>Activity on this job</h5><ul><li>Proposals: Less than 5</li><li>Last viewed by client: 2 minutes ago</li><li>Interviewing: 1</li><li>Invites sent: 0</li><li>Unanswered invites: 0</li></ul><div>Upgrade your membership to see the bid range</div></section>
    <div>Send a proposal for: 16 Connects</div>
    <section><h5>About the client</h5><div>Payment method verified</div><div>884 jobs posted</div><div>72% hire rate, 21 open jobs</div><div>$12K total spent</div><div>450 hires, 47 active</div><div>$35 /hr avg hourly rate paid</div><div>Member since Aug 14, 2015</div></section>
  </body></html>`;
}

const applyHtml = `<!doctype html><html><head><title>Submit a proposal</title></head><body>
  <h1>Submit a proposal</h1><div>This proposal requires 16 Connects</div>
  <label id="cover_letter_label" for="cl">Cover Letter</label><textarea id="cl" aria-labelledby="cover_letter_label"></textarea>
  <div><label for="q1">Describe your recent experience with similar projects</label><textarea id="q1"></textarea></div>
  <button id="send" type="button" onclick="setTimeout(function(){location.href='/nx/proposals/submitted'},300)">Send for 16 Connects</button>
</body></html>`;

function startApi({ plan = "connect" } = {}) {
  const calls = { proposal: 0, answer: 0, imports: [] };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url.startsWith("/api/ai/upwork-proposal")) {
        calls.proposal += 1;
        return res.end(JSON.stringify({ success: true, data: { coverLetter: "Your Shopify store is slow because the Liquid theme loads everything up front.\n\nI fixed the same for two Shopify stores last year.\n\nWhich pages matter most to you?", fit: { score: 8, why: "Strong Shopify + Liquid match", matched: ["Shopify", "Liquid"], missing: [] } } }));
      }
      if (req.url.startsWith("/api/ai/answer")) {
        calls.answer += 1;
        return res.end(JSON.stringify({ success: true, data: { answer: "I recently sped up two Shopify stores by rewriting their Liquid themes." } }));
      }
      if (req.url.startsWith("/api/user/quota")) {
        return res.end(JSON.stringify({ success: true, data: { plan, unlimited: plan !== "free", spendable: 3 } }));
      }
      if (req.url.startsWith("/api/extension/import")) {
        calls.imports.push(body);
        return res.end(JSON.stringify({ success: true, data: {} }));
      }
      res.end(JSON.stringify({ success: true, data: {} }));
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, calls, port: server.address().port })));
}

test("Upwork copilot: watch, score, draft, fill, log on user submit", async () => {
  test.setTimeout(150000);
  const api = await startApi();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-upwork-test-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });

  try {
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 15000 });

    // Let the extension's first-install setup finish writing its defaults before ours go in.
    await sw.evaluate(() => new Promise((resolve) => setTimeout(resolve, 3000)));
    await sw.evaluate(async (port) => {
      await chrome.storage.local.set({
        cpSettings: {
          apiBaseUrl: `http://127.0.0.1:${port}/api`,
          upworkKeywords: ["shopify", "liquid"],
          skills: ["Shopify", "Liquid", "JavaScript"],
          badWords: ["wordpress"],
          searchTerms: ["Shopify Developer"],
        },
        cpSidePanelMode: false,
        cpUpworkPrefs: { minScore: 50, quietStart: 0, quietEnd: 0, whatsappAlerts: false },
      });
      // The mocked dashboard first, so nothing goes to the live site.
      // eslint-disable-next-line no-undef
      portalOrigin = `http://127.0.0.1:${port}`;
    }, api.port);

    const fulfill = (body) => (route) => route.fulfill({ status: 200, contentType: "text/html", body: typeof body === "function" ? body() : body });
    await context.route("https://www.upwork.com/nx/search/jobs/**", fulfill(searchHtml));
    await context.route(`https://www.upwork.com/jobs/**`, fulfill(jobHtml));
    await context.route("https://www.upwork.com/ab/proposals/job/**", fulfill(applyHtml));
    await context.route("https://www.upwork.com/nx/proposals/submitted", fulfill("<html><body>Your proposal was submitted.</body></html>"));

    const page = await context.newPage();
    await page.goto("https://www.upwork.com/nx/search/jobs/?q=shopify&sort=recency#autoapply-module=upwork");
    await expect(page.locator("#cp-linkedin-copilot-panel")).toBeVisible();
    await page.locator('#cp-start').click();
    await expect.poll(async () => (await sw.evaluate(async () => (await chrome.storage.local.get("cpUpworkState")).cpUpworkState?.watching)) || false, { timeout: 15000 }).toBe(true);

    // Captured + scored; job page read (3-8 s pacing); good job enters a lane with a draft.
    const readState = () => sw.evaluate(async () => (await chrome.storage.local.get("cpUpworkState")).cpUpworkState);
    await expect
      .poll(async () => {
        const s = await readState();
        const j = s?.jobs?.[GOOD];
        return j?.draft?.coverLetter ? j.lane : `no draft: ${JSON.stringify({ lane: j?.lane, decision: j?.decision, draft: j?.draft, jobs: Object.keys(s?.jobs || {}).length, owner: s?.ownerId, watching: s?.watching, last: s?.lastCheckAt, calls: api.calls.proposal })}`;
      }, { timeout: 60000 })
      .toMatch(/^(fast|watch)$/);

    const state = await readState();
    const good = state.jobs[GOOD];
    expect(good.activity.lastViewedMin).toBeLessThan(5);
    // The visible box wins over client-wide page data (104 interviews, 450 hires, member since 2015).
    expect(good.activity.interviewing).toBe(1);
    expect(good.activity.hires).toBe(0);
    expect(good.activity.positions).toBe(2);
    expect(Date.now() - good.postedAt).toBeLessThan(10 * 60000);
    expect(good.connects).toBe(16);
    expect(good.hireRate).toBe(72);
    expect(good.instructions.length).toBe(1);
    expect(good.draft.coverLetter.startsWith("Banana")).toBe(true); // client's hidden test followed
    expect(good.reasons.map((r) => r.text).join(" ")).toContain("Viewed");
    expect(state.jobs[SCAM].lane).toBe("dropped");
    expect(state.jobs[SCAM].decision).toMatch(/Scam/);
    expect(state.jobs[OLD]).toBeUndefined(); // posted 3 h ago: outside the watch window
    expect(state.seen[OLD]).toBeTruthy();
    // Every job is watched for 15 minutes before Ready, so it shows under Watching with its checklist.
    await page.locator('#cp-linkedin-copilot-panel [data-tab="watch"]').click();
    await expect(page.locator("#cp-linkedin-copilot-panel")).toContainText("Shopify store speed fix");
    await expect(page.locator("#cp-linkedin-copilot-panel")).toContainText("Payment verified");
    expect(good.lane).toBe("watch");
    // Labels on Upwork's own job cards.
    await expect(page.locator(".cpuw-tile-flag").first()).toContainText("AutoApply · Watching");
    await expect(page.locator(".cpuw-tile-flag.cpuw-flag-skip").first()).toContainText("Skipped");

    // Apply page: empty fields filled from the draft and the answer API; nothing submitted by the copilot.
    const apply = await context.newPage();
    await apply.goto(`https://www.upwork.com/ab/proposals/job/${GOOD}/apply/`);
    await expect.poll(() => apply.locator("#cl").inputValue(), { timeout: 30000 }).toContain("Banana");
    await expect.poll(() => apply.locator("#q1").inputValue(), { timeout: 30000 }).toContain("Shopify");
    await expect(apply.locator("#cp-linkedin-copilot-panel")).toContainText("Client instruction followed");
    await expect(apply.locator("#cp-linkedin-copilot-panel")).toContainText("16 Connects");
    expect(apply.url()).toContain("/apply/");

    // The user clicks Submit: logged as an Upwork proposal.
    await apply.locator("#send").click();
    await expect
      .poll(async () => (await readState())?.jobs?.[GOOD]?.lane, { timeout: 30000 })
      .toBe("applied");
    // Run history (or the portal import it was flushed to) holds the Upwork proposal.
    await expect
      .poll(async () => {
        const stored = await sw.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)).includes('"provider":"upwork"'));
        return stored || api.calls.imports.some((body) => body.includes('"provider":"upwork"'));
      }, { timeout: 15000 })
      .toBe(true);
    expect((await readState()).connects.n).toBe(16);
  } finally {
    await context.close();
    api.server.close();
  }
});

// Pro Connect feature: a Free-plan user can't start the watcher.
test("Upwork copilot is locked without Pro Connect", async () => {
  test.setTimeout(90000);
  const api = await startApi({ plan: "free" });
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-upwork-lock-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 15000 });
    await sw.evaluate(() => new Promise((resolve) => setTimeout(resolve, 3000)));
    await sw.evaluate(async (port) => {
      await chrome.storage.local.set({
        cpSettings: { apiBaseUrl: `http://127.0.0.1:${port}/api`, upworkKeywords: ["shopify"] },
        cpSidePanelMode: false,
        cpUpworkPrefs: { quietStart: 0, quietEnd: 0 },
      });
      // eslint-disable-next-line no-undef
      portalOrigin = `http://127.0.0.1:${port}`;
    }, api.port);
    await context.route("https://www.upwork.com/nx/search/jobs/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: searchHtml }));
    const page = await context.newPage();
    await page.goto("https://www.upwork.com/nx/search/jobs/?sort=recency#autoapply-module=upwork");
    await page.locator("#cp-start").click();
    await expect(page.locator("#cp-linkedin-copilot-panel")).toContainText("part of Pro Connect", { timeout: 20000 });
    const watching = await sw.evaluate(async () => (await chrome.storage.local.get("cpUpworkState")).cpUpworkState?.watching || false);
    expect(watching).toBe(false);
  } finally {
    await context.close();
    api.server.close();
  }
});
