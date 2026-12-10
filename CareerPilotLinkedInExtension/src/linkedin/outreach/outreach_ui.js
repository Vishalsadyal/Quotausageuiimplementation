/*
 * Shared UI helpers for the three outreach widgets (WhatsApp, Email, LinkedIn comments).
 * They build the same panel as the Auto Apply copilot: header + status badge, Start/Pause/Stop row,
 * Sent / Pending / Skipped / Activity tabs with counts, and a newest-first list of cards.
 * Styles: outreach_base.css (everything is scoped under .cp-ow).
 *
 * Loaded before the widget scripts (see manifest.json). All names start with cpOw to stay out of the
 * widgets' own scope.
 */

// A panel opens only when the user asks for it: the dashboard and popup buttons and the widgets' own searches
// put #autoapply-module=<tool> in the address. LinkedIn drops that marker as soon as you click around, so the
// choice is remembered for this tab. Closing a panel forgets it.
const CP_OW_MODULE_KEY = "cpOwModule";

function cpOwRequestedModule() {
  const found = /(?:autoapply-)?module=([a-z_]+)/.exec((window.location.hash || "").toLowerCase());
  try {
    if (found) {
      window.sessionStorage.setItem(CP_OW_MODULE_KEY, found[1]);
      return found[1];
    }
    // The jobs pages belong to the Auto Apply panel: a remembered outreach panel does not open over it.
    if (window.location.pathname.startsWith("/jobs")) return "";
    return window.sessionStorage.getItem(CP_OW_MODULE_KEY) || "";
  } catch {
    return found ? found[1] : "";
  }
}

function cpOwRememberModule(tool) {
  try {
    window.sessionStorage.setItem(CP_OW_MODULE_KEY, tool);
  } catch {
    // storage blocked: the panel then follows the address only
  }
}

function cpOwForgetModule() {
  try {
    window.sessionStorage.removeItem(CP_OW_MODULE_KEY);
  } catch {
    // nothing to forget
  }
}

const CP_OW_DASHBOARD_MESSAGES_URL = "https://www.autoapplycv.in/dashboard/jobs/linkedin/messages";

const CP_OW_ICONS = {
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  skip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.7-5.4A8.4 8.4 0 1 1 21 11.5Z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  comment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  coin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 10c0-1 1.1-1.7 2.5-1.7s2.5.7 2.5 1.7-1.1 1.5-2.5 1.7-2.5.7-2.5 1.7 1.1 1.7 2.5 1.7 2.5-.7 2.5-1.7"/></svg>',
  scroll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
};

function cpOwIcon(name) {
  return CP_OW_ICONS[name] || "";
}

/**
 * Default "skip posts that mention" words for the WhatsApp, Email and Comment tools (clear job-seeker signals only).
 * The dashboard starts with the same list (OutreachMessages.tsx) and overwrites it when the user saves their own.
 */
const CP_OW_DEFAULT_SKIP_KEYWORDS = ["open to work", "#opentowork", "looking for a job", "looking for a new job", "looking for new opportunities", "seeking new opportunities", "job seeker", "#jobseeker", "#fresherjobseeker"];

/**
 * First keyword from the user's "skip posts that mention" list that appears in `text`, or "".
 * Case-insensitive; a keyword made of letters/digits only matches as a whole word ("hire" does not match "hired").
 * `list` is an array or a comma-separated string.
 */
function cpOwMatchIgnoreKeyword(text, list) {
  const haystack = String(text || "").toLowerCase();
  const words = Array.isArray(list) ? list : String(list || "").split(",");
  for (const raw of words) {
    const keyword = String(raw || "").trim().toLowerCase();
    if (!keyword) continue;
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const left = /^[a-z0-9]/.test(keyword) ? "(?:^|[^a-z0-9])" : "";
    const right = /[a-z0-9]$/.test(keyword) ? "(?:[^a-z0-9]|$)" : "";
    if (new RegExp(left + escaped + right).test(haystack)) return keyword;
  }
  return "";
}

/**
 * The element that really scrolls the LinkedIn feed. Usually the page itself, but some LinkedIn layouts scroll
 * the feed inside a box (the page is exactly one screen tall), and then window.scrollTo() does nothing.
 * `hint` is a post element; its nearest scrollable parent is used when the page itself can't scroll.
 */
function cpOwScroller(hint) {
  const page = document.scrollingElement || document.documentElement;
  if (page.scrollHeight - page.clientHeight > 50) return page;
  for (let el = hint?.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const oy = getComputedStyle(el).overflowY;
    if ((oy === "auto" || oy === "scroll" || oy === "overlay") && el.scrollHeight - el.clientHeight > 50) return el;
  }
  // No post to start from: the biggest scrollable box on the page.
  let best = null;
  for (const el of document.querySelectorAll("main, [role='main'], main *, .scaffold-layout__main, #workspace, div")) {
    if (el.scrollHeight - el.clientHeight <= 50) continue;
    const oy = getComputedStyle(el).overflowY;
    if (oy !== "auto" && oy !== "scroll" && oy !== "overlay") continue;
    if (!best || el.clientHeight * el.clientWidth > best.clientHeight * best.clientWidth) best = el;
    if (best && best.clientHeight > window.innerHeight * 0.6) break;
  }
  return best || page;
}

/** Smooth while the tab is in front; instant when hidden (Chrome may skip smooth scrolling in background tabs). */
function cpOwScrollBehavior() {
  return document.hidden ? "auto" : "smooth";
}

