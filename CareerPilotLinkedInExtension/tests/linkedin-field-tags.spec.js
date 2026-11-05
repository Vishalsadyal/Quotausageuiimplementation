// Field tags (src/linkedin/jobs/25b-field-tags.js): every Easy Apply question gets a plain-words tag
// (type, Required / Optional, filled / error), and the tags must not change what the extension reads
// from the form (labels, types, step signature), because they live in a shadow root outside the block.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const FIXTURE = fs.readFileSync(path.resolve(__dirname, "fixtures", "linkedin-sdui-textarea-questions.html"), "utf8");

test("LinkedIn field tags: one tag per question, form detection unchanged", async () => {
  test.setTimeout(120000);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-tags-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    await context.route("https://www.linkedin.com/jobs/view/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: FIXTURE })
    );
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/jobs/view/4483251449/");
    const cdp = await context.newCDPSession(page);
    const contexts = [];
    cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
    await cdp.send("Runtime.enable");
    await expect
      .poll(() => contexts.some((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name)), { timeout: 15000 })
      .toBe(true);
    const contextId = contexts.find((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name)).id;
    const run = async (expression) => {
      const r = await cdp.send("Runtime.evaluate", { expression, contextId, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const readForm = `(() => {
      const modal = document.querySelector("dialog");
      return JSON.stringify({
        states: collectQuestionBlocks(modal).map((b) => { const s = getQuestionBlockState(b); return [s.label, s.type, s.required, s.invalid, s.validationMessage]; }),
        signature: getModalSignature(modal),
        validation: getModalValidationMessage(modal),
      });
    })()`;

    // Tags are on by default: one per question, shown in plain words.
    await expect.poll(() => page.locator("[data-cp-field-tag]").count(), { timeout: 10000 }).toBe(4);
    const tagTexts = await page.$$eval("[data-cp-field-tag]", (els) => els.map((el) => el.shadowRoot?.textContent || ""));
    for (const text of tagTexts) expect(text).toContain("Long text");
    // Same required flags the form reader finds (linkedin-sdui-questions.spec.js): two required, two optional.
    expect(tagTexts.map((t) => (t.includes("Required") ? "Required" : t.includes("Optional") ? "Optional" : "?"))).toEqual([
      "Required",
      "Required",
      "Optional",
      "Optional",
    ]);
    expect(tagTexts[0]).toContain("Empty");
    // The tag text is invisible to the page's own text (shadow root) and sits outside the question block.
    expect(await page.$$eval("[data-cp-field-tag]", (els) => els.every((el) => el.textContent === ""))).toBe(true);
    const withTags = await run(readForm);

    // Same reading with the tags removed.
    await run("setFieldTagsEnabled(false)");
    expect(await page.locator("[data-cp-field-tag]").count()).toBe(0);
    const withoutTags = await run(readForm);
    expect(withTags).toEqual(withoutTags);

    // Turning them back on restores them; filling a field turns its tag to Filled.
    await run("setFieldTagsEnabled(true)");
    await expect.poll(() => page.locator("[data-cp-field-tag]").count(), { timeout: 5000 }).toBe(4);
    await page.locator("dialog textarea").first().fill("5 years");
    await expect
      .poll(() => page.$eval("[data-cp-field-tag]", (el) => el.shadowRoot?.textContent || ""), { timeout: 5000 })
      .toContain("Filled");
  } finally {
    await context.close();
  }
});
