/*
 * LinkedIn Jobs auto-apply - part 17: filters
 *
 * Easy Apply filter and the 'All filters' modal: switches, options, autocomplete values (companies,
 * locations).
 *
 * Plain content script: every part shares one scope and loads in numeric order (see manifest.json).
 * Functions here may call functions from any part; only 29-init.js runs code at load time.
 * Map of all parts and functions: docs/CODE_MAP.md
 */

function urlHasEasyApplyFilter() {
  try {
    return new URL(window.location.href).searchParams.get("f_AL") === "true";
  } catch {
    return window.location.href.includes("f_AL=true");
  }
}

/**
 * The "Easy Apply" pill of the filter bar: a control whose whole label is "Easy Apply", outside
 * the job list and details (job cards also contain the words "Easy Apply" as a badge).
 */
function findEasyApplyFilterPill() {
  const byLabel = getBySelectorList([
    "button[aria-label*='Easy Apply filter']",
    "button.jobs-search-box__filter-pill-button[aria-label*='Easy Apply']",
  ]);
  if (byLabel) return byLabel;
  const Dom = globalThis.CPLinkedInDom;
  const tiles = Dom ? Dom.findJobTiles({ passive: true }).tiles : [];
  const pane = Dom ? Dom.findDetailPane().element : null;
  return (
    Array.from(document.querySelectorAll("button, [role='button'], [role='switch'], label")).find((el) => {
      if (visibleText(el).trim() !== "easy apply") return false;
      if (el.closest("header, nav, #msg-overlay, [id^='cp-']")) return false;
      if (pane?.contains(el) || tiles.some((tile) => tile.contains(el))) return false;
      return true;
    }) || null
  );
}

/** Is the filter pill switched on? Attributes first, then the page URL, then the pill's fill colour. */
function isEasyApplyPillActive(pill) {
  for (const attr of ["aria-pressed", "aria-checked", "aria-selected"]) {
    const v = pill.getAttribute(attr);
    if (v === "true") return true;
    if (v === "false") return false;
  }
  if (/\b(active|selected)\b/i.test(String(pill.className || ""))) return true;
  // Selected pills are filled (green); unselected pills are white/transparent with a border.
  const bg = getComputedStyle(pill).backgroundColor || "";
  const m = bg.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
  if (m) {
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const alpha = m[4] === undefined ? 1 : Number(m[4]);
    const nearWhite = r > 235 && g > 235 && b > 235;
    if (alpha > 0.5 && !nearWhite) return true;
  }
  return false;
}

async function applyEasyApplyFilterIfNeeded(settings) {
  if (!settings.easyApplyOnly) return;
  const urlHasEasyApplyParam = urlHasEasyApplyFilter();
  let easyBtn = findEasyApplyFilterPill();
  if (!easyBtn) {
    // Fallback: use "All filters" modal and toggle Easy Apply there.
    const allFiltersBtn = findAllFiltersButton();
    if (!allFiltersBtn) {
      if (urlHasEasyApplyParam) {
        await debugLog(settings, "Easy Apply button not visible, but URL already has f_AL=true", { url: window.location.href });
      } else {
        await logLine("Easy Apply filter button not found", "warn");
        await debugLog(settings, "Easy Apply filter selectors failed", { url: window.location.href });
      }
      return;
    }
    await resilientClick(allFiltersBtn, "All filters");
    await sleep(700);
    const switchInput = getBySelectorList([
      "input[role='switch'][aria-label*='Easy Apply']",
      "input[role='switch'][id*='easy-apply']"
    ]);
    if (switchInput) {
      const checked = switchInput.getAttribute("aria-checked") === "true" || switchInput.checked;
      if (!checked) {
        await resilientClick(switchInput, "Easy Apply switch");
        await logLine("Easy Apply filter enabled (all filters)");
        await botChat("Easy Apply filter activated. Focusing on quick applications...");
      }
      const showResults = getBySelectorList([
        "button[aria-label*='Apply current filters']",
        "button[aria-label*='Show']",
        "button[data-control-name*='all_filters_apply']"
      ]);
      if (showResults) {
        await resilientClick(showResults, "Show results");
      } else {
        const dismiss = getBySelectorList(["button[aria-label='Dismiss']", "button[aria-label*='Close']"]);
        if (dismiss) await resilientClick(dismiss, "Close filters");
      }
      await sleep(700);
      return;
    }
    if (urlHasEasyApplyParam) {
      await debugLog(settings, "Easy Apply switch not found in filters modal, but URL already has f_AL=true", { url: window.location.href });
    } else {
      await logLine("Easy Apply filter button not found", "warn");
      await debugLog(settings, "Easy Apply filter selectors failed", { url: window.location.href });
    }
    return;
  }
  if (isEasyApplyPillActive(easyBtn)) {
    await logLine("Easy Apply filter already active");
    return;
  }
  // Click, then check the pill really switched on (the URL alone proves nothing: f_AL is usually set
  // already); retry once, then say so.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    await resilientClick(easyBtn, "Easy Apply filter");
    await sleep(1200);
    const pill = findEasyApplyFilterPill() || easyBtn;
    if (isEasyApplyPillActive(pill)) {
      await logLine("Easy Apply filter enabled");
      return;
    }
    easyBtn = pill;
  }
  await logLine("Easy Apply filter could not be switched on; only Easy Apply cards will be processed.", "warn");
}