/** Total scroll height of the feed (page or inner box). */
function cpOwScrollHeight(hint) {
  return cpOwScroller(hint).scrollHeight;
}

/** Scrolls the feed by `dy` pixels. */
function cpOwScrollByY(dy, hint) {
  cpOwScroller(hint).scrollBy({ top: dy, behavior: cpOwScrollBehavior() });
}

/** Scrolls the feed to `top` (default: the very bottom). */
function cpOwScrollToY(top, hint) {
  const s = cpOwScroller(hint);
  s.scrollTo({ top: top == null ? s.scrollHeight : top, behavior: cpOwScrollBehavior() });
}

/**
 * "Skip posts that mention" check for the WhatsApp and Email tools. The user's own words are matched against the
 * job title only ("sales" must not drop a Full Stack Developer post whose description mentions sales); the
 * job-seeker phrases ("open to work", "#opentowork"...) still look at the whole post, which has no title for them.
 * `title` is the title found in the post, or its first line when none was found.
 */
function cpOwSkipKeywordHit(postText, list, title) {
  const words = (Array.isArray(list) ? list : String(list || "").split(",")).map((w) => String(w || "").trim()).filter(Boolean);
  const seeker = new Set(CP_OW_DEFAULT_SKIP_KEYWORDS.map((w) => w.toLowerCase()));
  const wholePost = words.filter((w) => seeker.has(w.toLowerCase()));
  const titleOnly = words.filter((w) => !seeker.has(w.toLowerCase()));
  const inPost = cpOwMatchIgnoreKeyword(postText, wholePost);
  if (inPost) return { word: inPost, where: "post" };
  const inTitle = cpOwMatchIgnoreKeyword(title, titleOnly);
  return inTitle ? { word: inTitle, where: "title" } : null;
}

/** The job title for the skip check: the title found in the post, else the post's first line (max 120 chars). */
function cpOwTitleForSkip(foundTitle, body) {
  const t = String(foundTitle || "").trim();
  if (t) return t;
  const first = String(body || "").split(/\r?\n/).map((l) => l.trim()).find(Boolean) || "";
  return first.slice(0, 120);
}

/**
 * Marks a LinkedIn post in red when a tool skipped it, e.g. "WhatsApp found · skipped: job seeker".
 * Built with textContent (the reason can contain the user's own keyword) and inline styles (LinkedIn's CSS must not
 * restyle it). Safe to call on every scan: an identical badge is left alone, a different one is replaced.
 */
function cpOwMarkSkippedPost(postEl, { label, reason }) {
  if (!postEl || typeof postEl.insertBefore !== "function") return;
  const key = `${label}|${reason}`;
  const old = postEl.querySelector(":scope > .cp-ow-skip-badge");
  if (old) {
    if (old.getAttribute("data-key") === key) return;
    old.remove();
  }
  const badge = document.createElement("div");
  badge.className = "cp-ow-skip-badge";
  badge.setAttribute("data-key", key);
  badge.style.cssText =
    "display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:6px 12px;padding:6px 12px;border-radius:8px;" +
    "border:1px solid #fca5a5;background:#fef2f2;color:#b91c1c;font:12px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;";
  const title = document.createElement("strong");
  title.textContent = `⛔ ${label}`;
  const why = document.createElement("span");
  why.textContent = `· skipped: ${reason}`;
  badge.append(title, why);
  postEl.insertBefore(badge, postEl.firstChild);
}

function cpOwEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** The panel frame. `controls` and `foot` are HTML strings; `tabs` is [{ id, label }]. */
function cpOwShell({ id, title, subtitle, icon, tabs, controls = "", foot = "" }) {
  const tabHtml = tabs
    .map((t) => `<button type="button" class="cp-ow-tab" data-tab="${cpOwEscape(t.id)}"><span>${cpOwEscape(t.label)}</span><b class="cp-ow-count" data-count="${cpOwEscape(t.id)}" hidden>0</b></button>`)
    .join("");
  return `
    <div class="cp-ow" id="${cpOwEscape(id)}">
      <div class="cp-ow-head" data-drag>
        <div class="cp-ow-brand">
          <div class="cp-ow-orb">${cpOwIcon(icon)}</div>
          <div><div class="cp-ow-title">${cpOwEscape(title)}</div><div class="cp-ow-sub">${cpOwEscape(subtitle)}</div></div>
        </div>
        <div class="cp-ow-head-right">
          <span class="cp-ow-hires" data-hires role="button" tabindex="0" title="Hires left. Each message or comment costs 1. Click for plans and top-up.">${cpOwIcon("coin")}<b data-hires-text>-- Hires</b></span>
          <span class="cp-ow-badge" data-badge>Idle</span>
          <div class="cp-ow-actions">
            <button type="button" data-act="min" title="Minimize">&ndash;</button>
            <button type="button" data-act="max" title="Maximize">+</button>
            <button type="button" data-act="close" title="Close">&times;</button>
          </div>
        </div>
      </div>
      <div class="cp-ow-body">
        <div class="cp-ow-controls">${controls}</div>
        <div class="cp-ow-tabs">${tabHtml}</div>
        <div class="cp-ow-list" data-list aria-live="polite"></div>
        <div class="cp-ow-foot">${foot}</div>
      </div>
    </div>`;
}

