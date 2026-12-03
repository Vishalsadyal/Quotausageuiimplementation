// Work experience step with empty "To" month / year lists, and LinkedIn's "Save this application?" question in a
// plain <dialog> (late-2026 layout). Seen live 2026-12-03: the lists stayed empty and the question stayed on top.
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const months = ["Month", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const years = ["Year", 2026, 2025, 2024, 2023, 2022, 2021, 2020];
const list = (id, items) => `<div><select id="${id}" required>${items.map((t, i) => `<option value="${i ? t : ""}">${t}</option>`).join("")}</select></div>`;
const entry = (n, company) => `<div><div><label for="c${n}">Company</label><input id="c${n}" value="${company}"></div>
  <div><input type="checkbox" id="k${n}"><label for="k${n}">I currently work here</label></div>
  <p>From</p><div>${list(`fm${n}`, months)}${list(`fy${n}`, years)}</div><p>To</p><div>${list(`tm${n}`, months)}${list(`ty${n}`, years)}</div></div>`;
const PAGE = `<!doctype html><html><head><title>Job | LinkedIn</title></head><body><h1>Web Developer</h1>
<dialog id="form" open data-testid="dialog"><button aria-label="Dismiss">x</button><h2>Apply to Moksh Tech</h2>${entry(1, "Acme")}${entry(2, "Globex")}<button>Next</button></dialog>
<dialog id="save"><button aria-label="Dismiss" onclick="this.parentElement.close()">x</button><h2>Save this application?</h2><button onclick="document.title='discarded';this.parentElement.close()">Discard</button><button>Save</button></dialog></body></html>`;

test("LinkedIn dates are filled per company and the save question is handled", async () => {
  test.setTimeout(120000);
  const asked = [];
  const answers = { "Start month at Acme": "March", "Start year at Acme": "2021", "End month at Acme": "June", "End year at Acme": "2023", "End month at Globex": "Present (still there)" };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (!req.url.startsWith("/api/ai/answer")) return res.end(JSON.stringify({ success: true, data: {} }));
      const { question } = JSON.parse(body || "{}");
      asked.push(question);
      res.statusCode = answers[question] ? 200 : 502;
      res.end(JSON.stringify(answers[question] ? { success: true, data: { answer: answers[question] } } : { success: false }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-dates-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    await sw.evaluate(() => new Promise((r) => setTimeout(r, 3000)));
    await sw.evaluate(async (port) => {
      const { cpSettings } = await chrome.storage.local.get("cpSettings");
      await chrome.storage.local.set({ cpSettings: { ...(cpSettings || {}), apiBaseUrl: `http://127.0.0.1:${port}/api` } });
      // eslint-disable-next-line no-undef
      portalOrigin = `http://127.0.0.1:${port}`;
    }, server.address().port);
    await context.route("https://www.linkedin.com/jobs/view/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: PAGE }));
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/jobs/view/4497662459/");
    const cdp = await context.newCDPSession(page);
    const contexts = [];
    cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
    await cdp.send("Runtime.enable");
    const mine = () => contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name));
    await expect.poll(() => Boolean(mine()), { timeout: 15000 }).toBe(true);
    const run = async (expression) => {
      const r = await cdp.send("Runtime.evaluate", { expression, contextId: mine().id, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };

    await run(`(async () => { const { settings } = await getBootstrap(); const m = getActiveModal(); await fillDateDropdowns(m, settings); for (const b of collectQuestionBlocks(m)) await fillQuestionBlock(b, settings); })()`);
    const value = (id) => page.$eval(`#${id}`, (e) => (e.type === "checkbox" ? e.checked : e.value));
    console.log("asked:", JSON.stringify(asked));
    expect([await value("fm1"), await value("fy1"), await value("tm1"), await value("ty1")]).toEqual(["March", "2021", "June", "2023"]);
    expect(await value("k2")).toBe(true);
    expect(await value("fm2")).toBe(""); // unknown date: never made up

    // LinkedIn asks to save while the form is being filled: the question is closed, the form stays.
    await run(`window.__stop = keepFormOpenWhileFilling(); 1`);
    await page.evaluate(() => document.getElementById("save").showModal());
    await expect.poll(() => page.$eval("#save", (d) => d.open), { timeout: 4000 }).toBe(false);
    expect(await page.title()).not.toBe("discarded");
    await run(`window.__stop(); 1`);

    // The run gives up on this job: the question is answered with Discard instead of staying on screen.
    await page.evaluate(() => document.getElementById("save").showModal());
    await run(`dismissSaveApplicationPrompt()`);
    expect(await page.title()).toBe("discarded");
  } finally {
    await context.close();
    server.close();
  }
});
