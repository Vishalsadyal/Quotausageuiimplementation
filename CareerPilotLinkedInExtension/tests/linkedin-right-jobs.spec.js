// A LinkedIn run applies only to jobs that fit the user's job titles, and never to LinkedIn's own "jobs" search.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
const card = (id, title) => `<div><div role="button" tabindex="0" componentkey="job-card-component-ref-${id}"><p>${title}</p><p>Company ${id}</p><p>Pune (On-site)</p><p>1 day ago</p><p>Easy Apply</p><button aria-label="Dismiss ${title} job">x</button></div></div>`;
const TITLES = ["Sales Operations Manager", "Medical Sales Representative", "Key Account Manager", "Full Stack Developer"];
const PAGE = `<!doctype html><html><head><title>Jobs | LinkedIn</title></head><body><main><div style="width:380px;height:600px;overflow-y:auto"><div data-testid="lazy-column">${TITLES.map((t, i) => card(4400000001 + i, t)).join("")}</div></div></main></body></html>`;

/** Opens LinkedIn's "jobs" search with the extension; the dashboard answers with `saved` (null = signed out). */
async function withLinkedIn(saved, run) {
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-right-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    await context.route("https://www.linkedin.com/jobs/**", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: PAGE }));
    const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
    await worker.evaluate((answers) => {
      globalThis.__calls = [];
      globalThis.fetch = async (url) => {
        globalThis.__calls.push(String(url));
        const ok = answers && String(url).includes("/api/user/screening/answers");
        const data = { answers: Object.entries(answers || {}).map(([questionKey, answer]) => ({ questionKey, questionLabel: questionKey, answer })) };
        return new Response(JSON.stringify(ok ? { success: true, data } : { success: false, message: "Unauthorized" }), { status: ok ? 200 : 401 });
      };
    }, saved);
    const page = await context.newPage();
    await page.goto("https://www.linkedin.com/jobs/search/?keywords=jobs&f_AL=true");
    const cdp = await context.newCDPSession(page);
    const contexts = [];
    cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
    await cdp.send("Runtime.enable");
    const mine = () => contexts.filter((c) => c.auxData?.type === "isolated" && /AutoApply/.test(c.name)).pop();
    await expect.poll(() => Boolean(mine()), { timeout: 15000 }).toBe(true);
    const evaluate = async (expression) => {
      const r = await cdp.send("Runtime.evaluate", { contextId: mine().id, returnByValue: true, awaitPromise: true, expression });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
      return r.result.value;
    };
    await run({ page, worker, evaluate });
  } finally {
    await context.close();
  }
}

const applied = `collectJobCards().filter((c) => !shouldSkipByRules(c, s).skip).map((c) => extractCardMeta(c).titleRaw)`;

test("a fresh install fetches the job titles and takes only jobs that fit them", async () => {
  test.setTimeout(90000);
  const saved = { cp_pref_search_terms: "Sales Operations Manager, Revenue Operations Manager, CRM Manager", cp_pref_search_locations: "Pune, Mumbai", cp_pref_years_of_experience: "6" };
  await withLinkedIn(saved, async ({ page, worker, evaluate }) => {
    const settings = await worker.evaluate(() => ensurePreferencesFromPortal());
    expect(settings.searchTerms).toEqual(["Sales Operations Manager", "Revenue Operations Manager", "CRM Manager"]);
    expect(settings.searchLocation).toBe("Pune");
    expect(settings.currentExperience).toBe(6);
    const calls = await worker.evaluate(() => globalThis.__calls.length);
    await worker.evaluate(() => ensurePreferencesFromPortal());
    expect(await worker.evaluate(() => globalThis.__calls.length)).toBe(calls); // titles are there: no second call

    expect(await evaluate(`(async () => { const { settings: s } = await getBootstrap(); return ${applied}; })()`)).toEqual(["Sales Operations Manager"]);
    // The run leaves the "jobs" search for the user's title.
    const moved = page.waitForURL(/keywords=Sales(\+|%20)Operations(\+|%20)Manager/, { timeout: 20000 });
    await evaluate(`(async () => { const { settings: s } = await getBootstrap(); void ensureSearchTermIfNeeded(s); return 1; })()`);
    await moved;
  });
});

test("no titles anywhere: the run stops and asks for them", async () => {
  test.setTimeout(90000);
  await withLinkedIn(null, async ({ worker, evaluate }) => {
    const out = await evaluate(`(async () => {
      const { settings: s } = await getBootstrap();
      return { terms: getConfiguredSearchTerms(s), ready: await prepareRun(s) };
    })()`);
    expect(out).toEqual({ terms: [], ready: false });
    expect(await worker.evaluate(async () => (await getState()).running)).toBe(false);
  });
});