/** kind: start | pause | stop | ghost | "" ; icon: a CP_OW_ICONS name or "". */
function cpOwButton({ id = "", label, kind = "", icon = "", title = "" }) {
  return `<button type="button" class="cp-ow-btn${kind ? ` is-${kind}` : ""}"${id ? ` id="${cpOwEscape(id)}"` : ""}${title ? ` title="${cpOwEscape(title)}"` : ""}>${icon ? cpOwIcon(icon) : ""}<span>${cpOwEscape(label)}</span></button>`;
}

/** Start / Pause / Stop row. Ids are `${prefix}-start`, `${prefix}-pause`, `${prefix}-stop`. */
function cpOwQuickRow(prefix, labels = {}) {
  return `<div class="cp-ow-quick">
    ${cpOwButton({ id: `${prefix}-start`, label: labels.start || "Start", kind: "start", icon: "play" })}
    ${cpOwButton({ id: `${prefix}-pause`, label: labels.pause || "Pause", kind: "pause", icon: "pause" })}
    ${cpOwButton({ id: `${prefix}-stop`, label: labels.stop || "Stop", kind: "stop", icon: "stop" })}
  </div>`;
}

/** kind: sent | skipped | error | "" . Everything is escaped here; pass plain text. */
function cpOwCard({ kind = "", icon = "sparkle", title = "", titleUrl = "", sub = "", reason = "", tag = "", time = "", actionsHtml = "" }) {
  const safeUrl = /^https:\/\/([a-z0-9-]+\.)*linkedin\.com\//i.test(titleUrl) ? titleUrl : "";
  const titleHtml = safeUrl ? `<a href="${cpOwEscape(safeUrl)}" target="_blank" rel="noopener noreferrer">${cpOwEscape(title)}</a>` : cpOwEscape(title);
  return `<div class="cp-ow-card${kind ? ` is-${kind}` : ""}">
    <span class="cp-ow-card-icon">${cpOwIcon(icon)}</span>
    <div class="cp-ow-card-main">
      <div class="cp-ow-card-title">${titleHtml}${tag ? `<span class="cp-ow-tag">${cpOwEscape(tag)}</span>` : ""}</div>
      ${sub ? `<div class="cp-ow-card-sub">${cpOwEscape(sub)}</div>` : ""}
      ${reason ? `<div class="cp-ow-card-reason">${cpOwEscape(reason)}</div>` : ""}
      ${actionsHtml ? `<div class="cp-ow-card-actions">${actionsHtml}</div>` : ""}
    </div>
    ${time ? `<span class="cp-ow-time">${cpOwEscape(time)}</span>` : ""}
  </div>`;
}

function cpOwBanner({ title, main, detail = "" }) {
  return `<div class="cp-ow-banner"><div class="cp-ow-banner-head"><span class="cp-ow-pulse"></span><span class="cp-ow-banner-title">${cpOwEscape(title)}</span></div><div class="cp-ow-banner-main">${cpOwEscape(main)}</div>${detail ? `<div class="cp-ow-banner-detail">${cpOwEscape(detail)}</div>` : ""}</div>`;
}

function cpOwWorking(text) {
  return `<div class="cp-ow-working"><span class="cp-ow-dot"></span><span class="cp-ow-dot"></span><span class="cp-ow-dot"></span> ${cpOwEscape(text)}</div>`;
}

/** The empty state. `text` may contain simple markup written by the widget (not user data). */
function cpOwEmpty(icon, text) {
  return `<div class="cp-ow-empty"><span>${cpOwIcon(icon)}</span><span>${text}</span></div>`;
}

/** A row of 3 or 4 live numbers: items = [{ id, label, value }]. Update with root.querySelector(`[data-stat="id"]`). */
function cpOwStats(items) {
  return `<div class="cp-ow-stats">${items.map((s) => `<div class="cp-ow-stat"><b data-stat="${cpOwEscape(s.id)}">${cpOwEscape(s.value ?? 0)}</b><span>${cpOwEscape(s.label)}</span></div>`).join("")}</div>`;
}

/** The line that points to where the messages and options are edited. */
// Expand "...see more" on posts so numbers/emails below the fold are in the text. Used by WhatsApp and Email.
function cpOwExpandSeeMore() {
  const seeMoreButtons = document.querySelectorAll(
    'button.feed-shared-inline-show-more-text__see-more-less-toggle, ' +
    'button.inline-show-more-text__button, ' +
    'button[aria-label*="see more" i], ' +
    'button[aria-label*="Show more" i], ' +
    'button.feed-shared-see-more, ' +
    'button[data-control-name="more_control"]'
  );

  for (const btn of seeMoreButtons) {
    if (btn.offsetParent !== null && !btn.hasAttribute('data-wa-expanded')) {
      try {
        btn.setAttribute('data-wa-expanded', 'true');
        btn.click();
      } catch (e) {}
    }
  }
}

// A message the user saved in the dashboard. The old built-in starter text (it carried this portfolio link)
// counts as no message: the background refuses to send it. Same rule as stripBuiltInOutreachText in background.js.
const CP_OW_OLD_STARTER_RE = /parveen-portfolio-xi\.vercel\.app|^Application for \{job_title\} - Parveen$/i;
function cpOwHasOwnText(text) {
  const t = String(text || "").trim();
  return t.length > 0 && !CP_OW_OLD_STARTER_RE.test(t);
}

function cpOwDashboardNote(text = "Your message and options are edited in your dashboard.", warn = false) {
  return `<div class="cp-ow-note${warn ? " is-warn" : ""}"><span>${cpOwEscape(text)}</span><a href="${CP_OW_DASHBOARD_MESSAGES_URL}" target="_blank" rel="noopener noreferrer">Edit messages</a></div>`;
}

