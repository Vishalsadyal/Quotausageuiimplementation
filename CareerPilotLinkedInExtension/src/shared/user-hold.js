/**
 * Pause while you use the page (LinkedIn, Naukri, Indeed runs).
 *
 * When the user clicks, types, scrolls with the wheel or touches the page during a run, the run holds its next
 * step and a banner says so; it carries on by itself CP_USER_IDLE_MS after the last interaction. Asked for in
 * feedback (2026-11-07): the bot kept clicking while the user was typing on the same page.
 *
 * Only real input counts: events the extension makes itself (element.click(), dispatchEvent) have
 * isTrusted === false, and clicks / typing inside the extension's own panel (ids / classes starting "cp-")
 * are ignored, so Pause, Stop and answering a question in the panel don't hold the run.
 *
 *   cpHoldForUser()   true while the user is using the page (shows the banner), else false (hides it)
 *   cpWaitForUser()   resolves once the user has stopped (for code that awaits between steps)
 *   cpWaitForUserIn(getEl)  resolves once the user has stopped using that element (an open form)
 *   cpUserActiveWithin(ms)  the user did something in the last ms (stuck-run watchdogs skip then)
 */
const CP_USER_IDLE_MS = 6000;
let cpLastUserAt = 0;
let cpLastUserTarget = null;
let cpHoldBanner = null;
let cpHoldTimer = null;

function cpIsOwnUi(target) {
  const el = target && target.nodeType === 1 ? target : target?.parentElement;
  return Boolean(el?.closest?.('[id^="cp-"], [class^="cp-"], [class*=" cp-"]'));
}

// Each site tells this file how to see that its run is on (so the banner shows only during a run).
let cpRunActiveCheck = () => false;
function cpSetRunActiveCheck(check) {
  cpRunActiveCheck = typeof check === "function" ? check : () => false;
}

// "change": picking from a dropdown list sends no click or key to the page.
for (const type of ["keydown", "mousedown", "wheel", "touchstart", "change"]) {
  window.addEventListener(
    type,
    (event) => {
      if (!event.isTrusted || cpIsOwnUi(event.target)) return;
      cpLastUserAt = Date.now();
      cpLastUserTarget = event.target;
      // Say so at once; the run itself holds at its next step (a half-done application is finished first).
      let running = false;
      try {
        running = Boolean(cpRunActiveCheck());
      } catch {
        running = false;
      }
      if (running) cpHoldForUser();
    },
    { capture: true, passive: true },
  );
}

function cpUserActiveWithin(ms) {
  return Date.now() - cpLastUserAt < ms;
}

function cpRenderHoldBanner() {
  const left = Math.max(0, Math.ceil((CP_USER_IDLE_MS - (Date.now() - cpLastUserAt)) / 1000));
  if (!cpHoldBanner) {
    cpHoldBanner = document.createElement("div");
    cpHoldBanner.id = "cp-user-hold";
    cpHoldBanner.setAttribute("role", "status");
    cpHoldBanner.style.cssText = [
      "position:fixed", "top:12px", "left:50%", "transform:translateX(-50%)", "z-index:2147483647",
      "background:#1e1b4b", "color:#fff", "padding:8px 16px", "border-radius:999px", "font:600 13px/1.3 system-ui,sans-serif",
      "box-shadow:0 6px 20px rgba(0,0,0,.25)", "pointer-events:none", "max-width:calc(100vw - 32px)", "text-align:center",
    ].join(";");
    (document.body || document.documentElement).appendChild(cpHoldBanner);
  }
  cpHoldBanner.textContent = `⏸ AutoApply pauses while you use the page and continues ${left} s after you stop.`;
}

function cpHideHoldBanner() {
  clearInterval(cpHoldTimer);
  cpHoldTimer = null;
  cpHoldBanner?.remove();
  cpHoldBanner = null;
}

/** True while the user is using the page: the caller skips its step. Shows / refreshes the banner. */
function cpHoldForUser() {
  if (!cpUserActiveWithin(CP_USER_IDLE_MS)) {
    cpHideHoldBanner();
    return false;
  }
  cpRenderHoldBanner();
  // Count down on its own, and take the banner away when the user has stopped.
  if (!cpHoldTimer) {
    cpHoldTimer = setInterval(() => (cpUserActiveWithin(CP_USER_IDLE_MS) ? cpRenderHoldBanner() : cpHideHoldBanner()), 500);
  }
  return true;
}

/** Waits while the user is working inside one element, such as the open application form (2 minutes at most). */
async function cpWaitForUserIn(getElement) {
  const until = Date.now() + 120000;
  while (Date.now() < until) {
    const el = getElement();
    if (!el || !cpLastUserTarget || !el.contains(cpLastUserTarget)) return;
    const picking = cpLastUserTarget.tagName === "SELECT" && CSS.supports("selector(:open)") && cpLastUserTarget.matches(":open");
    if (picking) cpLastUserAt = Date.now();
    else if (!cpHoldForUser()) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

/** Waits until the user has stopped using the page (banner shown meanwhile). */
async function cpWaitForUser() {
  while (cpHoldForUser()) await new Promise((resolve) => setTimeout(resolve, 500));
}
