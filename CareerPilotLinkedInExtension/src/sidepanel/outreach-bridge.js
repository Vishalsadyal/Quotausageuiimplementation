/*
 * Chrome side panel for the LinkedIn outreach widgets (WhatsApp, Email, comments): the same mirror as the Auto Apply
 * copilot (bridge.js), for the .cp-ow panel that is open in this tab.
 *
 * The widget still runs in the page, but off-screen (html.cp-ow-remote): Chrome's side panel shows a live copy and
 * sends clicks, typing and keys back; they are replayed on the real elements here. While the side panel is closed,
 * a pulsing tab on the right edge with a "Click here" bubble opens it (Chrome opens it only after a click).
 * "Show in the page instead" (side panel footer) puts the widget back in the page, with a "Side panel" button in
 * its header to come back. Its own setting (cpOwSidePanelMode, default on), separate from the jobs copilot's
 * cpSidePanelMode: an old "in the page" choice there (or a test run) must not keep outreach out of the side panel.
 *
 * Not used on pages that loaded as LinkedIn jobs pages: bridge.js owns the side panel there (one bridge per tab).
 * Off with no chrome.sidePanel (Edge, older Chrome), in private windows, and after "Show in the page instead"
 * (chrome.storage.local cpSidePanelMode = false).
 *
 * Loads after the outreach scripts (manifest.json).
 */