/**
 * Wires a shell built with cpOwShell: drag by the header, minimize / maximize, tabs.
 * Returns a controller: { root, list, tab, setTab(id), setBadge(text, kind), setCount(id, n), setList(html), show(), hide() }
 * kind for setBadge: "run" | "pause" | "" .
 */
function cpOwInit(root, { defaultTab, onTab } = {}) {
  const head = root.querySelector("[data-drag]");
  const list = root.querySelector("[data-list]");
  const tabButtons = Array.from(root.querySelectorAll("[data-tab]"));
  const controller = {
    root,
    list,
    tab: defaultTab || (tabButtons[0] && tabButtons[0].dataset.tab) || "",
    setTab(id) {
      controller.tab = id;
      tabButtons.forEach((b) => b.classList.toggle("is-active", b.dataset.tab === id));
      if (typeof onTab === "function") onTab(id);
    },
    setBadge(text, kind = "") {
      const badge = root.querySelector("[data-badge]");
      if (!badge) return;
      badge.textContent = text;
      badge.className = `cp-ow-badge${kind ? ` is-${kind}` : ""}`;
    },
    setCount(id, n) {
      const el = root.querySelector(`[data-count="${id}"]`);
      if (!el) return;
      el.textContent = String(n);
      el.hidden = !(Number(n) > 0);
    },
    setList(html) {
      if (list) list.innerHTML = html;
    },
    show() {
      root.classList.add("is-visible");
    },
    hide() {
      root.classList.remove("is-visible");
    },
  };

  tabButtons.forEach((b) => b.addEventListener("click", () => controller.setTab(b.dataset.tab)));
  root.querySelector('[data-act="min"]')?.addEventListener("click", () => root.classList.toggle("is-minimized"));
  root.querySelector('[data-act="close"]')?.addEventListener("click", () => {
    root.classList.remove("is-visible");
    cpOwForgetModule();
  });
  root.querySelector('[data-act="max"]')?.addEventListener("click", () => {
    root.classList.remove("is-minimized");
    root.classList.toggle("is-maximized");
  });

  // Drag by the header (not from its buttons).
  if (head) {
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;
    const onMove = (event) => {
      if (!dragging) return;
      const left = Math.max(8, Math.min(window.innerWidth - 120, event.clientX - offsetX));
      const top = Math.max(8, Math.min(window.innerHeight - 80, event.clientY - offsetY));
      root.style.left = `${left}px`;
      root.style.top = `${top}px`;
      root.style.right = "auto";
      root.style.bottom = "auto";
    };
    const onUp = () => {
      dragging = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    head.addEventListener("mousedown", (event) => {
      if (event.target instanceof HTMLElement && event.target.closest("button")) return;
      if (root.classList.contains("is-maximized")) root.classList.remove("is-maximized");
      const rect = root.getBoundingClientRect();
      offsetX = event.clientX - rect.left;
      offsetY = event.clientY - rect.top;
      dragging = true;
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }

  controller.setTab(controller.tab);
  cpOwBindHires(root);
  return controller;
}

const CP_OW_UPGRADE_URL = "https://www.autoapplycv.in/dashboard/billing";

/**
 * Shows the Hires left in the header chip and keeps it live. The background rewrites `cpHiresBalance` after every
 * allowance check and every charge (one per message or comment), so the number drops as each one is sent,
 * and flashes "-1". It also asks for a fresh number now and whenever the tab becomes visible again.
 */
function cpOwBindHires(root) {
  const chip = root.querySelector("[data-hires]");
  const text = root.querySelector("[data-hires-text]");
  if (!chip || !text || typeof chrome === "undefined" || !chrome.storage) return;
  let last = null;
  let flashTimer = 0;
  // Click (or Enter) opens the plans / top-up page; it is the Upgrade button once the Hires run out.
  const openPlans = () => window.open(CP_OW_UPGRADE_URL, "_blank", "noopener");
  chip.addEventListener("click", openPlans);
  chip.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") openPlans();
  });
  const apply = (balance) => {
    if (!balance) return;
    chip.hidden = false;
    const n = Number(balance.spendable || 0);
    text.textContent = balance.unlimited ? "Unlimited" : n <= 0 ? "0 Hires · Upgrade" : `${n} ${n === 1 ? "Hire" : "Hires"}`;
    chip.classList.toggle("is-low", !balance.unlimited && n > 0 && n <= 3);
    chip.classList.toggle("is-empty", !balance.unlimited && n <= 0);
    if (!balance.unlimited && last !== null && n < last) {
      chip.setAttribute("data-delta", `-${last - n}`);
      chip.classList.remove("is-drop");
      void chip.offsetWidth; // restart the animation
      chip.classList.add("is-drop");
      window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => chip.classList.remove("is-drop"), 1700);
    }
    last = balance.unlimited ? null : n;
  };
  const refresh = () => {
    try {
      chrome.runtime.sendMessage({ type: "CP_OUTREACH_STATUS" }, () => void chrome.runtime.lastError);
    } catch {
      // extension reloaded: this page needs a refresh
    }
  };
  try {
    chrome.storage.local.get("cpHiresBalance", (data) => apply(data && data.cpHiresBalance));
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.cpHiresBalance) apply(changes.cpHiresBalance.newValue);
    });
  } catch {
    // storage unavailable
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
  });
  refresh();
}

