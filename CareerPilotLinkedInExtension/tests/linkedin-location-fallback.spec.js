// "Location (city)" on Easy Apply is a suggestion box: what's typed only counts once a suggestion is picked.
// When LinkedIn shows no suggestion for the typed place, the extension tries shorter / other place names,
// and "India" as the last resort, instead of leaving the box empty and failing the step.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");

// Fake LinkedIn typeahead: suggestions load after 600ms and only for places in `known`.
function formHtml(known) {
  return `<!doctype html><html><head><title>Job | LinkedIn</title></head><body><h1>Engineer</h1>
  <dialog data-testid="dialog" aria-labelledby="dialog-header" open style="width:600px">
    <header id="dialog-header"><h2>Apply to Acme</h2></header>
    <div data-testid="dialog-content">
      <div class="fb-dash-form-element">
        <label for="loc">Location (city)</label>
        <input id="loc" type="text" role="combobox" aria-autocomplete="list" aria-controls="loc-list" required />
        <div id="loc-list" role="listbox"></div>
      </div>
    </div>
  </dialog>
  <script>
    const known = ${JSON.stringify(known)};
    const input = document.getElementById("loc");
    const list = document.getElementById("loc-list");
    window.__typed = [];
    let timer;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      list.innerHTML = "";
      const q = input.value.trim().toLowerCase();
      if (q) window.__typed.push(input.value);
      timer = setTimeout(() => {
        for (const k of known) {
          if (!q || !k.toLowerCase().startsWith(q)) continue;
          const o = document.createElement("div");
          o.setAttribute("role", "option");
          o.textContent = k;
          o.addEventListener("click", () => { input.value = k; list.innerHTML = ""; });
          list.appendChild(o);
        }
      }, 600);
    });
  </script></body></html>`;
}

async function setup(html) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-loc-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 30000 });
  await sw.evaluate(() => new Promise((r) => setTimeout(r, 2500)));
  await sw.evaluate(async () => {
    const { cpSettings } = await chrome.storage.local.get("cpSettings");
    await chrome.storage.local.set({ cpSidePanelMode: false, cpSettings: { ...(cpSettings || {}), apiBaseUrl: "http://127.0.0.1:9/api", dryRun: true } });
  });
  await context.route("https://www.linkedin.com/jobs/view/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: html }));
  const page = await context.newPage();
  await page.goto("https://www.linkedin.com/jobs/view/123/");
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
  return { context, page, run };
}

const fill = (answer, settings) =>
  `(async () => { const block = document.querySelector(".fb-dash-form-element"); return applyComboboxOption(block, "Location (city)", ${JSON.stringify(answer)}, ${JSON.stringify(settings)}); })()`;

test("Location attempts: answer, first part, profile city, state, country, India last (no repeats)", async () => {
  test.setTimeout(90000);
  const { context, run } = await setup(formHtml([]));
  try {
    expect(await run(`cpTypeaheadAttempts("Kharar, Punjab", "Location (city)", { currentCity: "Mohali", stateRegion: "Punjab", country: "India" })`))
      .toEqual(["Kharar, Punjab", "Kharar", "Mohali", "Punjab", "India"]);
    // Not a place question: only the answer itself.
    expect(await run(`cpTypeaheadAttempts("React", "Skills", {})`)).toEqual(["React"]);
  } finally {
    await context.close();
  }
});

test("Suggestions that load slowly are still picked (no early give-up)", async () => {
  test.setTimeout(90000);
  const { context, page, run } = await setup(formHtml(["Mohali, Punjab, India"]));
  try {
    expect(await run(fill("Mohali", { currentCity: "Mohali" }))).toBe(true);
    expect(await page.inputValue("#loc")).toBe("Mohali, Punjab, India");
  } finally {
    await context.close();
  }
});

test("No suggestion for the town: falls back to the profile city, and to India when nothing else works", async () => {
  test.setTimeout(120000);
  // Small town unknown to LinkedIn; profile city known.
  let s = await setup(formHtml(["Chandigarh, India", "India"]));
  try {
    expect(await s.run(fill("Kharar", { currentCity: "Chandigarh", stateRegion: "", country: "" }))).toBe(true);
    expect(await s.page.inputValue("#loc")).toBe("Chandigarh, India");
  } finally {
    await s.context.close();
  }
  // Nothing known except the country: India is the last resort.
  s = await setup(formHtml(["India"]));
  try {
    expect(await s.run(fill("Kharar, Punjab", { currentCity: "Kharar", stateRegion: "Punjab" }))).toBe(true);
    expect(await s.page.inputValue("#loc")).toBe("India");
    expect(await s.page.evaluate(() => window.__typed)).toEqual(["Kharar, Punjab", "Kharar", "Punjab", "India"]);
  } finally {
    await s.context.close();
  }
});
