/**
 * Listens for "cp:extensionImported" (the extension saved new applications) without hammering the server.
 *
 * The extension can fire this every minute while it applies, usually while the dashboard sits in a background
 * tab. Each listener reloads something from the server (a Vercel function call and a database wake-up), so:
 *   - while the tab is hidden, nothing reloads; the reload happens once when the user comes back;
 *   - while visible, it reloads at most once per `minGapMs` (a burst of events becomes one trailing reload).
 * Returns the cleanup function for useEffect.
 */
export function onExtensionImported(callback: () => void, minGapMs = 60_000): () => void {
  if (typeof window === "undefined") return () => {};
  let lastRunAt = 0;
  let pending = false;
  let timer: number | null = null;

  const visible = () => document.visibilityState === "visible";
  const run = () => {
    pending = false;
    lastRunAt = Date.now();
    callback();
  };
  const runSoon = () => {
    if (!visible()) return; // stays pending until the tab is shown again
    const wait = lastRunAt + minGapMs - Date.now();
    if (wait <= 0) {
      run();
      return;
    }
    if (timer === null) {
      timer = window.setTimeout(() => {
        timer = null;
        if (pending && visible()) run();
      }, wait);
    }
  };
  const onImported = () => {
    pending = true;
    runSoon();
  };
  const onVisibility = () => {
    if (pending) runSoon();
  };

  window.addEventListener("cp:extensionImported", onImported);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    window.removeEventListener("cp:extensionImported", onImported);
    document.removeEventListener("visibilitychange", onVisibility);
    if (timer !== null) window.clearTimeout(timer);
  };
}