/** "12:41:03" from an ISO string or a Date/number; empty when unknown. */
function cpOwClock(value) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** A job title fit to show and send, "" when the text isn't one. Same rules in background.js (cleanOutreachTitle). */
function cpOwCleanTitle(raw) {
  let title = String(raw || "")
    .replace(/(^|[\s,|/])#\S+/g, "$1") // hashtags ("#NodeJS #Java"), but not "C#"
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[^a-z0-9]+/i, "")
    .replace(/^(an?|the|our)\s+/i, "")
    .replace(/\s+(to|with|who|at|in|for|having|across|and join)\s.*$/i, "")
    .replace(/(\s+(job\s+)?role)+$/i, ""); // messages already say "the {job_title} role"
  if (title.length > 45) title = title.slice(0, 46).replace(/\s+\S*$/, "");
  title = title.replace(/[\s\-–:,.|/]+$/, "");
  if (!/[a-z]{2}/i.test(title) || /^(job|role|hiring post|(following|multiple|various|below|many)\b.*)$/i.test(title)) return "";
  return title;
}

/**
 * Saves leads as a CSV file. A Blob, not a "data:" link: a "#" in a job title ("#NodeJS") ended that link, so the file
 * stopped in the first row, before the email column. The first character makes Excel read it as UTF-8.
 */
function cpOwDownloadCsv(filename, headers, rows) {
  const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ── Job details from a hiring post + the "send only to" filters + Auto mode helpers ─────────────────────────────
// The same rules as the HR Contacts filters on the site (src/lib/hr-job-details.ts), so what the widget sends to
// and what HR Contacts shows agree. Rules only, no AI calls.

/** "remote" | "hybrid" | "onsite" | "" (not stated). */
function cpOwWorkMode(text) {
  const t = String(text || "").toLowerCase();
  if (/\bhybrid\b/.test(t)) return "hybrid";
  const remote = /\b(remote|work\s*from\s*home|wfh|fully\s+remote|remote\s*-?\s*first)\b/.test(t) && !/\bnot\s+remote\b|\bno\s+remote\b/.test(t);
  const onsite = /\b(on-?site|onsite|work\s*from\s*office|wfo|in-?office|office\s+based|on\s+site)\b/.test(t);
  if (remote && onsite) return "hybrid";
  if (remote) return "remote";
  if (onsite) return "onsite";
  return "";
}

/** { min, max } years asked for; min null when the post doesn't say. */
function cpOwExperience(text) {
  const t = String(text || "").toLowerCase().replace(/–|—/g, "-");
  const Y = "(?:\\+?\\s*)(?:yrs?|years?|yoe)";
  const range = t.match(new RegExp(`\\b(\\d{1,2}(?:\\.\\d)?)\\s*(?:-|to)\\s*(\\d{1,2}(?:\\.\\d)?)\\s*${Y}`));
  if (range) {
    const a = Math.floor(Number(range[1]));
    const b = Math.ceil(Number(range[2]));
    if (a <= b && b <= 40) return { min: a, max: b };
  }
  const plus = t.match(/\b(\d{1,2})\s*\+\s*(?:yrs?|years?|yoe)/);
  if (plus && Number(plus[1]) <= 40) return { min: Number(plus[1]), max: null };
  const single =
    t.match(new RegExp(`(?:experience|exp|minimum|min\\.?|at\\s+least)\\s*[:\\-]?\\s*(?:of\\s+)?(\\d{1,2})\\s*${Y}`)) ||
    t.match(new RegExp(`\\b(\\d{1,2})\\s*${Y}\\s*(?:of\\s+)?(?:experience|exp)`));
  if (single && Number(single[1]) <= 40) return { min: Number(single[1]), max: null };
  if (/\b(freshers?|entry[-\s]level|0\s*years?|graduates?\s+20\d\d|20\d\d\s+(?:grads?|graduates?|pass\s*outs?|batch))\b/.test(t)) return { min: 0, max: 1 };
  return { min: null, max: null };
}

/** Highest yearly pay the post mentions, in lakhs (LPA); null when it gives none. "6-10 LPA", "upto 8 lakhs", "₹40,000/month". */
function cpOwSalaryLpa(text) {
  const t = String(text || "").toLowerCase().replace(/–|—/g, "-");
  const values = [];
  for (const m of t.matchAll(/(\d{1,3}(?:\.\d{1,2})?)\s*(?:(?:-|to)\s*(\d{1,3}(?:\.\d{1,2})?)\s*)?(?:lpa|lakhs?|lacs?|l\.?p\.?a\.?|l\b)/g)) {
    const n = Number(m[2] || m[1]);
    if (n > 0 && n <= 300) values.push(n);
  }
  for (const m of t.matchAll(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d{4,6})\s*(?:\/-)?\s*(?:-\s*(?:₹|rs\.?)?\s*(\d{1,3}(?:,\d{2,3})+|\d{4,6})\s*)?(?:\/-)?\s*(?:per\s+month|\/\s*month|\/\s*m\b|p\.?m\.?\b|monthly|a\s+month)/g)) {
    const n = Number(String(m[2] || m[1]).replace(/,/g, ""));
    if (n >= 3000 && n <= 2500000) values.push(Math.round((n * 12) / 10000) / 10);
  }
  for (const m of t.matchAll(/(?:ctc|salary|package)[^.\n]{0,25}?(?:₹|rs\.?|inr)?\s*(\d{1,2}(?:,\d{2}){2},\d{3}|\d{6,8})(?!\s*(?:\/|per|p\.?m|month))/g)) {
    const n = Number(m[1].replace(/,/g, ""));
    if (n >= 100000 && n <= 30000000) values.push(Math.round(n / 10000) / 10);
  }
  return values.length ? Math.max(...values) : null;
}