function hasAdvancedFiltersConfigured(settings) {
  return (
    Boolean(String(settings.salary || "").trim()) ||
    // Experience level is in the search link (f_E, 15-search-url.js): clicking it here again would untick it.
    parseListSetting(settings.jobType).length > 0 ||
    parseListSetting(settings.companies).length > 0 ||
    parseListSetting(settings.filterLocations).length > 0 ||
    parseListSetting(settings.industry).length > 0 ||
    parseListSetting(settings.jobFunction).length > 0 ||
    parseListSetting(settings.jobTitles).length > 0 ||
    parseListSetting(settings.benefits).length > 0 ||
    parseListSetting(settings.commitments).length > 0 ||
    Boolean(settings.under10Applicants) ||
    Boolean(settings.inYourNetwork) ||
    Boolean(settings.fairChanceEmployer)
  );
}

function getAdvancedFilterSignature(settings) {
  return JSON.stringify({
    salary: String(settings?.salary || "").trim(),
    experienceLevel: parseListSetting(settings?.experienceLevel),
    jobType: parseListSetting(settings?.jobType),
    companies: parseListSetting(settings?.companies),
    filterLocations: parseListSetting(settings?.filterLocations),
    industry: parseListSetting(settings?.industry),
    jobFunction: parseListSetting(settings?.jobFunction),
    jobTitles: parseListSetting(settings?.jobTitles),
    benefits: parseListSetting(settings?.benefits),
    commitments: parseListSetting(settings?.commitments),
    under10Applicants: Boolean(settings?.under10Applicants),
    inYourNetwork: Boolean(settings?.inYourNetwork),
    fairChanceEmployer: Boolean(settings?.fairChanceEmployer),
  });
}

function hasAppliedAdvancedFiltersForCurrentRun(settings) {
  try {
    const raw = String(sessionStorage.getItem(ADVANCED_FILTERS_APPLIED_KEY) || "").trim();
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return (
      parsed &&
      parsed.runId &&
      parsed.runId === String(lastRunStartedAt || "") &&
      parsed.signature === getAdvancedFilterSignature(settings)
    );
  } catch {
    return false;
  }
}

function markAdvancedFiltersAppliedForCurrentRun(settings) {
  try {
    sessionStorage.setItem(
      ADVANCED_FILTERS_APPLIED_KEY,
      JSON.stringify({
        runId: String(lastRunStartedAt || ""),
        signature: getAdvancedFilterSignature(settings)
      })
    );
  } catch {
    // ignore storage failures
  }
}

function optionTextMatches(candidate, target) {
  const c = normalizeLabel(candidate);
  const t = normalizeLabel(target);
  if (!c || !t) return false;
  if (c === t) return true;
  if (c.startsWith(`${t} `)) return true;
  if (c.endsWith(` ${t}`)) return true;
  if (c.includes(` ${t} `)) return true;
  return false;
}

