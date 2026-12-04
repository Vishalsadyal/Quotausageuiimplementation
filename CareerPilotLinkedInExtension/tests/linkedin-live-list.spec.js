// The results list changes during a run (LinkedIn redraws cards and adds jobs): every job must still be visited once.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const card = (id, title) => `<div><div role="button" tabindex="0" componentkey="job-card-component-ref-${id}"><p>${title}</p><p>Company ${id}</p><p>Pune (On-site)</p><p>1 day ago</p><p>Easy Apply</p><button aria-label="Dismiss ${title} job">x</button></div></div>`;
// A page saved from LinkedIn can be tested too: CP_LIST_HTML=<file> npx playwright test linkedin-live-list
const saved = process.env.CP_LIST_HTML ? fs.readFileSync(process.env.CP_LIST_HTML, "utf8") : "";
const ids = [4400000001, 4400000002, 4400000003, 4400000004, 4400000005];
const LIST = saved || `<div data-testid="lazy-column">${ids.map((id, i) => card(id, i === 3 ? "Senior PHP Developer" : "PHP Developer")).join("")}</div>`;
const PAGE = `<!doctype html><html><head><title>Jobs | LinkedIn</title></head><body><main><div id="list" style="width:380px;height:600px;overflow-y:auto">${LIST}</div></main></body></html>`;

test("Jobs added or redrawn while the run works are not missed", async () => {
  test.setTimeout(150000);
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-list-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    await context.route("https://www.linkedin.com/jobs/**", (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: PAGE }));
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/jobs/search-results/?keywords=php");
    const cdp = await context.newCDPSession(page);
    const contexts = [];
    cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
    await cdp.send("Runtime.enable");
    const mine = () => contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name));
    await expect.poll(() => Boolean(mine()), { timeout: 15000 }).toBe(true);
    if (process.env.CP_SHOT) {
      await page.exposeFunction("cpShot", () => page.screenshot({ path: process.env.CP_SHOT, clip: { x: 0, y: 0, width: 420, height: 600 } }));
      await page.evaluate(() => window.addEventListener("cp-shot", () => window.cpShot()));
    }
    const r = await cdp.send("Runtime.evaluate", {
      contextId: mine().id,
      returnByValue: true,
      awaitPromise: true,
      expression: `(async () => {
        const list = document.getElementById("list");
        const start = collectJobCards().map(getJobKeyFromCard);
        const { settings } = await getBootstrap();
        const visited = [], dead = [], labels = [];
        const label = (c) => [...c.querySelectorAll(".cp-tag-title")].map((t) => t.textContent).join("+");
        settings.badWords = ["Senior"];
        let failedOnce = "";
        for await (const c of eachJobCard(settings, true)) {
          const key = getJobKeyFromCard(c);
          visited.push(key);
          highlightActiveJobCard(c, "Applying...");
          labels.push(collectJobCards().map(label));
          if (visited.length === 3) { window.dispatchEvent(new Event("cp-shot")); await new Promise((r) => setTimeout(r, 1500)); }
          if (!c.isConnected) dead.push(key);
          if (visited.length === 2) {
            failedOnce = key;
            shouldRetryJobLater(key); // did not load
            list.innerHTML = list.innerHTML; // LinkedIn redraws every card
            list.firstElementChild.insertAdjacentHTML("afterbegin", ${JSON.stringify(card(4499999991, "Added on top"))});
            continue;
          }
          if (visited.length === 4) list.firstElementChild.insertAdjacentHTML("beforeend", ${JSON.stringify(card(4499999992, "Added at the end"))});
          markJobSeen(key);
          if (visited.length !== 5) markJobCardStatus(c, "applied");
        }
        return { start, visited, dead, failedOnce, labels, end: collectJobCards().map(label) };
      })()`,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    const { start, visited, dead, failedOnce, labels, end } = r.result.value;
    console.log("cards at start:", start.length, "visited:", visited.length);
    expect(dead).toEqual([]);
    expect(new Set(visited)).toEqual(new Set([...start, "4499999991", "4499999992"]));
    expect(visited.filter((k) => k === failedOnce).length).toBe(2); // one more try at the end
    expect(visited.length).toBe(start.length + 3);
    // Every card always says where it stands; a job with no result ends as "Unknown".
    if (!saved) expect(labels[0]).toEqual(["", "Next", "To be applied", "Will be skipped", "To be applied"]);
    console.log("third job:", JSON.stringify(labels[2]), "end:", JSON.stringify(end));
    expect(end.filter((t) => t === "Unknown").length).toBe(1);
    expect(end.filter((t) => !["Unknown", "Applied", "Already applied"].includes(t))).toEqual([]);
  } finally {
    await context.close();
  }
});