/** Location from the post ("📍 Pune", "Location: Bengaluru"), else "". Shared rules with the site, shorter list. */
function cpOwLocation(text) {
  const CITIES = [
    [/\b(bangalore|bengaluru|blr)\b/i, "Bengaluru"], [/\b(mumbai|navi mumbai|thane)\b/i, "Mumbai"], [/\bpune\b/i, "Pune"],
    [/\b(hyderabad|secunderabad)\b/i, "Hyderabad"], [/\bchennai\b/i, "Chennai"], [/\b(gurgaon|gurugram)\b/i, "Gurugram"],
    [/\bnoida\b/i, "Noida"], [/\b(new delhi|delhi ncr|delhi)\b/i, "Delhi"], [/\b(kolkata|calcutta)\b/i, "Kolkata"],
    [/\bahmedabad\b/i, "Ahmedabad"], [/\bjaipur\b/i, "Jaipur"], [/\b(chandigarh|mohali|panchkula)\b/i, "Chandigarh"],
    [/\bindore\b/i, "Indore"], [/\b(kochi|cochin)\b/i, "Kochi"], [/\bcoimbatore\b/i, "Coimbatore"], [/\blucknow\b/i, "Lucknow"],
  ];
  const s = String(text || "");
  const labelled = s.match(/(?:📍|\blocation|\bjob\s+location|\bwork\s+location|\bbased\s+in)\s*[:\-–]?\s*([A-Za-z][A-Za-z .,/&()-]{1,60})/i);
  const found = [];
  const scan = (part) => { for (const [re, name] of CITIES) if (re.test(part) && !found.includes(name)) found.push(name); };
  if (labelled) scan(labelled[1]);
  if (!found.length) scan(s);
  return found.slice(0, 3).join(", ");
}

/** Everything the filters and the HR Contacts pool use, read once per post. */
function cpOwJobDetails(text) {
  const exp = cpOwExperience(text);
  return { workMode: cpOwWorkMode(text), expMin: exp.min, expMax: exp.max, salaryLpa: cpOwSalaryLpa(text), location: cpOwLocation(text) };
}

// The user's "send only to" choices, shared by the WhatsApp and Email widgets (chrome.storage.local cpOwPostFilters).
const CP_OW_FILTERS_KEY = "cpOwPostFilters";
const CP_OW_FILTER_DEFAULTS = { workMode: "any", myYears: "any", minLpa: "any", batch: "10" };
let cpOwFilters = { ...CP_OW_FILTER_DEFAULTS };
const cpOwFilterListeners = new Set();

const CP_OW_FILTER_FIELDS = [
  { key: "workMode", label: "Work mode", options: [["any", "Any work mode"], ["remote", "Remote only"], ["hybrid", "Hybrid or remote"], ["onsite", "On-site / office"]] },
  { key: "myYears", label: "My experience", options: [["any", "Any experience"], ["0", "Fresher"], ...[1, 2, 3, 4, 5, 6, 8, 10, 12, 15].map((n) => [String(n), `${n} year${n === 1 ? "" : "s"}`])] },
  { key: "minLpa", label: "Min salary", options: [["any", "Any salary"], ...[3, 5, 8, 10, 15, 20, 30].map((n) => [String(n), `${n}+ LPA`])] },
  { key: "batch", label: "Auto: send every", options: [["5", "5 found"], ["10", "10 found"], ["20", "20 found"]] },
];

/**
 * Why a post doesn't fit the user's filters ("not remote", "asks 5+ years"), or "" when it fits.
 * A post that says nothing about salary or experience is kept: most hiring posts don't say.
 */
function cpOwFilterReason(text, details) {
  const d = details || cpOwJobDetails(text);
  const f = cpOwFilters;
  if (f.workMode === "remote" && d.workMode !== "remote") return d.workMode ? `${d.workMode === "onsite" ? "on-site" : d.workMode}, not remote` : "work mode not stated (remote only)";
  if (f.workMode === "hybrid" && d.workMode !== "hybrid" && d.workMode !== "remote") return d.workMode ? "on-site, not hybrid / remote" : "work mode not stated (hybrid / remote only)";
  if (f.workMode === "onsite" && d.workMode === "remote") return "remote, not on-site";
  if (f.myYears !== "any" && d.expMin !== null) {
    const mine = Number(f.myYears);
    if (d.expMin > mine + 1) return `asks ${d.expMin}+ years, you have ${mine}`;
    if (d.expMax !== null && mine >= 3 && d.expMax < mine - 3) return `for ${d.expMin}-${d.expMax} years, you have ${mine}`;
  }
  if (f.minLpa !== "any" && d.salaryLpa !== null && d.salaryLpa < Number(f.minLpa)) return `pays up to ${d.salaryLpa} LPA, you want ${f.minLpa}+`;
  return "";
}

function cpOwFiltersActive() {
  return cpOwFilters.workMode !== "any" || cpOwFilters.myYears !== "any" || cpOwFilters.minLpa !== "any";
}

function cpOwBatchSize() {
  return Math.max(1, Number(cpOwFilters.batch) || 10);
}

