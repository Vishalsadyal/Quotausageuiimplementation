/*
 * Indeed - field tags (same idea as LinkedIn's src/linkedin/jobs/25b-field-tags.js)
 *
 * On Indeed's application form (smartapply.indeed.com) a small tag sits above every question:
 * the field type in plain words (Text, Number only, Date, Dropdown, Choose one, File upload…),
 * Required / Optional, its limits, and whether it is filled or Indeed shows an error.
 *
 * Tags are drawn in a shadow root, so their text is not part of the form (labels, answers and
 * step detection in content_indeed_run.js read the page exactly as before). Light: runs every
 * 900 ms only on the form site while the tab is visible, and only writes when a tag changes.
 * Alt+Shift+T hides / shows them (remembered in localStorage "cpFieldTags", like LinkedIn).
 */
(() => {
  if (!/^smartapply\./i.test(location.hostname)) return;
  const ATTR = "data-cp-field-tag";
  let enabled = true;
  try {
    enabled = localStorage.getItem("cpFieldTags") !== "0";
  } catch {
    // Storage blocked: tags stay on.
  }

  const clean = (text) => String(text || "").replace(/\s+/g, " ").trim();
  const short = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
  const visible = (el) => el && el.getBoundingClientRect().width > 0;
  const root = () => document.querySelector("main, #ia-container, [class*='ia-BasePage']") || document.body;

  function labelFor(el) {
    const byFor = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (byFor && !["radio", "checkbox"].includes(el.type)) return byFor;
    const legend = el.closest("fieldset")?.querySelector("legend");
    if (legend) return legend;
    const labelled = el.getAttribute("aria-labelledby");
    const byId = labelled && document.getElementById(labelled.split(/\s+/)[0]);
    return byId || byFor || null;
  }

  function errorText(el, box) {
    const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    const described = ids.map((id) => document.getElementById(id)).filter((n) => n && /error|invalid|required|please|must/i.test(n.className + " " + n.textContent));
    const alert = box?.querySelector?.("[role='alert'], [class*='error' i]");
    return clean(described.map((n) => n.textContent).join(" ") || (visible(alert) ? alert.textContent : ""));
  }

  function typeText(el, kind, options) {
    const opts = options.length && options.length <= 3 ? `: ${options.map((o) => short(o, 18)).join(" / ")}` : options.length ? `: ${options.length} options` : "";
    if (kind === "radio") return `Choose one${opts}`;
    if (kind === "checkbox") return options.length > 1 ? `Pick any${opts}` : "Checkbox";
    if (kind === "file") return "File upload";
    if (el.tagName === "SELECT") return `Dropdown${opts}`;
    if (el.tagName === "TEXTAREA") return "Long text";
    if (el.type === "date" || /^(mm|dd|yyyy)[/.-]/i.test(el.placeholder || "")) return el.placeholder ? `Date (${el.placeholder})` : "Date";
    if (el.type === "number" || el.inputMode === "numeric" || el.inputMode === "decimal") return "Number only";
    if (el.getAttribute("role") === "combobox" || el.getAttribute("aria-autocomplete") === "list") return "Type & pick";
    if (el.type === "email") return "Email";
    if (el.type === "tel") return "Phone";
    if (el.type === "url") return "Link (URL)";
    return "Text";
  }

  /** The question's own box: the smallest parent holding both the field and its label. */
  function blockOf(el, anchor) {
    if (!anchor || anchor === el) return el.parentElement || el;
    let node = el.parentElement;
    while (node && node !== document.body && !node.contains(anchor)) node = node.parentElement;
    return node && node !== document.body && node !== root() ? node : el.parentElement || el;
  }

  const TONE_COLOR = { ok: "#10b981", need: "#f59e0b", error: "#ef4444", optional: "#9ca3af" };
  const strips = new Map(); // tag host -> question box with the coloured side line

  /** Coloured line down the question's left side, same colour as its tag: the tag clearly belongs to it. No layout change. */
  function setStrip(block, tone) {
    if (!block) return;
    const shadow = `-8px 0 0 -4px ${TONE_COLOR[tone]}`;
    if (block.__cpStrip === shadow) return;
    if (block.__cpStrip === undefined) block.__cpOldShadow = block.style.boxShadow;
    block.__cpStrip = shadow;
    block.style.boxShadow = shadow;
  }

  function clearStrip(block) {
    if (!block || block.__cpStrip === undefined) return;
    block.style.boxShadow = block.__cpOldShadow || "";
    delete block.__cpStrip;
  }

  /** One entry per question: { anchor, block, tone, parts } */
  function readFields() {
    const out = [];
    const groups = new Map();
    for (const el of root().querySelectorAll("input, textarea, select")) {
      if (el.type === "hidden" || el.closest("#cp-linkedin-copilot-panel")) continue;
      if (el.type === "file") {
        const box = el.closest("fieldset, [role='group'], label, div");
        if (!visible(box)) continue;
        const label = labelFor(el) || box;
        const text = clean(label.textContent);
        const attached = /\.(pdf|docx?|rtf|txt|jpe?g|png)\b/i.test(box.textContent || "") || el.files?.length;
        const required = el.required || el.getAttribute("aria-required") === "true" || /\*\s*$|\brequired\b/i.test(text);
        out.push({ anchor: label, block: box, kind: "file", el, required, filled: Boolean(attached), error: errorText(el, box), options: [] });
        continue;
      }
      if (!visible(el)) continue;
      if (el.type === "radio" || el.type === "checkbox") {
        const key = el.name || el.closest("fieldset")?.id || el.id;
        const g = groups.get(key) || { kind: el.type, inputs: [] };
        g.inputs.push(el);
        groups.set(key, g);
        continue;
      }
      const anchor = labelFor(el) || el;
      const text = clean(anchor.textContent);
      const required = (el.required || el.getAttribute("aria-required") === "true" || /\*\s*$/.test(text)) && !/\(optional\)/i.test(text);
      const filled = el.tagName === "SELECT" ? el.selectedIndex > 0 || (el.selectedIndex === 0 && Boolean(el.value)) : Boolean(String(el.value || "").trim());
      const options = el.tagName === "SELECT" ? Array.from(el.options).filter((o) => o.value).map((o) => clean(o.textContent)) : [];
      out.push({ anchor, block: blockOf(el, anchor), kind: "single", el, required, filled, error: el.getAttribute("aria-invalid") === "true" ? errorText(el, el.closest("fieldset, div")) || "Indeed says this is not valid" : "", options });
    }
    for (const g of groups.values()) {
      const first = g.inputs[0];
      const box = first.closest("fieldset, [role='radiogroup'], [role='group']");
      const anchor = box?.querySelector("legend") || labelFor(first) || box || first;
      const text = clean(anchor.textContent);
      const required = (g.inputs.some((i) => i.required || i.getAttribute("aria-required") === "true") || /\*\s*$/.test(text)) && !/\(optional\)/i.test(text);
      const options = g.inputs.map((i) => clean(document.querySelector(`label[for="${CSS.escape(i.id || "x")}"]`)?.textContent || i.closest("label")?.textContent || i.value));
      const invalid = g.inputs.some((i) => i.getAttribute("aria-invalid") === "true");
      out.push({ anchor, block: box || blockOf(first, anchor), kind: g.kind, el: first, required, filled: g.inputs.some((i) => i.checked), error: invalid ? errorText(first, box) || "Indeed says this is not valid" : "", options });
    }
    return out;
  }

  function describe(f) {
    const parts = [typeText(f.el, f.kind, f.options), f.required ? "Required" : "Optional"];
    if (f.el.maxLength > 0 && f.kind === "single") parts.push(`max ${f.el.maxLength} chars`);
    if (f.el.min) parts.push(`min ${f.el.min}`);
    if (f.el.max && f.el.type !== "date") parts.push(`max ${f.el.max}`);
    let tone = "optional";
    if (f.error) {
      tone = "error";
      parts.push(`⚠ ${short(f.error, 70)}`);
    } else if (f.filled) {
      tone = "ok";
      parts.push(f.kind === "file" ? "✓ Attached" : "✓ Filled");
    } else {
      if (f.required) tone = "need";
      parts.push(f.kind === "file" && f.required ? "Attach it yourself" : "Empty");
    }
    return { tone, parts };
  }

  const STYLE = `
    :host { all: initial; display: block; margin: 6px 0 2px; }
    .t { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; max-width: 100%;
         font: 700 12px/1.4 -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
         padding: 3px 8px; border-radius: 6px; border: 1.5px solid; border-left-width: 4px; box-shadow: 0 1px 2px rgba(0,0,0,.1); box-sizing: border-box; }
    .s { opacity: .5; font-weight: 400; }
    .ok { color: #065f46; background: #d1fae5; border-color: #10b981; }
    .need { color: #92400e; background: #fef3c7; border-color: #f59e0b; }
    .error { color: #991b1b; background: #fee2e2; border-color: #ef4444; }
    .optional { color: #374151; background: #e5e7eb; border-color: #6b7280; }
    .b { font-weight: 700; color: #6941c6; }`;

  function render(host, info) {
    const key = `${info.tone}|${info.parts.join("|")}`;
    if (host.__cpKey === key) return;
    host.__cpKey = key;
    host.title = "AutoApply CV field tag (Alt+Shift+T hides tags)";
    const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
    shadow.textContent = "";
    const style = document.createElement("style");
    style.textContent = STYLE;
    const tag = document.createElement("span");
    tag.className = `t ${info.tone}`;
    const brand = document.createElement("span");
    brand.className = "b";
    brand.textContent = "CP";
    tag.appendChild(brand);
    for (const part of info.parts) {
      const sep = document.createElement("span");
      sep.className = "s";
      sep.textContent = "·";
      const text = document.createElement("span");
      text.textContent = part;
      tag.append(sep, text);
    }
    shadow.append(style, tag);
  }

  function refresh() {
    const live = new Set();
    if (enabled) {
      for (const f of readFields()) {
        const anchor = f.anchor;
        if (!anchor?.parentNode || live.has(anchor.__cpFieldTag)) continue;
        let host = anchor.__cpFieldTag;
        if (!host || host.nextSibling !== anchor) {
          host?.remove();
          host = document.createElement("span");
          host.setAttribute(ATTR, "1");
          anchor.parentNode.insertBefore(host, anchor);
          anchor.__cpFieldTag = host;
        }
        const info = describe(f);
        render(host, info);
        live.add(host);
        if (strips.get(host) && strips.get(host) !== f.block) clearStrip(strips.get(host));
        setStrip(f.block, info.tone);
        strips.set(host, f.block);
      }
    }
    for (const tag of document.querySelectorAll(`[${ATTR}]`)) if (!live.has(tag)) tag.remove();
    for (const [host, block] of strips) {
      if (live.has(host)) continue;
      clearStrip(block);
      strips.delete(host);
    }
  }

  setInterval(() => {
    if (document.hidden) return;
    try {
      refresh();
    } catch {
      // Visual aid only: never break the form.
    }
  }, 900);
  window.addEventListener("keydown", (event) => {
    if (!(event.altKey && event.shiftKey && event.key.toLowerCase() === "t")) return;
    enabled = !enabled;
    try {
      localStorage.setItem("cpFieldTags", enabled ? "1" : "0");
    } catch {
      // ignore
    }
    refresh();
  });
})();