function isVisibleElement(el) {
  if (!(el instanceof HTMLElement)) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findVisibleControlByText(root, text) {
  const labels = Array.from(root.querySelectorAll("label"));
  for (const label of labels) {
    if (!isVisibleElement(label)) continue;
    if (optionTextMatches(label.textContent || "", text)) return label;
  }

  const controls = Array.from(root.querySelectorAll("button, [role='button'], span"));
  for (const control of controls) {
    if (!isVisibleElement(control)) continue;
    if (optionTextMatches(control.textContent || "", text)) return control;
  }
  return null;
}

function findFiltersModal() {
  return (
    getBySelectorList([
      ".artdeco-modal[role='dialog']",
      ".search-reusables__all-filters-modal",
      ".jobs-search-box__all-filters"
    ]) ||
    // LinkedIn's new search page: a plain dialog.
    Array.from(document.querySelectorAll("[role='dialog'], [aria-modal='true']")).find(
      (el) => isVisibleElement(el) && !el.closest("[id^='cp-']") && /experience level|date posted|show .*results|reset/i.test(el.textContent || "")
    ) ||
    null
  );
}

/** "All filters": an aria-label on the classic search page, only its text on the new one (/jobs/search-results/). */
function findAllFiltersButton() {
  return (
    getBySelectorList([
      "button[aria-label*='All filters']",
      "button[aria-label='All filters']",
      "button.search-reusables__all-filters-pill-button"
    ]) ||
    Array.from(document.querySelectorAll("button, [role='button'], a")).find(
      (el) => isVisibleElement(el) && visibleText(el) === "all filters" && !el.closest("[id^='cp-']")
    ) ||
    null
  );
}

async function waitForFiltersModalOpen(timeoutMs = 3500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const modal = findFiltersModal();
    if (modal) return modal;
    await sleep(120);
  }
  return null;
}

function findFilterApplyButton(modal) {
  return (
    getBySelectorList([
      "button[aria-label*='Apply current filters']",
      "button[aria-label*='Show']",
      "button[data-control-name*='all_filters_apply']"
    ], modal) ||
    Array.from(modal.querySelectorAll("button, [role='button'], a")).find((el) => isVisibleElement(el) && /^(show( [\d,+]+)? results?|apply|done)$/.test(visibleText(el))) ||
    null
  );
}

// ── Experience level on LinkedIn's new search page ──
// The new page (/jobs/search-results/) drops f_E from the link. "Entry-level" is a pill in the filter bar
// (a <label>, green when on); the other levels are in "All filters". Checked 2026-12-07 on a real page.
const LEVEL_WORDS = { internship: "internship", "entry level": "entry level", associate: "associate", "mid senior level": "mid senior level", "mid senior": "mid senior level", director: "director", executive: "executive" };
const filterWords = (el) => visibleText(el).replace(/-/g, " ").replace(/\s*\(?[\d,+]+\)?$/, "").replace(/\s+/g, " ").trim();

/** A filter checkbox / pill: on or off. */
function isFilterOptionOn(el) {
  const input = el.control || el.querySelector?.("input[type='checkbox'], input[type='radio']");
  if (input) return Boolean(input.checked) || input.getAttribute("aria-checked") === "true";
  return isEasyApplyPillActive(el);
}

function findLevelControl(root, level) {
  return (
    Array.from(root.querySelectorAll("label, [role='checkbox'], [role='radio'], [role='switch'], [role='option'], button, [role='button']")).find(
      (el) => isVisibleElement(el) && !el.closest("[id^='cp-']") && filterWords(el) === level
    ) || null
  );
}

async function applyExperienceLevelOnNewSearch(settings) {
  if (!/\/jobs\/search-results/.test(window.location.pathname)) return; // the classic page takes f_E
  const wanted = Array.from(
    new Set(parseListSetting(settings?.experienceLevel).map((v) => LEVEL_WORDS[normalizeLabel(String(v).replace(/-/g, " "))]).filter(Boolean))
  );
  if (!wanted.length) return;
  const bar = () => document.getElementById("JobsSearchFilters") || document;
  const missing = [];
  for (const level of wanted) {
    const pill = findLevelControl(bar(), level);
    if (!pill) {
      missing.push(level);
      continue;
    }
    if (isFilterOptionOn(pill)) continue;
    await resilientClick(pill, `${level} filter`);
    await sleep(1800); // the results reload
  }
  if (missing.length) {
    const allFiltersBtn = findAllFiltersButton();
    const modal = allFiltersBtn ? (await resilientClick(allFiltersBtn, "All filters"), await waitForFiltersModalOpen(5000)) : null;
    if (!modal) {
      await logLine(`Experience level not set (${missing.join(", ")}): LinkedIn's filters could not be opened.`, "warn");
      return;
    }
    let changed = 0;
    for (const level of missing) {
      const option = findLevelControl(modal, level);
      if (!option) {
        await debugLog(settings, "Experience level option not found", { level });
        continue;
      }
      if (isFilterOptionOn(option)) continue;
      await resilientClick(option, `${level} filter`);
      changed += 1;
      await sleep(250);
    }
    const apply = findFilterApplyButton(modal);
    if (changed && apply) await resilientClick(apply, "Show results");
    else document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await sleep(1800);
  }
  const on = wanted.filter((level) => {
    const el = findLevelControl(bar(), level);
    return el ? isFilterOptionOn(el) : missing.includes(level);
  });
  await logLine(`Experience level: ${on.length ? on.join(", ") : "not confirmed"}`, on.length ? "info" : "warn");
}