/** The "Send only to" row: one line showing the current choices, the dropdowns open under it. Ids are `${prefix}-f-${key}`. */
function cpOwFiltersHtml(prefix) {
  const selects = CP_OW_FILTER_FIELDS.map(
    (f) => `<label class="cp-ow-filter"><span>${cpOwEscape(f.label)}</span><select id="${cpOwEscape(prefix)}-f-${f.key}" data-filter="${f.key}" class="cp-ow-select">${f.options
      .map(([v, l]) => `<option value="${cpOwEscape(v)}">${cpOwEscape(l)}</option>`)
      .join("")}</select></label>`
  ).join("");
  return `<details class="cp-ow-filterbox" data-filterbox>
    <summary><span class="cp-ow-filterbox-title">Send only to</span><span class="cp-ow-filterbox-sum" data-filters-summary></span><span class="cp-ow-filterbox-chev" aria-hidden="true"></span></summary>
    <div class="cp-ow-filters">${selects}</div>
    <div class="cp-ow-filter-hint" data-filters-hint></div>
  </details>`;
}

/** "Remote · Fresher · 8+ LPA · 10 per round" */
function cpOwFiltersSummary() {
  const label = (key) => {
    const field = CP_OW_FILTER_FIELDS.find((f) => f.key === key);
    const hit = field && field.options.find(([v]) => v === String(cpOwFilters[key]));
    return hit ? hit[1] : "";
  };
  const parts = [];
  if (cpOwFilters.workMode !== "any") parts.push(label("workMode").replace(/ only$/, ""));
  if (cpOwFilters.myYears !== "any") parts.push(label("myYears"));
  if (cpOwFilters.minLpa !== "any") parts.push(label("minLpa"));
  if (!parts.length) parts.push("All hiring posts");
  return `${parts.join(" · ")} · ${cpOwBatchSize()} per round`;
}

function cpOwFiltersHint() {
  return cpOwFiltersActive()
    ? "Posts that don't say the salary or experience are still sent to."
    : "Pick a work mode, your experience or a salary to send only to posts that fit.";
}

/** Wires the dropdowns in `root`; `onChange` runs after any change (here or in the other widget). */
function cpOwBindFilters(root, onChange) {
  const paint = () => {
    root.querySelectorAll("[data-filter]").forEach((el) => {
      el.value = cpOwFilters[el.getAttribute("data-filter")] ?? "any";
    });
    const hint = root.querySelector("[data-filters-hint]");
    if (hint) hint.textContent = cpOwFiltersHint();
    const sum = root.querySelector("[data-filters-summary]");
    if (sum) sum.textContent = cpOwFiltersSummary();
    root.querySelector("[data-filterbox]")?.classList.toggle("is-on", cpOwFiltersActive());
    const sub = root.querySelector("[data-auto-sub]");
    if (sub) sub.textContent = cpOwAutoSubText();
  };
  root.querySelectorAll("[data-filter]").forEach((el) =>
    el.addEventListener("change", () => {
      cpOwFilters = { ...cpOwFilters, [el.getAttribute("data-filter")]: el.value };
      try {
        chrome.storage.local.set({ [CP_OW_FILTERS_KEY]: cpOwFilters });
      } catch {
        // extension reloaded: kept for this page only
      }
      cpOwFilterListeners.forEach((fn) => fn());
    })
  );
  cpOwFilterListeners.add(() => {
    paint();
    if (typeof onChange === "function") onChange();
  });
  paint();
}

(function cpOwLoadFilters() {
  try {
    chrome.storage.local.get(CP_OW_FILTERS_KEY, (data) => {
      cpOwFilters = { ...CP_OW_FILTER_DEFAULTS, ...((data && data[CP_OW_FILTERS_KEY]) || {}) };
      cpOwFilterListeners.forEach((fn) => fn());
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[CP_OW_FILTERS_KEY]) return;
      cpOwFilters = { ...CP_OW_FILTER_DEFAULTS, ...(changes[CP_OW_FILTERS_KEY].newValue || {}) };
      cpOwFilterListeners.forEach((fn) => fn());
    });
  } catch {
    // storage unavailable: defaults
  }
})();

/**
 * Auto mode keeps the page light: a post that is done (sent, skipped, or with no contact) and already scrolled past
 * is folded away and its pictures / videos dropped. LinkedIn's own nodes are kept (only hidden), so its feed keeps working.
 */
function cpOwFoldPost(postEl) {
  if (!postEl || postEl.getAttribute("data-cp-folded") === "1") return false;
  try {
    postEl.querySelectorAll("video").forEach((v) => {
      try {
        v.pause();
        v.removeAttribute("src");
        v.load();
      } catch {
        // ignore
      }
    });
    postEl.querySelectorAll("img").forEach((img) => {
      img.removeAttribute("srcset");
      img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
    });
    postEl.style.display = "none";
    postEl.setAttribute("data-cp-folded", "1");
    return true;
  } catch {
    return false;
  }
}

/** Folds every post above the screen for which `isDone(post)` is true. Returns how many were folded. */
function cpOwFoldPostsAbove(posts, isDone) {
  let folded = 0;
  for (const post of posts) {
    if (post.getAttribute("data-cp-folded") === "1") continue;
    const rect = post.getBoundingClientRect();
    if (rect.bottom > -50) continue; // still on (or near) the screen
    if (isDone(post) && cpOwFoldPost(post)) folded++;
  }
  return folded;
}

