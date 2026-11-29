// "Is someone actually using this tab?" for background refresh timers.
// A dashboard tab left open on an unattended PC stays document-visible all night, and its timers kept
// calling the server, which kept the database (Neon, sleeps after 5 idle minutes) awake and used up
// the monthly compute. Timers skip their refresh once nobody has touched the page for IDLE_AFTER_MS.

const IDLE_AFTER_MS = 15 * 60 * 1000;
const EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll", "focus"] as const;

let lastActivityAt = Date.now();
let listening = false;
const resumeListeners = new Set<() => void>();

function markActive() {
  const wasIdle = Date.now() - lastActivityAt >= IDLE_AFTER_MS;
  lastActivityAt = Date.now();
  if (wasIdle) resumeListeners.forEach((fn) => fn());
}

function ensureListening() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  let throttled = false;
  const onEvent = () => {
    if (throttled) return;
    throttled = true;
    window.setTimeout(() => (throttled = false), 2000);
    markActive();
  };
  for (const name of EVENTS) window.addEventListener(name, onEvent, { passive: true, capture: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") onEvent();
  });
}

/** True while the tab is visible and someone used it in the last 15 minutes. */
export function isUserActive(): boolean {
  if (typeof document === "undefined") return false;
  ensureListening();
  return document.visibilityState === "visible" && Date.now() - lastActivityAt < IDLE_AFTER_MS;
}

/** Runs `fn` when someone comes back after being idle (so a refresh can happen right away). Returns an unsubscribe. */
export function onUserReturn(fn: () => void): () => void {
  ensureListening();
  resumeListeners.add(fn);
  return () => resumeListeners.delete(fn);
}
