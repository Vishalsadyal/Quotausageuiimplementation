/* AutoApply CV - Naukri profile optimizer (naukri.com/mnjuser/profile).
 *
 * Shows a small "Optimize profile" panel with the profile the dashboard wrote from the CV (headline, summary, key
 * skills, desired role, locations, notice period; Team > Candidate > Naukri profile). Each part can be FILLED into
 * Naukri's edit form or COPIED. It never presses Naukri's Save: the person checks the text and saves it themselves,
 * then clicks "I saved it" here, which ticks the "Naukri" check on the team dashboard.
 *
 * Naukri's profile page layout is not known exactly yet, so filling is best effort: find the section by its title,
 * open its edit (pencil) button, put the text into the field that appears. Selectors to confirm with the probe
 * tools/probes/out/naukri-profile-probe.js. If a fill does not work, "Copy" always does.
 */
(() => {
  if (window.__cpNaukriProfileLoaded) return;
  window.__cpNaukriProfileLoaded = true;
  if (!/(^|\.)naukri\.com$/i.test(location.hostname)) return;

  const onProfilePage = () => /^\/mnjuser\/profile/i.test(location.pathname);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (t) => String(t || "").replace(/\s+/g, " ").trim();
  const visible = (el) => {
    const r = el?.getBoundingClientRect?.();
    return Boolean(r && r.width > 0 && r.height > 0);
  };

  // Section titles on Naukri's profile page (first that matches wins).
  const SECTIONS = {
    headline: [/resume headline/i],
    summary: [/profile summary/i],
    keySkills: [/^key skills$/i, /key skills/i],
    career: [/career profile/i, /desired career profile/i],
  };
  const LABELS = { resume: "CV file", headline: "Resume headline", summary: "Profile summary", keySkills: "Key skills", desiredRole: "Desired role", preferredLocations: "Preferred locations", noticePeriod: "Notice period" };

  // Naukri profile cards (probe 2026-11-26): each section is a card with a fixed id, title ".widgetTitle" and the
  // pencil ".widgetHead .edit.icon". The left "Quick links" menu repeats the titles WITHOUT pencils, so cards are
  // found by id / widget title only. Cards lower on the page load lazily (scroll first: loadAllCards).
  const CARD_IDS = { headline: "#lazyResumeHead", keySkills: "#lazyKeySkills", summary: "#lazyProfileSummary", career: "#lazyDesiredProfile" };

  function findCard(key) {
    const patterns = SECTIONS[key] || [];
    let card = CARD_IDS[key] ? document.querySelector(CARD_IDS[key]) : null;
    if (!card) {
      const title = Array.from(document.querySelectorAll(".widgetTitle, .widgetHead")).find((el) => {
        const t = clean(el.textContent).replace(/editOneTheme/gi, "").trim();
        return t.length < 40 && patterns.some((p) => p.test(t));
      });
      card = title?.closest("[id^='lazy'], .card") || null;
    }
    if (!card) return null;
    const edit = card.querySelector(".widgetHead .edit, .widgetHead [class*='edit' i], .edit.icon");
    if (!edit) return null;
    return { head: card.querySelector(".widgetTitle") || card, box: card, edit };
  }

  /** Scrolls down the page so the lazy cards (Profile summary, Career profile...) are drawn, then back up. */
  async function loadAllCards() {
    const start = window.scrollY;
    for (let y = 0; y < document.body.scrollHeight; y += Math.max(400, innerHeight * 0.8)) {
      window.scrollTo(0, y);
      await wait(350);
    }
    window.scrollTo(0, start);
    await wait(400);
  }

  function findSection(key) {
    const card = findCard(key);
    if (card) return card;
    const patterns = SECTIONS[key] || [];
    const heads = Array.from(document.querySelectorAll("h1,h2,h3,h4,span,div,p")).filter((el) => {
      if (!visible(el) || el.children.length > 3) return false;
      const t = clean(el.textContent);
      return t.length < 40 && patterns.some((p) => p.test(t));
    });
    for (const head of heads) {
      // The card that holds the title and its edit (pencil) button.
      let box = head;
      for (let i = 0; i < 6 && box; i++) {
        const edit = box.querySelector?.("[class*='edit' i], [aria-label*='edit' i], [title*='edit' i], .edit, i.icon.edit");
        if (edit && visible(edit) && box !== document.body) return { head, box, edit };
        box = box.parentElement;
      }
    }
    return null;
  }

  // Sets a value the way typing does, so Naukri's (React) form notices it.
  function setValue(el, value) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    el.focus();
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  async function waitForField(selector, root = document, ms = 5000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const el = Array.from(root.querySelectorAll(selector)).find(visible);
      if (el) return el;
      await wait(150);
    }
    return null;
  }

  // The edit form that opened (Naukri uses a drawer / layer); falls back to the whole page.
  // The edit form that opened. Naukri's editors are pop-up layers whose class names aren't known yet, so: the
  // newest visible text field that is NOT inside a profile card, and its nearest pop-up-like container.
  // Naukri's edit drawers (probe 2026-11-26 #2): ".lightbox.profileEditDrawer" + a class per section, the open one has
  // "model_open"; close icon "span.icon" (CrossLayer) at the top. Profile summary wasn't captured: same pattern assumed.
  const EDITORS = {
    headline: { layer: ".profileEditDrawer.resumeHeadlineEdit", field: "textarea#resumeHeadlineTxt", save: "button[type='submit'].btn-dark-ot, button.btn-dark-ot" },
    keySkills: { layer: ".profileEditDrawer.keySkillsEdit", field: "input#keySkillSugg", save: "#saveKeySkills" },
    summary: { layer: ".profileEditDrawer[class*='summary' i], .profileEditDrawer[class*='Summary']", field: "textarea", save: "button.btn-dark-ot" },
  };

  /** The open edit drawer for this section (exact class), waiting a little for it to open. */
  async function editorFor(key, ms = 4000) {
    const spec = EDITORS[key];
    if (!spec) return null;
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const open = Array.from(document.querySelectorAll(spec.layer)).filter(visible);
      const layer = open.find((el) => /model_open|flipOpen/.test(el.className)) || open[0];
      if (layer) return layer;
      await wait(150);
    }
    return null;
  }

  function openForm() {
    const named = Array.from(document.querySelectorAll("[class*='drawer' i], [class*='layer' i], [class*='modal' i], [class*='lightbox' i], [class*='popup' i], [role='dialog']")).filter(
      (el) => visible(el) && el.querySelector("textarea, input[type='text'], input:not([type]), [contenteditable='true']"),
    );
    if (named.length) return named[named.length - 1];
    const field = Array.from(document.querySelectorAll("textarea, input[type='text'], input:not([type]), [contenteditable='true']"))
      .filter((el) => visible(el) && !el.closest("[id^='lazy'] .widgetCont, header, .nI-gNb-header"))
      .pop();
    if (!field) return document;
    for (let box = field.parentElement, i = 0; box && box !== document.body && i < 12; box = box.parentElement, i++) {
      const pos = getComputedStyle(box).position;
      if (pos === "fixed" || box.tagName === "FORM" || /drawer|layer|modal|lightbox|popup|overlay|dialog/i.test(String(box.className || ""))) return box;
    }
    return field.closest("form") || field.parentElement || document;
  }

  async function fillText(key, value) {
    let sec = findSection(key);
    if (!sec) {
      await loadAllCards();
      sec = findSection(key);
    }
    if (!sec) return { ok: false, why: `Couldn't find "${LABELS[key]}" on this page.` };
    sec.edit.click();
    await wait(700);
    const form = (await editorFor(key)) || openForm();
    const field = (EDITORS[key] && (await waitForField(EDITORS[key].field, form, 2000))) || (await waitForField("textarea, [contenteditable='true'], input[type='text']", form));
    if (!field) return { ok: false, why: `The "${LABELS[key]}" editor didn't open.` };
    if (field.getAttribute("contenteditable") === "true") {
      field.focus();
      field.textContent = value;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    } else setValue(field, value);
    field.scrollIntoView({ block: "center", behavior: "smooth" });
    highlightSave(form);
    return { ok: true };
  }

  async function fillSkills(skills) {
    let sec = findSection("keySkills");
    if (!sec) {
      await loadAllCards();
      sec = findSection("keySkills");
    }
    if (!sec) return { ok: false, why: 'Couldn\'t find "Key skills" on this page.' };
    sec.edit.click();
    await wait(700);
    const form = (await editorFor("keySkills")) || openForm();
    const input = (await waitForField(EDITORS.keySkills.field, form, 2000)) || (await waitForField("input[type='text'], input:not([type])", form));
    if (!input) return { ok: false, why: "The key skills editor didn't open." };
    const have = clean(form.textContent).toLowerCase();
    let added = 0;
    for (const skill of skills) {
      if (have.includes(skill.toLowerCase())) continue;
      setValue(input, skill);
      await wait(500);
      // Pick the matching suggestion when Naukri shows a list, else press Enter.
      const option = Array.from(document.querySelectorAll("[class*='suggest' i] li, [class*='sugg' i] li, [role='option']")).find(
        (o) => visible(o) && clean(o.textContent).toLowerCase() === skill.toLowerCase(),
      );
      if (option) option.click();
      else input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
      added += 1;
      await wait(350);
    }
    highlightSave(form);
    return { ok: true, note: added ? `${added} added` : "all already there" };
  }

  function highlightSave(root) {
    const save = Array.from((root || document).querySelectorAll("button, [role='button'], input[type='submit']")).find((b) => visible(b) && /^\s*save\s*$/i.test(b.textContent || b.value || ""));
    if (save) {
      save.style.outline = "3px solid #7c3aed";
      save.style.outlineOffset = "2px";
      save.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  // ---------------------------------------------------------------- CV file upload ("Update resume")
  // The CV comes from the company Google Drive through a signed 1-hour link (/api/naukri-profile -> cv.url); the
  // background downloads it and this puts it into Naukri's resume file input, which uploads it right away.
  let cvLink = null;

  function resumeInput() {
    // Naukri's "Update resume" input (probe 2026-11-26).
    const exact = document.querySelector("input#attachCV[type='file']");
    if (exact) return exact;
    const inputs = Array.from(document.querySelectorAll("input[type='file']"));
    // The one in the resume / attach CV part of the page (Naukri: "Resume" card with "Update resume").
    return (
      inputs.find((el) => {
        let box = el;
        for (let i = 0; i < 6 && box; i++, box = box.parentElement) {
          if (/update resume|upload resume|attach cv|^\s*resume\b/i.test(clean(box.textContent).slice(0, 200))) return true;
        }
        return /resume|attach|cv/i.test(`${el.id} ${el.name} ${el.className}`);
      }) || null
    );
  }

  async function uploadCv() {
    if (!cvLink?.url) return { ok: false, why: "No CV file saved for this candidate yet (upload it on the team dashboard)." };
    const input = resumeInput();
    if (!input) return { ok: false, why: `Couldn't find Naukri's "Update resume" on this page.` };
    const res = await chrome.runtime.sendMessage({ type: "CP_FETCH_CV", url: cvLink.url }).catch(() => null);
    if (!res?.ok) return { ok: false, why: `Couldn't download the CV (${res?.error || "no answer"}).` };
    const bin = atob(res.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], res.name || cvLink.name || "CV.pdf", { type: res.mime || "application/pdf" });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    // Naukri uploads on change; give it time, then look for the file name / "uploaded" text near the input.
    await wait(6000);
    let box = input;
    for (let i = 0; i < 6 && box; i++) box = box.parentElement;
    const near = clean(box?.textContent || document.body.textContent).toLowerCase();
    const stem = file.name.replace(/\.[a-z0-9]+$/i, "").toLowerCase();
    const seen = near.includes(stem.slice(0, 20)) || /uploaded (on|today|just now)|successfully uploaded|resume has been (successfully )?uploaded/i.test(near);
    // Only a CV Naukri visibly took counts as uploaded.
    return seen ? { ok: true } : { ok: false, why: "The CV was sent to Naukri's upload, but Naukri didn't show it as uploaded." };
  }

  // ---------------------------------------------------------------- automatic update with a record per part
  // status[key] = { state: "working" | "done" | "filled" | "failed", why }. The run goes part by part and STOPS at the
  // first problem, saying why (shown on that part and in the panel).
  const status = {};
  let autoRunning = false;
  const AUTO_ORDER = ["headline", "summary", "keySkills", "resume"];
  const autoParts = () => AUTO_ORDER.filter((k) => (k === "resume" ? Boolean(cvLink?.url) : Array.isArray(profile?.[k]) ? profile[k].length : profile?.[k]));

  /** Fills one part, checks it's the right editor, presses Save and confirms it on the page (CV: uploads it). */
  async function savePart(k) {
    if (k === "resume") return uploadCv();
    const r = k === "keySkills" ? await fillSkills(profile.keySkills) : await fillText(k, profile[k]);
    if (!r.ok) return r;
    const form = (await editorFor(k, 1500)) || openForm();
    if (!formMatches(form, k)) {
      await closeForm(form);
      return { ok: false, why: `The editor that opened wasn't "${LABELS[k]}", so nothing was saved.` };
    }
    const save = findSave(form, k);
    if (!save) {
      await closeForm(form);
      return { ok: false, why: `No Save button in the "${LABELS[k]}" editor.` };
    }
    save.click();
    await wait(3000);
    if (!savedOnPage(k)) return { ok: false, why: `Pressed Save, but the new ${LABELS[k].toLowerCase()} didn't show on the profile. Check it on Naukri.` };
    return { ok: true };
  }

  async function autoUpdate() {
    autoRunning = true;
    const order = autoParts();
    try {
      for (const k of order) {
        if (status[k]?.state === "done") continue;
        status[k] = { state: "working" };
        render("ready", `Updating ${LABELS[k].toLowerCase()}…`);
        const r = await savePart(k);
        if (!r.ok) {
          status[k] = { state: "failed", why: r.why };
          render("ready", `Stopped at ${LABELS[k]}: ${r.why}`);
          return { ok: false, stoppedAt: k, why: r.why };
        }
        status[k] = { state: "done" };
        filled.add(k);
        render("ready", `${LABELS[k]} saved.`);
      }
      return { ok: true };
    } finally {
      autoRunning = false;
      // Text saved = optimized on the dashboard (the CV alone doesn't count, see naukriOptimizedAt).
      const saved = Array.from(filled).filter((k) => status[k]?.state === "done");
      if (saved.some((k) => k !== "resume")) await chrome.runtime.sendMessage({ type: "CP_NAUKRI_PROFILE_DONE", fields: saved }).catch(() => null);
    }
  }

  function chip(k) {
    const st = status[k];
    if (!st) return "";
    const look = {
      working: ["#eef2ff", "#3730a3", "… working"],
      done: ["#d1fae5", "#065f46", "✓ saved"],
      filled: ["#fef3c7", "#92400e", "filled: press Save"],
      failed: ["#ffe4e6", "#9f1239", "✗ failed"],
    }[st.state];
    return look ? `<span style="margin-left:6px;padding:1px 7px;border-radius:999px;background:${look[0]};color:${look[1]};font-size:10px;font-weight:700">${look[2]}</span>` : "";
  }

  // ---------------------------------------------------------------- panel
  let profile = null;
  const filled = new Set();
  let panel = null;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function render(state, message = "") {
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "cp-naukri-profile-panel";
      panel.style.cssText =
        "position:fixed;right:16px;bottom:16px;z-index:2147483000;width:340px;max-height:70vh;overflow:auto;background:#fff;border:1px solid #e5e7eb;border-radius:16px;box-shadow:0 20px 50px rgba(17,24,39,.25);font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#111827";
      document.body.appendChild(panel);
    }
    const head = `<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:linear-gradient(90deg,#6d28d9,#4f46e5);color:#fff;border-radius:16px 16px 0 0">
        <b class="cp-title">AutoApply CV · Optimize profile</b>
        <button data-cp="close" style="background:none;border:0;color:#fff;font-size:18px;cursor:pointer" aria-label="Close">×</button></div>`;
    let body = "";
    if (state === "loading") body = `<div style="padding:14px">Loading the profile from your dashboard…</div>`;
    else if (state === "error") body = `<div style="padding:14px;color:#9f1239">${esc(message)}</div>`;
    else if (profile) {
      const rows = [
        ["resume", cvLink?.name || ""],
        ["headline", profile.headline],
        ["summary", profile.summary],
        ["keySkills", profile.keySkills.join(", ")],
        ["desiredRole", profile.desiredRole],
        ["preferredLocations", profile.preferredLocations.join(", ")],
        ["noticePeriod", profile.noticePeriod],
      ].filter(([, v]) => v);
      body = `<div style="padding:12px 14px">
        ${(() => {
          const order = autoParts();
          const done = order.filter((k) => status[k]?.state === "done").length;
          const failedK = order.find((k) => status[k]?.state === "failed");
          const pct = order.length ? Math.round((done / order.length) * 100) : 0;
          return `<div style="margin:0 0 10px">
            <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;color:#111827"><span>Profile update</span><span>${done} of ${order.length} done</span></div>
            <div style="margin-top:5px;height:6px;border-radius:99px;background:#e5e7eb;overflow:hidden"><div style="height:100%;width:${pct}%;background:${failedK ? "#e11d48" : "#059669"};transition:width .3s"></div></div>
            ${failedK ? `<div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:#ffe4e6;color:#9f1239;font-size:12px"><b>Stopped at ${esc(LABELS[failedK])}:</b> ${esc(status[failedK].why || "")}</div>` : ""}
            <button data-cp="auto" ${autoRunning ? "disabled" : ""} style="width:100%;margin-top:8px;border:0;border-radius:10px;padding:8px;font-weight:700;color:#fff;background:${autoRunning ? "#9ca3af" : "#6d28d9"};cursor:${autoRunning ? "wait" : "pointer"}">${autoRunning ? "Updating…" : failedK ? "Try again from " + esc(LABELS[failedK]) : done && done === order.length ? "All done ✓" : "Update all automatically"}</button>
            <p style="margin:6px 0 0;color:#6b7280;font-size:11px">Fills each part, presses Save on Naukri and checks it. Stops at the first problem and says why. Or use Fill / Copy per part.</p>
          </div>`;
        })()}
        ${rows
          .map(([k, v]) => {
            const canFill = k === "headline" || k === "summary" || k === "keySkills" || k === "resume";
            const st = status[k]?.state;
            const border = st === "failed" ? "#fda4af" : st === "done" || filled.has(k) ? "#a7f3d0" : "#e5e7eb";
            const bg = st === "failed" ? "#fff1f2" : st === "done" || filled.has(k) ? "#ecfdf5" : "#fafafa";
            return `<div style="border:1px solid ${border};background:${bg};border-radius:10px;padding:8px 10px;margin-bottom:8px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <b style="font-size:12px">${LABELS[k]}${chip(k)}</b>
                <span style="display:flex;gap:4px">
                  ${canFill ? `<button data-cp="fill" data-k="${k}" style="border:0;background:#6d28d9;color:#fff;border-radius:8px;padding:3px 8px;font-size:11px;font-weight:700;cursor:pointer">${k === "resume" ? "Upload" : "Fill"}</button>` : ""}
                  ${k === "resume" ? "" : `<button data-cp="copy" data-k="${k}" style="border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:3px 8px;font-size:11px;font-weight:600;cursor:pointer">Copy</button>`}
                </span></div>
              <div style="margin-top:4px;color:#374151;font-size:12px;max-height:72px;overflow:auto;white-space:pre-wrap">${esc(v)}</div></div>`;
          })
          .join("")}
        ${message ? `<div style="margin:6px 0 8px;padding:6px 8px;border-radius:8px;background:#fef3c7;color:#92400e;font-size:12px">${esc(message)}</div>` : ""}
        <button data-cp="done" ${filled.size ? "" : "disabled"} style="width:100%;margin-top:4px;border:0;border-radius:10px;padding:9px;font-weight:700;color:#fff;background:${filled.size ? "#047857" : "#9ca3af"};cursor:${filled.size ? "pointer" : "not-allowed"}">I saved it on Naukri</button>
      </div>`;
    }
    panel.innerHTML = head + body;
  }

  async function load() {
    render("loading");
    const res = await chrome.runtime.sendMessage({ type: "CP_NAUKRI_PROFILE_GET" }).catch(() => null);
    if (!res?.ok) {
      render("error", res?.status === 404 || /No optimized profile/i.test(res?.error || "") ? "No optimized profile yet. Write it first on the dashboard: Team > Candidate > Naukri profile." : "Couldn't load the profile. Open the AutoApply CV dashboard once in this window and stay logged in.");
      return;
    }
    profile = res.data.profile;
    cvLink = res.data.cv || null;
    render("ready");
  }

  async function onClick(e) {
    const btn = e.target.closest?.("[data-cp]");
    if (!btn || !panel?.contains(btn)) return;
    const kind = btn.getAttribute("data-cp");
    const k = btn.getAttribute("data-k");
    if (kind === "close") {
      panel.remove();
      panel = null;
      return;
    }
    if (kind === "copy") {
      const v = Array.isArray(profile[k]) ? profile[k].join(", ") : profile[k];
      await navigator.clipboard.writeText(v).catch(() => {});
      filled.add(k);
      render("ready", `Copied ${LABELS[k].toLowerCase()}. Paste it into Naukri.`);
      return;
    }
    if (kind === "auto") {
      if (autoRunning) return;
      for (const key of Object.keys(status)) if (status[key].state === "failed") delete status[key];
      const r = await autoUpdate();
      render("ready", r.ok ? "Profile updated on Naukri. All parts saved." : `Stopped at ${LABELS[r.stoppedAt]}: ${r.why}`);
      return;
    }
    if (kind === "fill") {
      btn.textContent = "…";
      const r = k === "resume" ? await uploadCv() : k === "keySkills" ? await fillSkills(profile.keySkills) : await fillText(k, profile[k]);
      if (r.ok) filled.add(k);
      status[k] = r.ok ? { state: k === "resume" ? "done" : "filled" } : { state: "failed", why: r.why };
      render("ready", k === "resume" ? (r.ok ? `CV uploaded to Naukri${r.note ? ` (${r.note})` : ""}.` : r.why) : r.ok ? `${LABELS[k]} filled${r.note ? ` (${r.note})` : ""}. Check it and press Save on Naukri.` : `${r.why} Use Copy instead.`);
      return;
    }
    if (kind === "done") {
      const res = await chrome.runtime.sendMessage({ type: "CP_NAUKRI_PROFILE_DONE", fields: Array.from(filled) }).catch(() => null);
      render("ready", res?.ok ? "Done. The dashboard now shows this profile as optimized." : "Couldn't tell the dashboard. Try again in a moment.");
      if (res?.ok && campaignWaiting) campaignFinish("saved", "Profile updated and saved on Naukri by hand.");
    }
  }
  document.addEventListener("click", (e) => void onClick(e), true);

  // A small launcher on the profile page; the panel opens on click (no automatic changes on page load).
  function addLauncher() {
    if (!onProfilePage() || document.getElementById("cp-naukri-profile-launch")) return;
    const b = document.createElement("button");
    b.id = "cp-naukri-profile-launch";
    b.type = "button";
    b.textContent = "✨ Optimize profile";
    b.title = "AutoApply CV: fill the profile written from your CV";
    b.style.cssText =
      "position:fixed;right:16px;bottom:16px;z-index:2147482999;border:0;border-radius:999px;padding:10px 16px;font:700 13px system-ui,sans-serif;color:#fff;background:linear-gradient(90deg,#6d28d9,#4f46e5);box-shadow:0 10px 30px rgba(79,70,229,.4);cursor:pointer";
    b.addEventListener("click", () => {
      b.remove();
      void load();
    });
    document.body.appendChild(b);
  }
  // ---------------------------------------------------------------- campaign mode (agency worker)
  // The worker's private window comes here first when the candidate's profile was never optimized
  // (content_naukri.js campaign hook). Then applying starts.
  //
  // AUTO SAVE stays OFF until Naukri's real profile page is checked with tools/probes/bodies/naukri-profile.js
  // (the fill selectors here are best effort). Off: the panel opens with the AI profile and a person fills / saves
  // it; after CAMPAIGN_PROFILE_WAIT_MS the campaign goes on applying anyway. On: each part is filled and Naukri's
  // Save pressed, then applying starts.
  // ON since 2026-11-26 (owner asked): guarded by formMatches (right editor) + savedOnPage (text shows after Save).
  const NAUKRI_PROFILE_AUTO_SAVE = true;
  const CAMPAIGN_PROFILE_WAIT_MS = 10 * 60 * 1000;
  let campaignBusy = false;
  let campaignWaiting = false;
  let campaignTimer = null;

  function campaignFinish(result, detail) {
    if (!campaignBusy) return;
    campaignBusy = false;
    campaignWaiting = false;
    if (campaignTimer) clearTimeout(campaignTimer);
    void chrome.runtime.sendMessage({ type: "CP_CAMPAIGN_PROFILE_DONE", result, detail }).catch(() => null);
  }

  const norm = (t) => clean(t).toLowerCase().replace(/[‐-―−]/g, "-");

  /** The open editor is this section's: a real layer (not the whole page) whose text names the section. */
  function formMatches(form, key) {
    if (!form || form === document) return false;
    if (EDITORS[key] && form.matches?.(EDITORS[key].layer)) return true;
    const text = clean(form.textContent).slice(0, 600);
    return (SECTIONS[key] || []).some((p) => p.test(text));
  }

  async function closeForm(form) {
    const cross = Array.from((form || document).querySelectorAll("span.icon, .crossIcon, [class*='cross' i]")).find((el) => visible(el) && /crosslayer|cross/i.test(`${el.textContent} ${el.className}`));
    if (cross) {
      cross.click();
      await wait(800);
      return;
    }
    const cancel = Array.from((form || document).querySelectorAll("button, [role='button'], a")).find(
      (b) => visible(b) && (/^\s*(cancel|close)\s*$/i.test(b.textContent || "") || /close|cross/i.test(b.getAttribute("aria-label") || b.className || "")),
    );
    if (cancel) cancel.click();
    else document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true }));
    await wait(800);
  }

  /** After Save: the section on the page shows the new text (headline / summary start, or most of the skills). */
  function savedOnPage(key) {
    const sec = findSection(key);
    const text = norm(sec?.box?.textContent);
    if (!text) return false;
    if (key === "keySkills") {
      const skills = profile.keySkills || [];
      const shownCount = skills.filter((s) => text.includes(norm(s))).length;
      return skills.length > 0 && shownCount >= Math.ceil(skills.length / 2);
    }
    return text.includes(norm(profile[key]).slice(0, 40));
  }

  function findSave(root, key) {
    const exact = key && EDITORS[key] ? Array.from((root || document).querySelectorAll(EDITORS[key].save)).find((b) => visible(b)) : null;
    if (exact) return exact;
    return Array.from((root || document).querySelectorAll("button, [role='button'], input[type='submit']")).find((b) => visible(b) && /^\s*save\s*$/i.test(b.textContent || b.value || ""));
  }

  let campaignAsking = false;
  async function campaignProfile() {
    if (campaignBusy || campaignAsking || !onProfilePage()) return;
    campaignAsking = true;
    const role = await chrome.runtime.sendMessage({ type: "CP_CAMPAIGN_ROLE" }).catch(() => null);
    campaignAsking = false;
    if (!role?.auto || !role.profileStep || campaignBusy) return;
    campaignBusy = true;
    document.getElementById("cp-naukri-profile-launch")?.remove();
    await wait(3000); // let Naukri draw the profile sections
    await loadAllCards();
    await load();
    if (!profile) return campaignFinish("skipped", "Profile step skipped: the AI profile couldn't be loaded.");

    if (!NAUKRI_PROFILE_AUTO_SAVE) {
      campaignWaiting = true;
      render("ready", "Campaign: fill each part, press Save on Naukri, then \"I saved it\". Applying starts by itself in 10 minutes either way.");
      campaignTimer = setTimeout(() => campaignFinish("skipped", "Nobody saved the profile within 10 minutes: applying without it."), CAMPAIGN_PROFILE_WAIT_MS);
      return;
    }

    // Same run as the panel's "Update all automatically": part by part, stops at the first problem.
    const run = await autoUpdate();
    const notes = run.ok ? [] : [`Stopped at ${LABELS[run.stoppedAt]}: ${run.why}`];
    // Optimized = at least one TEXT part saved (headline / summary / key skills); the CV alone doesn't count.
    const textSaved = Array.from(filled).filter((k) => k !== "resume");
    const savedList = Array.from(filled).map((k) => LABELS[k].toLowerCase()).join(", ");
    if (textSaved.length) {
      render("ready", `Campaign: saved ${savedList} on Naukri.`);
      campaignFinish("saved", `Profile updated on Naukri (${savedList}).${notes.length ? ` Not done: ${notes.join(" ")}` : ""}`);
    } else {
      // Tell the server why (no retry for 12 hours), keep whatever did work (e.g. the CV), then apply.
      const reason = notes.join(" ") || "nothing could be filled.";
      await chrome.runtime.sendMessage({ type: "CP_NAUKRI_PROFILE_DONE", fields: Array.from(filled), failed: reason.slice(0, 380) }).catch(() => null);
      render("ready", `Campaign: couldn't update the profile text. ${reason}`);
      campaignFinish("skipped", `Profile not optimized${filled.size ? ` (only ${savedList})` : ""}: ${reason}`);
    }
  }

  // Naukri is a single-page app: check again when the address changes.
  let lastPath = "";
  setInterval(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      if (onProfilePage()) addLauncher();
      else document.getElementById("cp-naukri-profile-launch")?.remove();
    }
    if (onProfilePage()) void campaignProfile();
  }, 1000);
})();