// ── The WhatsApp / Email panel layout: 1 Find hiring posts → 2 Send automatically, everything else under "More tools" ──
// Ids stay the widget's own, so each widget wires its buttons as before. The Pause / Stop bar shows only while
// something runs (the widget toggles .is-busy on its root).
function cpOwOutreachControls({ channel, topHtml = "", search, autoId, filtersPrefix, run, moreButtons = "", moreChips = "", statsHtml = "" }) {
  return `
    ${topHtml}
    <section class="cp-ow-step">
      <div class="cp-ow-step-head"><b>1</b><span>Find hiring posts</span>
        <a class="cp-ow-step-link" href="${CP_OW_DASHBOARD_MESSAGES_URL}" target="_blank" rel="noopener noreferrer" title="Change the roles in these quick searches (your dashboard, Auto Apply > Messages)">Edit keywords</a>
      </div>
      <div class="cp-ow-search">
        <input type="text" id="${search.inputId}" class="cp-ow-input" placeholder="Type a role, e.g. react developer" autocomplete="off" data-search-channel="${channel}" />
        ${cpOwButton({ id: search.buttonId, label: "Search", icon: "search" })}
      </div>
      <div class="cp-ow-search-preview" data-search-preview hidden></div>
      <div class="cp-ow-chips cp-ow-chips-scroll" id="${search.chipsId}"></div>
    </section>
    <section class="cp-ow-step is-main">
      <div class="cp-ow-step-head"><b>2</b><span>Send automatically</span></div>
      ${cpOwFiltersHtml(filtersPrefix)}
      <button type="button" class="cp-ow-go" id="${autoId}">
        ${cpOwIcon("play")}<span>Start auto-send</span>
      </button>
      <div class="cp-ow-runbar">
        ${cpOwButton({ id: run.pauseId, label: "Pause", kind: "pause", icon: "pause" })}
        ${cpOwButton({ id: run.stopId, label: "Stop", kind: "stop", icon: "stop" })}
      </div>
    </section>
    ${statsHtml}
    <details class="cp-ow-more">
      <summary><span>More tools</span><em>Scan only, send found leads, export</em><i aria-hidden="true"></i></summary>
      <div class="cp-ow-more-grid">
        ${cpOwButton({ id: run.startId, label: "Scan feed only", icon: "search", title: "Collect contacts from the posts on screen without sending" })}
        ${moreButtons}
      </div>
      ${moreChips ? `<div class="cp-ow-chips cp-ow-more-chips">${moreChips}</div>` : ""}
    </details>`;
}

/** "Finds 10 recruiters, messages them one by one, then finds more." (follows the batch dropdown) */
function cpOwAutoSubText() {
  return `Finds ${cpOwBatchSize()} recruiters, messages them one by one, clears those posts, then finds more. You can keep working in other tabs.`;
}


/**
 * Quick-search chips: the outreach keywords saved in Auto Apply > Messages, else the user's job titles from Auto Apply
 * (cpSettings.searchTerms, synced with the rest of the profile). Users who never opened Messages had no chips at all.
 * The widgets re-render on the "cp-ow-titles" event once the titles are read or change.
 */
let cpOwJobTitles = [];
(function cpOwLoadJobTitles() {
  const apply = (cpSettings) => {
    const list = Array.isArray(cpSettings?.searchTerms) ? cpSettings.searchTerms : String(cpSettings?.searchTerms || "").split(/[,\n;|]+/);
    const next = [...new Set(list.map((t) => String(t || "").trim()).filter((t) => t && t.length <= 60))];
    if (next.join("|") === cpOwJobTitles.join("|")) return;
    cpOwJobTitles = next;
    document.dispatchEvent(new CustomEvent("cp-ow-titles"));
  };
  try {
    chrome.storage.local.get("cpSettings", (data) => {
      void chrome.runtime.lastError;
      apply(data && data.cpSettings);
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.cpSettings) apply(changes.cpSettings.newValue);
    });
  } catch {
    // extension reloaded: the page needs a refresh
  }
})();

function cpOwChipKeywords(targetKeywords, max = 8) {
  const own = (Array.isArray(targetKeywords) ? targetKeywords : []).map((k) => String(k || "").trim()).filter(Boolean);
  return (own.length ? own : cpOwJobTitles).slice(0, max);
}

/**
 * What a search box turns into: the role the user typed plus the words that find hiring posts with a contact.
 * "developer" -> "developer hiring whatsapp" (WhatsApp) / "developer hiring email" (Email). Words already there
 * ("hiring", "whatsapp", "mail", "vacancy"...) are not added again.
 */
function cpOwSearchQuery(raw, channel) {
  const q = String(raw || "").replace(/\s+/g, " ").trim();
  if (!q) return "";
  const words = [q];
  if (!/\b(hiring|hire|hires|vacanc(y|ies)|opening|openings|urgent requirement|we are looking)\b/i.test(q)) words.push("hiring");
  if (channel === "email") {
    if (!/\b(e-?mail|mail|gmail)\b/i.test(q)) words.push("email");
  } else if (channel === "wa" || channel === "whatsapp") {
    if (!/\b(whats\s*app|wa|call|contact)\b/i.test(q)) words.push("whatsapp");
  }
  return words.join(" ");
}

// The line under the search box: "Searches LinkedIn for: react developer hiring whatsapp" while the user types.
document.addEventListener("input", (e) => {
  const input = e.target instanceof HTMLInputElement && e.target.matches("[data-search-channel]") ? e.target : null;
  if (!input) return;
  const preview = input.closest(".cp-ow-step")?.querySelector("[data-search-preview]");
  if (!preview) return;
  const full = cpOwSearchQuery(input.value, input.getAttribute("data-search-channel"));
  preview.hidden = !full;
  preview.textContent = full ? `Searches LinkedIn for: “${full}” (newest first)` : "";
});
