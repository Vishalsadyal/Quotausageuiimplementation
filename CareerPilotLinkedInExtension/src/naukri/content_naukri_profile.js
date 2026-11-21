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
  const LABELS = { headline: "Resume headline", summary: "Profile summary", keySkills: "Key skills", desiredRole: "Desired role", preferredLocations: "Preferred locations", noticePeriod: "Notice period" };

  function findSection(key) {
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
  function openForm() {
    const layers = Array.from(document.querySelectorAll("[class*='drawer' i], [class*='layer' i], [role='dialog'], form")).filter(visible);
    return layers[layers.length - 1] || document;
  }

  async function fillText(key, value) {
    const sec = findSection(key);
    if (!sec) return { ok: false, why: `Couldn't find "${LABELS[key]}" on this page.` };
    sec.edit.click();
    await wait(700);
    const form = openForm();
    const field = await waitForField("textarea, [contenteditable='true'], input[type='text']", form);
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
    const sec = findSection("keySkills");
    if (!sec) return { ok: false, why: 'Couldn\'t find "Key skills" on this page.' };
    sec.edit.click();
    await wait(700);
    const form = openForm();
    const input = await waitForField("input[type='text'], input:not([type])", form);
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
        ["headline", profile.headline],
        ["summary", profile.summary],
        ["keySkills", profile.keySkills.join(", ")],
        ["desiredRole", profile.desiredRole],
        ["preferredLocations", profile.preferredLocations.join(", ")],
        ["noticePeriod", profile.noticePeriod],
      ].filter(([, v]) => v);
      body = `<div style="padding:12px 14px">
        <p style="margin:0 0 10px;color:#4b5563">Fill each part into Naukri, check it, and press <b>Save</b> on Naukri. Filling doesn't work for a part? Use <b>Copy</b> and paste it.</p>
        ${rows
          .map(([k, v]) => {
            const canFill = k === "headline" || k === "summary" || k === "keySkills";
            return `<div style="border:1px solid ${filled.has(k) ? "#a7f3d0" : "#e5e7eb"};background:${filled.has(k) ? "#ecfdf5" : "#fafafa"};border-radius:10px;padding:8px 10px;margin-bottom:8px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <b style="font-size:12px">${LABELS[k]}${filled.has(k) ? " ✓" : ""}</b>
                <span style="display:flex;gap:4px">
                  ${canFill ? `<button data-cp="fill" data-k="${k}" style="border:0;background:#6d28d9;color:#fff;border-radius:8px;padding:3px 8px;font-size:11px;font-weight:700;cursor:pointer">Fill</button>` : ""}
                  <button data-cp="copy" data-k="${k}" style="border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:3px 8px;font-size:11px;font-weight:600;cursor:pointer">Copy</button>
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
    if (kind === "fill") {
      btn.textContent = "…";
      const r = k === "keySkills" ? await fillSkills(profile.keySkills) : await fillText(k, profile[k]);
      if (r.ok) filled.add(k);
      render("ready", r.ok ? `${LABELS[k]} filled${r.note ? ` (${r.note})` : ""}. Check it and press Save on Naukri.` : `${r.why} Use Copy instead.`);
      return;
    }
    if (kind === "done") {
      const res = await chrome.runtime.sendMessage({ type: "CP_NAUKRI_PROFILE_DONE", fields: Array.from(filled) }).catch(() => null);
      render("ready", res?.ok ? "Done. The dashboard now shows this profile as optimized." : "Couldn't tell the dashboard. Try again in a moment.");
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
  // Naukri is a single-page app: check again when the address changes.
  let lastPath = "";
  setInterval(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      if (onProfilePage()) addLauncher();
      else document.getElementById("cp-naukri-profile-launch")?.remove();
    }
  }, 1000);
})();