async function setSwitchFilterByLabel(modal, labelText, enabled, settings) {
  const label = findVisibleControlByText(modal, labelText);
  if (!label) {
    await debugLog(settings, "Boolean filter label not found", { labelText });
    return false;
  }
  const container = label.closest("fieldset, section, li, div") || modal;
  const input = container.querySelector("input[role='switch'], input[type='checkbox']");
  if (!input) {
    await debugLog(settings, "Boolean filter switch not found", { labelText });
    return false;
  }
  const checked = input.getAttribute("aria-checked") === "true" || input.checked;
  if (checked === Boolean(enabled)) return true;
  const control = input.closest("label") || label;
  await resilientClick(control, `${labelText} filter switch`);
  await sleep(120);
  return true;
}

function findAutocompleteInputByHint(modal, hint) {
  const targetHint = normalizeLabel(hint);
  const inputs = Array.from(modal.querySelectorAll("input[placeholder], input[aria-label]"));
  return (
    inputs.find((input) => {
      const label = `${input.getAttribute("placeholder") || ""} ${input.getAttribute("aria-label") || ""}`;
      return normalizeLabel(label).includes(targetHint);
    }) || null
  );
}

async function addAutocompleteFilterValues(modal, hint, values, settings) {
  const cleaned = parseListSetting(values);
  if (!cleaned.length) return;
  for (const value of cleaned) {
    const input = findAutocompleteInputByHint(modal, hint);
    if (!input) {
      await debugLog(settings, "Autocomplete filter input not found", { hint, value });
      return;
    }
    input.focus();
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await sleep(180);
  }
}

async function applyAdvancedFiltersIfNeeded(settings) {
  if (!hasAdvancedFiltersConfigured(settings)) return;
  if (hasAppliedAdvancedFiltersForCurrentRun(settings)) {
    await debugLog(settings, "Advanced filters already applied for this run/settings signature", {
      runId: String(lastRunStartedAt || ""),
    });
    return;
  }
  const allFiltersBtn = findAllFiltersButton();
  if (!allFiltersBtn) {
    await logLine("All filters button not found (advanced filters skipped)", "warn");
    await debugLog(settings, "All filters button missing", { url: window.location.href });
    return;
  }

  await resilientClick(allFiltersBtn, "All filters");
  let modal = await waitForFiltersModalOpen();
  if (!modal) {
    // LinkedIn is often still loading the page on the first click: try once more, a little later.
    await sleep(1200);
    const again = findAllFiltersButton();
    if (again) {
      await resilientClick(again, "All filters");
      modal = await waitForFiltersModalOpen(5000);
    }
  }
  if (!modal) {
    await logLine("LinkedIn's \"All filters\" window did not open, so the extra filters were skipped. The run goes on with your other settings.", "warn");
    return;
  }

  const optionTextValues = [
    ...parseListSetting(settings.jobType),
    ...parseListSetting(settings.industry),
    ...parseListSetting(settings.jobFunction),
    ...parseListSetting(settings.jobTitles),
    ...parseListSetting(settings.benefits),
    ...parseListSetting(settings.commitments)
  ];
  const salary = String(settings.salary || "").trim();
  if (salary) optionTextValues.push(salary);

  for (const value of optionTextValues) {
    const control = findVisibleControlByText(modal, value);
    if (control) {
      await resilientClick(control, `filter option "${value}"`);
      await sleep(100);
    } else {
      await debugLog(settings, "Advanced filter option not found", { value });
    }
  }

  await addAutocompleteFilterValues(modal, "company", settings.companies, settings);
  await addAutocompleteFilterValues(modal, "location", settings.filterLocations, settings);

  await setSwitchFilterByLabel(modal, "Under 10 applicants", settings.under10Applicants, settings);
  await setSwitchFilterByLabel(modal, "In your network", settings.inYourNetwork, settings);
  await setSwitchFilterByLabel(modal, "Fair Chance Employer", settings.fairChanceEmployer, settings);

  const showResults = findFilterApplyButton(modal);
  if (showResults) {
    await resilientClick(showResults, "Apply current filters");
    await sleep(800);
    markAdvancedFiltersAppliedForCurrentRun(settings);
    return;
  }

  const dismiss = getBySelectorList(["button[aria-label='Dismiss']", "button[aria-label*='Close']"], modal);
  if (dismiss) {
    await resilientClick(dismiss, "Close filters");
  }
  markAdvancedFiltersAppliedForCurrentRun(settings);
}
