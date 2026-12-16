// "Modal stuck loading": the Easy Apply form must be found next to open chats and pop-ups, when LinkedIn swaps the
// loading dialog, and after one more try when it does not load. Run against another copy with CP_EXT_PATH.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = process.env.CP_EXT_PATH || path.resolve(__dirname, "..");

// mode: chat | popup | swap | second-try | never
const html = (mode) => `<!doctype html><html><head><title>Job | LinkedIn</title></head><body>
  <main><div class="jobs-details"><div class="jobs-unified-top-card"><h1>Engineer</h1>
  <div class="jobs-s-apply"><button class="jobs-apply-button" aria-label="Easy Apply to Engineer at Acme">Easy Apply</button></div></div></div></main>
  ${mode === "chat" ? `<aside id="msg-overlay" class="msg-overlay-container"><div role="dialog" class="msg-overlay-conversation-bubble" aria-label="Messaging" style="width:300px;height:300px"><h2>Asha</h2><button>Close your conversation</button><div contenteditable="true">hi</div></div></aside>` : ""}
  ${mode === "popup" ? `<div role="dialog" aria-label="Some other tool" style="width:300px;height:100px"><h2>Another extension</h2><button>Settings</button></div>` : ""}
  <div id="root"></div>
  <script>
    const mode = ${JSON.stringify(mode)};
    window.clicks = 0;
    const shell = (body) => '<div role="dialog" class="form" style="width:600px;height:300px"><button aria-label="Dismiss">x</button>' + body + "</div>";
    const form = '<h2>Apply to Acme</h2><p>Review</p><button aria-label="Submit application">Submit application</button>';
    const spinner = '<div class="artdeco-loader" style="width:40px;height:40px">...</div>';
    const root = document.getElementById("root");
    root.addEventListener("click", (e) => { if (e.target.getAttribute("aria-label") === "Dismiss") root.innerHTML = ""; });
    document.querySelector(".jobs-apply-button").addEventListener("click", () => {
      window.clicks += 1;
      if (mode === "chat" || mode === "popup") { setTimeout(() => { root.innerHTML = shell(form); }, 2500); return; }
      root.innerHTML = shell(spinner);
      if (mode === "swap" || (mode === "second-try" && window.clicks > 1)) setTimeout(() => { root.innerHTML = shell(form); }, 2500);
    });
  </script></body></html>`;

async function applyOn(mode, repeat = 1) {
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-stuck-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 30000 }));
    await sw.evaluate(() => new Promise((r) => setTimeout(r, 2500)));
    await sw.evaluate(async () => {
      const { cpSettings } = await chrome.storage.local.get("cpSettings");
      await chrome.storage.local.set({ cpSidePanelMode: false, cpSettings: { ...(cpSettings || {}), apiBaseUrl: "http://127.0.0.1:9/api", dryRun: true } });
    });
    await context.route("https://www.linkedin.com/jobs/view/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: html(mode) }));
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/jobs/view/4123456789/");
    await expect(page.locator("#cp-linkedin-copilot-panel")).toBeAttached({ timeout: 20000 });
    const cdp = await context.newCDPSession(page);
    const contexts = [];
    cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
    await cdp.send("Runtime.enable");
    const mine = () => contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name));
    await expect.poll(() => Boolean(mine()), { timeout: 15000 }).toBe(true);
    // The same steps as the run cycle: clear leftovers, click, wait for the dialog, walk the form (dry run).
    const r = await cdp.send("Runtime.evaluate", {
      contextId: mine().id, returnByValue: true, awaitPromise: true,
      expression: `(async () => {
        isRunActive = async () => true;
        const sent = []; const real = sendMessage; sendMessage = async (m) => { sent.push(m.type); return m.type === "CP_PAUSE" ? { ok: true } : real(m); };
        const settings = { dryRun: true, screeningAnswers: {} };
        let result;
        for (let i = 0; i < ${repeat}; i += 1) {
          await clearLeftoverDialogs(settings);
          document.querySelector(".jobs-apply-button").click();
          const modal = await waitForModalOpen(6000);
          result = modal ? await processEasyApplyModal(settings) : { reason: "MODAL_NOT_FOUND" };
        }
        return { reached: Boolean(result.reachedSubmit), reason: result.reason || "", paused: sent.filter((t) => t === "CP_PAUSE").length };
      })()`,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    const out = { ...r.result.value, clicks: await page.evaluate(() => window.clicks) };
    console.log("RESULT", mode, JSON.stringify(out));
    return out;
  } finally {
    await context.close();
  }
}

for (const [mode, name] of [["chat", "an open LinkedIn chat"], ["popup", "another extension's window"], ["swap", "the loading dialog being replaced"]]) {
  test(`form is found with ${name}`, async () => {
    test.setTimeout(90000);
    expect(await applyOn(mode)).toEqual({ reached: true, reason: "", paused: 0, clicks: 1 });
  });
}

test("form that does not load is opened once more", async () => {
  test.setTimeout(120000);
  expect(await applyOn("second-try")).toEqual({ reached: true, reason: "", paused: 0, clicks: 2 });
});

test("form that never loads: skipped with details, run paused after 5 in a row", async () => {
  test.setTimeout(400000);
  const r = await applyOn("never", 5);
  expect(r.reached).toBe(false);
  expect(r.reason).toContain("Modal stuck loading (spinner timeout): ");
  expect(r.reason).toContain("spinner");
  expect(r).toMatchObject({ paused: 1, clicks: 10 });
});