(() => {
  if (window.__cpOutreachSidePanelBridge) return;
  window.__cpOutreachSidePanelBridge = true;

  const MODE_KEY = "cpOwSidePanelMode";
  const SWITCH_ID = "cp-ow-to-sidepanel";
  let supported = false;
  let wanted = true;
  const ports = new Set();
  let observer = null;
  let observedPanel = null;
  let sendTimer = 0;
  let lastSent = "";

  // The jobs-page bridge (bridge.js) answers the side panel on pages that loaded as /jobs.
  const jobsBridge = () => Boolean(window.__cpSidePanelBridge);
  const panel = () => document.querySelector(".cp-ow.is-visible");
  // Side panel mode: the widget is never shown in the page.
  const remote = () => supported && wanted && !jobsBridge();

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
    document.documentElement.classList.toggle("cp-ow-remote", remote());
    // The widget is hidden in the page from the first paint (outreach_base.css) unless this says otherwise.
    document.documentElement.classList.toggle("cp-ow-inpage", !remote());
    renderSwitch();
    renderOpenButton();
  }

  /**
   * Side panel mode, a tool open, the side panel closed: the same "Open AutoApply CV" flag as the jobs pages
   * (bridge.js, styles in open-flag.css), pulsing, with its "Click here" bubble.
   */
  function renderOpenButton() {
    const show = remote() && !ports.size && Boolean(panel());
    let btn = document.getElementById("cp-sidepanel-open");
    let hint = document.getElementById("cp-sidepanel-hint");
    if (!show) {
      if (btn?.dataset.cpOw) btn.remove();
      if (hint?.dataset.cpOw) hint.remove();
      return;
    }
    const open = (e) => {
      e.preventDefault();
      e.stopPropagation();
      void message({ type: "CP_OPEN_SIDE_PANEL" }); // in the same turn as the click
    };
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "cp-sidepanel-open";
      btn.type = "button";
      btn.dataset.cpOw = "1";
      btn.title = "Open AutoApply CV in the Chrome side panel";
      const img = document.createElement("img");
      img.alt = "";
      img.src = chrome.runtime.getURL("icons/icon32.png");
      const label = document.createElement("span");
      label.textContent = "Open AutoApply CV";
      btn.append(img, label);
      btn.addEventListener("click", open);
      (document.body || document.documentElement).appendChild(btn);
    }
    btn.classList.add("cp-attention");
    if (!hint) {
      hint = document.createElement("button");
      hint.id = "cp-sidepanel-hint";
      hint.type = "button";
      hint.dataset.cpOw = "1";
      const title = document.createElement("strong");
      title.textContent = "Click here to open AutoApply CV";
      const sub = document.createElement("span");
      sub.textContent = "Your WhatsApp / Email outreach opens in the side panel";
      hint.append(title, sub);
      hint.addEventListener("click", open);
      (document.body || document.documentElement).appendChild(hint);
    }
  }

  /** "Side panel" in the widget header, while it is shown in the page (after "Show in the page instead"). */
  function renderSwitch() {
    document.querySelectorAll(`#${SWITCH_ID}`).forEach((b) => {
      if (!panel()?.contains(b)) b.remove();
    });
    const el = panel();
    if (!el || !supported || wanted || jobsBridge()) {
      el?.querySelector(`#${SWITCH_ID}`)?.remove();
      return;
    }
    if (el.querySelector(`#${SWITCH_ID}`)) return;
    const slot = el.querySelector(".cp-ow-head-right");
    if (!slot) return;
    const btn = document.createElement("button");
    btn.id = SWITCH_ID;
    btn.type = "button";
    btn.className = "cp-ow-to-sidepanel";
    btn.title = "Move this panel to Chrome's side panel, so it never covers LinkedIn";
    btn.textContent = "Side panel";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void message({ type: "CP_OPEN_SIDE_PANEL" }); // first, in the same turn as the click
      void chrome.storage.local.set({ [MODE_KEY]: true });
    });
    slot.insertBefore(btn, slot.firstChild);
  }

  // ---------------------------------------------------------------- snapshot -> side panel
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
    clone.querySelector(`#${SWITCH_ID}`)?.remove();
    return clone.innerHTML;
  }

  function sendSnapshot() {
    sendTimer = 0;
    if (!ports.size) return;
    const el = panel();
    const payload = el
      ? { type: "snapshot", site: "linkedin", kind: "outreach", panelId: el.id, url: location.href, className: el.className, html: serialize(el) }
      : {
          type: "empty",
          site: "linkedin",
          url: location.href,
          text: "Pick a tool. It works on this LinkedIn page and shows here.",
          tools: [
            { id: "whatsapp", label: "WhatsApp outreach", sub: "Message recruiters who post a phone number" },
            { id: "email", label: "Email outreach", sub: "Email recruiters who post an address" },
            { id: "commenter", label: "LinkedIn comments", sub: "Comment on hiring posts" },
          ],
        };
    const key = JSON.stringify([payload.panelId, payload.className, payload.html, payload.type]);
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
    lastSent = "";
    if (el) {
      observer = new MutationObserver(() => scheduleSnapshot());
      observer.observe(el, { subtree: true, childList: true, attributes: true, characterData: true });
    }
    renderSwitch();
    renderOpenButton();
    scheduleSnapshot(0);
  }

  // ---------------------------------------------------------------- side panel events -> real elements
  function resolvePath(path) {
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
    const el = (event.id && panel()?.querySelector(`#${CSS.escape(event.id)}`)) || resolvePath(event.path);
    if (!el) return;
    if (event.kind === "click") {
      // <summary> (Send only to, More tools): toggle the <details> here, the copy follows the snapshot.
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
    if (p.name !== "cp-sidepanel" || jobsBridge()) return;
    ports.add(p);
    lastSent = "";
    p.onMessage.addListener((msg) => {
      if (msg?.type === "event") replay(msg);
      else if (msg?.type === "hello") {
        lastSent = "";
        scheduleSnapshot(0);
      } else if (msg?.type === "open-tool" && /^(whatsapp|email|commenter)$/.test(msg.tool || "")) {
        // Same as opening it from the dashboard: the widgets show the tool named in the address.
        cpOwRememberModule(msg.tool);
        location.hash = `autoapply-module=${msg.tool}`;
        setTimeout(() => {
          watchPanel();
          scheduleSnapshot(0);
        }, 300);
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
    supported = Boolean(res?.supported) && !chrome.extension?.inIncognitoContext;
    const stored = await chrome.storage.local.get(MODE_KEY).catch(() => ({}));
    wanted = stored?.[MODE_KEY] !== false;
    console.info("[AutoApply] outreach side panel:", remote() ? "on" : "in the page", { supported, wanted, jobsPage: jobsBridge() });
    applyMode();
    watchPanel();
    // Widgets open and close as the user picks a tool; LinkedIn redraws the page as it navigates.
    setInterval(() => {
      if (document.hidden) return;
      watchPanel();
      renderSwitch();
      renderOpenButton();
    }, 1500);
  }

  // If anything goes wrong here, the widget shows in the page rather than staying hidden.
  start().catch((error) => {
    console.warn("[AutoApply] outreach side panel failed, showing in the page:", error);
    document.documentElement.classList.add("cp-ow-inpage");
  });
})();
