// Naukri profile probe - maps naukri.com/mnjuser/profile so the "Optimize profile" filler (src/naukri/content_naukri_profile.js)
// can find each section's edit button and form field. Read-only: it NEVER clicks or types.
// 1. Open https://www.naukri.com/mnjuser/profile while logged in and paste this in the DevTools console.
// 2. During CONFIG.watchSeconds, open the editor of: Resume headline, Key skills, Profile summary, Career profile
//    (click their pencil icons yourself), look at each, then close it WITHOUT saving.
// It records titles, edit buttons, and each editor's fields and buttons (tag, type, class, placeholder, maxlength)
// but never any typed value, email or phone. Downloads ONE .json file; also kept in window.__cpNaukriProfile.
(async () => {
  const CONFIG = { watchSeconds: 150, everyMs: 500, ...(window.__cpNaukriProfileOptions || {}) };
  console.log("%cAutoApply CV - Naukri profile probe", "font-weight:700;color:#6d28d9");
  if (!/(^|\.)naukri\.com$/i.test(location.hostname) || !/^\/mnjuser\/profile/i.test(location.pathname)) {
    return console.error("Open https://www.naukri.com/mnjuser/profile first (logged in).");
  }
  const clean = (t) => String(t || "").replace(/\s+/g, " ").trim();
  const redact = (t) => clean(t).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>").replace(/(\+?\d[\d\s-]{8,}\d)/g, "<number>").slice(0, 120);
  const visible = (el) => {
    const r = el?.getBoundingClientRect?.();
    return Boolean(r && r.width > 0 && r.height > 0);
  };
  const desc = (el) =>
    el && {
      tag: el.tagName.toLowerCase(),
      id: el.id || undefined,
      cls: clean(el.className && typeof el.className === "string" ? el.className : "").slice(0, 160) || undefined,
      type: el.getAttribute("type") || undefined,
      name: el.getAttribute("name") || undefined,
      role: el.getAttribute("role") || undefined,
      aria: el.getAttribute("aria-label") || undefined,
      title: el.getAttribute("title") || undefined,
      placeholder: el.getAttribute("placeholder") || undefined,
      maxlength: el.getAttribute("maxlength") || undefined,
      contenteditable: el.getAttribute("contenteditable") || undefined,
      text: el.matches?.("input,textarea") ? undefined : redact(el.textContent).slice(0, 60) || undefined,
    };
  const path = (el) => {
    const parts = [];
    for (let n = el, i = 0; n && n !== document.body && i < 6; n = n.parentElement, i++) {
      parts.unshift(n.tagName.toLowerCase() + (n.id ? `#${n.id}` : "") + (typeof n.className === "string" && n.className ? "." + n.className.trim().split(/\s+/).slice(0, 2).join(".") : ""));
    }
    return parts.join(" > ");
  };

  const TITLES = [/resume headline/i, /key skills/i, /profile summary/i, /career profile/i, /employment/i, /education/i, /it skills/i, /personal details/i, /resume$/i];
  const sections = [];
  for (const el of document.querySelectorAll("h1,h2,h3,h4,span,div,p")) {
    if (!visible(el) || el.children.length > 3) continue;
    const t = clean(el.textContent);
    if (t.length > 40 || !TITLES.some((p) => p.test(t))) continue;
    let box = el;
    let edit = null;
    for (let i = 0; i < 6 && box && !edit; i++) {
      edit = box.querySelector?.("[class*='edit' i], [aria-label*='edit' i], [title*='edit' i]");
      if (!edit) box = box.parentElement;
    }
    sections.push({ title: t, titleEl: desc(el), titlePath: path(el), editButton: desc(edit), editPath: edit ? path(edit) : null, boxPath: box ? path(box) : null });
  }
  // The Resume ("Update resume") upload: every file input with the text around it, for the extension's CV upload.
  const fileInputs = Array.from(document.querySelectorAll("input[type='file']")).map((el) => {
    let box = el;
    const around = [];
    for (let i = 0; i < 6 && box; i++, box = box.parentElement) around.push(redact(box.textContent).slice(0, 80));
    const label = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
    return { ...desc(el), accept: el.getAttribute("accept") || undefined, visible: visible(el), path: path(el), label: label ? desc(label) : undefined, around };
  });
  const report = { url: location.pathname, at: new Date().toISOString(), viewport: [innerWidth, innerHeight], sections, fileInputs, editors: [] };
  console.log(`Found ${fileInputs.length} file input(s) (resume upload).`);
  console.log(`Found ${sections.length} section titles. Now open each editor (pencil) for ${CONFIG.watchSeconds}s, then close it without saving.`);

  const seen = new Set();
  const snap = () => {
    // Named pop-ups, plus the pop-up-like container (fixed position / form / drawer-like class) of any visible text
    // field outside the profile cards (Naukri's editor class names aren't known yet).
    const layers = Array.from(document.querySelectorAll("[class*='drawer' i], [class*='layer' i], [class*='modal' i], [class*='lightbox' i], [class*='popup' i], [role='dialog'], form")).filter(visible);
    for (const field of document.querySelectorAll("textarea, input[type='text'], input:not([type]), [contenteditable='true']")) {
      if (!visible(field) || field.closest("header, .nI-gNb-header")) continue;
      for (let box = field.parentElement, i = 0; box && box !== document.body && i < 12; box = box.parentElement, i++) {
        if (getComputedStyle(box).position === "fixed" || box.tagName === "FORM" || /drawer|layer|modal|lightbox|popup|overlay|dialog/i.test(String(box.className || ""))) {
          if (!layers.includes(box)) layers.push(box);
          break;
        }
      }
    }
    for (const layer of layers) {
      const fields = Array.from(layer.querySelectorAll("input, textarea, select, [contenteditable='true']")).filter(visible).map(desc);
      if (!fields.length) continue;
      const heading = redact(layer.querySelector("h1,h2,h3,h4,[class*='head' i],[class*='title' i]")?.textContent || "");
      const key = heading + "|" + fields.map((f) => f.tag + f.cls).join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      report.editors.push({
        heading,
        layer: desc(layer),
        layerPath: path(layer),
        fields,
        buttons: Array.from(layer.querySelectorAll("button, [role='button'], input[type='submit']")).filter(visible).map(desc).slice(0, 15),
        suggestions: Array.from(document.querySelectorAll("[class*='sugg' i], [role='listbox']")).filter(visible).map((s) => ({ ...desc(s), items: s.querySelectorAll("li,[role='option']").length })).slice(0, 5),
      });
      console.log("Recorded editor:", heading || "(no title)", `${fields.length} field(s)`);
    }
  };
  let stop = false;
  window.cpNaukriProfileStop = () => (stop = true);
  const end = Date.now() + CONFIG.watchSeconds * 1000;
  while (!stop && Date.now() < end) {
    snap();
    await new Promise((r) => setTimeout(r, CONFIG.everyMs));
  }
  window.__cpNaukriProfile = report;
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `naukri-profile-probe-${Date.now()}.json`;
  a.click();
  console.log("%cDone. Send the downloaded naukri-profile-probe-....json file.", "font-weight:700;color:#047857", report);
})();
