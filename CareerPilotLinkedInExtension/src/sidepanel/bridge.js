/*
 * Chrome side panel bridge (LinkedIn, Naukri, Indeed, Upwork).
 *
 * Each site still builds its copilot sidebar (#PANEL_ID) in the page and runs everything from there, but
 * in side panel mode (html.cp-remote-panel) that sidebar is kept open off-screen. Chrome's side panel
 * (src/sidepanel/sidepanel.html) connects to this tab ("cp-sidepanel" port), shows a live copy of the
 * sidebar, and sends the user's clicks, typing and keys back; they are replayed on the real elements here.
 * So the page is never pushed aside or covered, and LinkedIn's dialogs never see a click outside them.
 *
 * Off when Chrome has no side panel (older Chrome / Edge) or the user chose "Show in the page"
 * (chrome.storage.local cpSidePanelMode = false).
 *
 * Loads after the site's own scripts (manifest.json) and shares their scope (PANEL_ID, TOGGLE_ID).
 */
(() => {
  if (window.__cpSidePanelBridge) return;
  window.__cpSidePanelBridge = true;

  const MODE_KEY = "cpSidePanelMode";
  const SITE = /naukri\.com$/.test(location.hostname)
    ? "naukri"
    : /indeed\.com$/.test(location.hostname)
      ? "indeed"
      : /upwork\.com$/.test(location.hostname)
        ? "upwork"
        : "linkedin";

  let supported = false;
  let wanted = true;
  // Every side panel connected to this tab (a reconnect can briefly overlap the old one).
  const ports = new Set();
  let observer = null;
  let observedPanel = null;
  let sendTimer = 0;
  let lastSent = "";
  let replaying = false;

  const panel = () => document.getElementById(PANEL_ID);
  const active = () => supported && wanted;

  function message(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          void chrome.runtime.lastError;
          resolve(res || null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  // ---------------------------------------------------------------- mode
  function applyMode() {
    const on = active();
    document.documentElement.classList.toggle("cp-remote-panel", on);
    document.documentElement.classList.toggle("cp-inpage-panel", !on);
    document.documentElement.classList.toggle("cp-remote-connected", on && ports.size > 0);
    if (on) keepPanelOpen();
    renderOpenButton();
    renderInPageSwitch();
  }

  /** The off-screen sidebar must stay "open": some sites only redraw an open sidebar. */
  function keepPanelOpen() {
    const el = panel();
    if (!el || !el.classList.contains("cp-sidebar-collapsed")) return;
    const toggle = document.getElementById(TOGGLE_ID);
    replaying = true;
    try {
      toggle?.click();
    } finally {
      replaying = false;
    }
    if (el.classList.contains("cp-sidebar-collapsed")) el.classList.remove("cp-sidebar-collapsed");
  }

  // An "Open AutoApply CV" tab on the middle of the right edge opens the side panel (Chrome only opens it
  // after a click).
  function renderOpenButton() {
    let btn = document.getElementById("cp-sidepanel-open");
    const show = active() && !ports.size && Boolean(panel());
    if (!show) {
      btn?.remove();
      return;
    }
    if (btn) return;
    btn = document.createElement("button");
    btn.id = "cp-sidepanel-open";
    btn.type = "button";
    btn.title = "Open AutoApply CV in the Chrome side panel";
    const img = document.createElement("img");
    img.alt = "";
    img.src = chrome.runtime.getURL("icons/icon32.png");
    const label = document.createElement("span");
    label.textContent = "Open AutoApply CV";
    btn.append(img, label);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void message({ type: "CP_OPEN_SIDE_PANEL" });
    });
    (document.body || document.documentElement).appendChild(btn);
  }

  // In-page mode: a small button in the sidebar header switches to the side panel.
  function renderInPageSwitch() {
    const el = panel();
    const existing = document.getElementById("cp-to-sidepanel");
    if (!supported || wanted || !el) {
      existing?.remove();
      return;
    }
    if (existing && el.contains(existing)) return;
    existing?.remove();
    const btn = document.createElement("button");
    btn.id = "cp-to-sidepanel";
    btn.type = "button";
    btn.textContent = "Open in side panel";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void message({ type: "CP_OPEN_SIDE_PANEL" });
      void chrome.storage.local.set({ [MODE_KEY]: true });
    });
    el.appendChild(btn);
  }

  // The site's own sidebar button would show the in-page sidebar: open the side panel instead.
  document.addEventListener(
    "click",
    (e) => {
      if (!active() || replaying) return;
      const toggle = e.target?.closest?.(`#${TOGGLE_ID}`);
      if (!toggle || !e.isTrusted) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void message({ type: "CP_OPEN_SIDE_PANEL" });
    },
    true
  );

  // ---------------------------------------------------------------- snapshot -> side panel
  /** The sidebar's HTML with what is typed / chosen right now (outerHTML alone has the first values). */
  function serialize(el) {
    const live = el.querySelectorAll("input, select, textarea");
    const clone = el.cloneNode(true);
    const copies = clone.querySelectorAll("input, select, textarea");
    live.forEach((node, i) => {
      const copy = copies[i];
      if (!copy) return;
      if (node.tagName === "SELECT") {
        [...copy.options].forEach((o, j) => {
          if (node.options[j]?.selected) o.setAttribute("selected", "");
          else o.removeAttribute("selected");
        });
      } else if (node.type === "checkbox" || node.type === "radio") {
        if (node.checked) copy.setAttribute("checked", "");
        else copy.removeAttribute("checked");
      } else if (node.tagName === "TEXTAREA") {
        copy.textContent = node.value;
      } else if (node.type !== "file" && node.type !== "password") {
        copy.setAttribute("value", node.value);
      }
      if (node.disabled) copy.setAttribute("disabled", "");
    });
    clone.querySelector("#cp-to-sidepanel")?.remove();
    return clone.innerHTML;
  }

  function sendSnapshot() {
    sendTimer = 0;
    if (!ports.size) return;
    const el = panel();
    const payload = el
      ? { type: "snapshot", site: SITE, url: location.href, className: el.className, html: serialize(el) }
      : { type: "empty", site: SITE, url: location.href };
    const key = JSON.stringify([payload.className, payload.html, payload.type]);
    if (key === lastSent) return;
    lastSent = key;
    for (const p of [...ports]) {
      try {
        p.postMessage(payload);
      } catch {
        dropPort(p);
      }
    }
  }

  function scheduleSnapshot(delay = 120) {
    if (!ports.size || sendTimer) return;
    sendTimer = window.setTimeout(sendSnapshot, delay);
  }

  function watchPanel() {
    const el = panel();
    if (el === observedPanel) return;
    observer?.disconnect();
    observedPanel = el;
    if (!el) {
      scheduleSnapshot(0);
      return;
    }
    observer = new MutationObserver(() => {
      if (active()) keepPanelOpen();
      scheduleSnapshot();
    });
    observer.observe(el, { subtree: true, childList: true, attributes: true, characterData: true });
    if (active()) keepPanelOpen();
    renderInPageSwitch();
    scheduleSnapshot(0);
  }

  // ---------------------------------------------------------------- side panel events -> real elements
  function resolve(path) {
    let node = panel();
    for (const index of Array.isArray(path) ? path : []) {
      node = node?.children?.[index];
      if (!node) return null;
    }
    return node;
  }

  function setNativeValue(el, value) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
  }

  function replay(event) {
    const el = (event.id && panel()?.querySelector(`#${CSS.escape(event.id)}`)) || resolve(event.path);
    if (!el) return;
    replaying = true;
    try {
      if (event.kind === "click") {
        el.click();
      } else if (event.kind === "value") {
        if (el.type === "checkbox" || el.type === "radio") el.checked = Boolean(event.checked);
        else setNativeValue(el, String(event.value ?? ""));
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (event.kind === "key") {
        const init = { key: event.key, code: event.code || event.key, bubbles: true, cancelable: true, shiftKey: Boolean(event.shiftKey) };
        el.dispatchEvent(new KeyboardEvent("keydown", init));
        el.dispatchEvent(new KeyboardEvent("keyup", init));
      } else if (event.kind === "link") {
        void message({ type: "CP_OPEN_TAB", url: event.href });
      }
    } finally {
      replaying = false;
    }
    scheduleSnapshot(60);
  }

  // ---------------------------------------------------------------- connection
  function dropPort(p) {
    ports.delete(p);
    lastSent = "";
    applyMode();
  }

  chrome.runtime.onConnect.addListener((p) => {
    if (p.name !== "cp-sidepanel") return;
    ports.add(p);
    lastSent = "";
    p.onMessage.addListener((msg) => {
      if (msg?.type === "event") replay(msg);
      else if (msg?.type === "hello") {
        lastSent = "";
        scheduleSnapshot(0);
      } else if (msg?.type === "in-page") {
        void chrome.storage.local.set({ [MODE_KEY]: false });
      }
    });
    p.onDisconnect.addListener(() => dropPort(p));
    applyMode();
    watchPanel();
    scheduleSnapshot(0);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !(MODE_KEY in changes)) return;
    wanted = changes[MODE_KEY].newValue !== false;
    applyMode();
  });

  async function start() {
    const res = await message({ type: "CP_SIDE_PANEL_SUPPORTED" });
    supported = Boolean(res?.supported);
    const stored = await chrome.storage.local.get(MODE_KEY).catch(() => ({}));
    wanted = stored?.[MODE_KEY] !== false;
    applyMode();
    watchPanel();
    // Sites add / remove their sidebar as the page changes (Naukri, Upwork).
    setInterval(() => {
      watchPanel();
      if (active()) keepPanelOpen();
      renderOpenButton();
      renderInPageSwitch();
    }, 1000);
  }

  void start();
})();