test("other names are added only for the same role", async () => {
  test.setTimeout(90000);
  await withLinkedIn(null, async ({ evaluate }) => {
    const r = await evaluate(`({
      ops: getConfiguredSearchTerms({ searchTerms: ["Sales Operations Manager"] }),
      devops: getConfiguredSearchTerms({ searchTerms: ["DevOps Engineer"] }).includes("cloud engineer"),
      retail: getAlternativeKeywordsForTerm("Retail Manager"),
      three: getConfiguredSearchTerms({ searchTerms: ["React Developer", "Vue Developer", "UI Developer"] }),
      generic: ["jobs", "Jobs", "", "remote jobs", "easy apply"].map(isGenericSearchKeyword),
      role: ["php", "java jobs", "job coach"].map(isGenericSearchKeyword),
      fits: [["HR Executive", "Human Resources Manager"], ["Financial Analyst", "Finance Manager"], ["AI Engineer", "Business Intelligence Developer"], ["Financial Analyst", "Data Analyst"], ["Operation Manager", "Operations Manager"], ["Software Engineer II", "Software Developer"], ["Anything", "Manager"], ["Store Manager", "Manager"]].map(([t, w]) => !cpTitleTargetReason(t, [w])),
    })`);
    expect(r.ops).toEqual(["Sales Operations Manager"]);
    expect(r.devops).toBe(true);
    expect(r.retail).toEqual([]);
    expect(r.three).toHaveLength(3);
    expect(r.generic).toEqual([true, true, true, true, true]);
    expect(r.role).toEqual([false, false, false]);
    expect(r.fits).toEqual([true, true, false, false, true, true, false, true]);
  });
});

test("work mode: a Remote-only user skips cards labelled On-site or Hybrid", async () => {
  test.setTimeout(90000);
  await withLinkedIn(null, async ({ evaluate }) => {
    const r = await evaluate(`(() => {
      const c = collectJobCards()[3]; // "Full Stack Developer", card says "Pune (On-site)"
      const base = { searchTerms: ["Full Stack Developer"] };
      const mk = (loc) => { const d = document.createElement("div"); d.innerHTML = ["Full Stack Developer", "Acme", loc, "1 day ago"].map((t) => "<p>" + t + "</p>").join(""); document.body.appendChild(d); return d; };
      return {
        remote: shouldSkipByRules(c, { ...base, onSite: "Remote" }).reasonCode,
        remoteOnsite: shouldSkipByRules(c, { ...base, onSite: "Remote, On-site" }).reason,
        any: shouldSkipByRules(c, base).skip,
        hybridCard: workModeSkipReason(mk("Bengaluru (Hybrid)"), { onSite: "Remote" }, "Full Stack Developer") !== "",
        remoteCard: workModeSkipReason(mk("India (Remote)"), { onSite: "Remote" }, "Full Stack Developer"),
        noLabel: workModeSkipReason(mk("Pune, Maharashtra"), { onSite: "Remote" }, "Full Stack Developer"),
        hybridWanted: workModeSkipReason(mk("Hybrid"), { onSite: "Hybrid" }, "Full Stack Developer"),
      };
    })()`);
    expect(r).toEqual({ remote: "WORK_MODE_MISMATCH", remoteOnsite: "", any: false, hybridCard: true, remoteCard: "", noLabel: "", hybridWanted: "" });
  });
});

test("experience number fields always get the main experience", async () => {
  test.setTimeout(90000);
  await withLinkedIn(null, async ({ evaluate }) => {
    const r = await evaluate(`(() => {
      const s = { currentExperience: 4 };
      const asks = ["How many years of work experience do you have with Kafka?", "Experience in React (years)", "How many months of experience do you have with PHP?", "Total experience", "Describe your experience with Node.js"];
      return {
        numeric: asks.map((l) => isNumericExperienceQuestion(l, l === "Total experience" ? "number" : "text")),
        answers: asks.slice(0, 3).map((l) => mainExperienceAnswer(s, l)),
        configured: mainExperienceAnswer({ yearsOfExperienceAnswer: "4", currentExperience: 2 }, "Years of experience with Java"),
        unset: mainExperienceAnswer({}, "Years of experience with Java"),
      };
    })()`);
    expect(r).toEqual({ numeric: [true, true, true, true, false], answers: ["4", "4", "48"], configured: "4", unset: "" });
  });
});
