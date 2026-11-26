import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { CheckCircle2, ChevronDown, Copy, Loader2, LogIn, Puzzle, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { CHROME_STORE_URL } from 'src/lib/extension-store';
import { teamApi } from './teamApi';

// Team dashboard <-> extension (src/dashboard/dashboard-bridge.js): extension status, and opening a candidate's
// one-time login link in a private window. Falls back to a copyable link when the extension can't.

const NEEDED_VERSION = '3.10.0';

// Pop-ups render on <body>: a parent with backdrop-blur (the sticky header) would otherwise trap a fixed overlay
// inside itself instead of covering the screen.
function Portal({ children }: { children: ReactNode }) {
  return typeof document === 'undefined' ? null : createPortal(<div className="dashboard-compact">{children}</div>, document.body);
}

function newer(a: string, b: string) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return true;
}

function askExtension<T>(type: string, payload: Record<string, unknown> = {}, timeoutMs = 1500): Promise<(T & { ok: boolean }) | null> {
  return new Promise((resolve) => {
    const requestId = `${type}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const done = (value: (T & { ok: boolean }) | null) => {
      window.removeEventListener('message', onMessage);
      clearTimeout(timer);
      resolve(value);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.data?.type !== `${type}_ACK` || event.data?.requestId !== requestId) return;
      done(event.data);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    window.addEventListener('message', onMessage);
    window.postMessage({ type, requestId, ...payload }, window.location.origin);
  });
}

// stale = the extension is installed but this page lost its connection (the extension was reloaded or updated,
// e.g. after switching "Allow in Incognito"); a page reload fixes it.
export type ExtensionStatus =
  | { state: 'checking' }
  | { state: 'missing' }
  | { state: 'stale' }
  | { state: 'ready'; version: string; incognitoAllowed: boolean; upToDate: boolean };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// The extension's page script (dashboard-bridge.js) marks <html data-cp-bridge-ready="1"> when it loads.
const bridgeSeen = () => typeof document !== 'undefined' && document.documentElement.getAttribute('data-cp-bridge-ready') === '1';

export function useExtensionStatus() {
  const [status, setStatus] = useState<ExtensionStatus>({ state: 'checking' });
  const check = useCallback(async () => {
    // The page script loads after the page; give it up to 3 seconds to appear.
    for (let i = 0; i < 15 && !bridgeSeen(); i++) await wait(200);
    // The extension's background may be asleep: try three times with longer waits.
    for (const timeout of [2000, 3000, 4000]) {
      const res = await askExtension<{ version: string; incognitoAllowed: boolean }>('CP_WEB_TEAM_STATUS', {}, timeout);
      if (res?.ok) {
        setStatus({ state: 'ready', version: res.version, incognitoAllowed: Boolean(res.incognitoAllowed), upToDate: newer(res.version, NEEDED_VERSION) });
        return;
      }
      if (!bridgeSeen()) break;
      await wait(400);
    }
    setStatus({ state: bridgeSeen() ? 'stale' : 'missing' });
  }, []);
  useEffect(() => {
    void check();
    // Re-check when the person comes back from chrome://extensions.
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [check]);
  return { status, recheck: check };
}

// One shared check for every Login button on the page (not one per row).
let sharedStatus: ExtensionStatus = { state: 'checking' };
const sharedListeners = new Set<() => void>();
let sharedChecking: Promise<void> | null = null;
async function runSharedCheck() {
  if (sharedChecking) return sharedChecking;
  sharedChecking = (async () => {
    for (let i = 0; i < 15 && !bridgeSeen(); i++) await wait(200);
    let next: ExtensionStatus = { state: bridgeSeen() ? 'stale' : 'missing' };
    for (const timeout of [2000, 3000]) {
      const res = await askExtension<{ version: string; incognitoAllowed: boolean }>('CP_WEB_TEAM_STATUS', {}, timeout);
      if (res?.ok) {
        next = { state: 'ready', version: res.version, incognitoAllowed: Boolean(res.incognitoAllowed), upToDate: newer(res.version, NEEDED_VERSION) };
        break;
      }
      if (!bridgeSeen()) break;
    }
    sharedStatus = next;
    sharedListeners.forEach((l) => l());
  })().finally(() => {
    sharedChecking = null;
  });
  return sharedChecking;
}
const onSharedFocus = () => void runSharedCheck();
export function useSharedExtensionStatus() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    sharedListeners.add(l);
    if (sharedListeners.size === 1) {
      void runSharedCheck();
      window.addEventListener('focus', onSharedFocus);
    }
    return () => {
      sharedListeners.delete(l);
      if (!sharedListeners.size) window.removeEventListener('focus', onSharedFocus);
    };
  }, []);
  return { status: sharedStatus, recheck: runSharedCheck };
}

/**
 * Pop-up asking to allow private windows. Chrome has no permission prompt for this, so the button opens the
 * extension's own settings page (chrome://extensions/?id=...) where the "Allow in Incognito" switch is; the
 * status is checked again when the person comes back to this tab.
 */
export function AllowPrivateDialog({ onClose }: { onClose: () => void }) {
  const { status, recheck } = useExtensionStatus();
  const [opening, setOpening] = useState(false);
  const [opened, setOpened] = useState(false);
  const allowed = status.state === 'ready' && status.incognitoAllowed;

  useEffect(() => {
    if (!opened) return;
    const timer = setInterval(() => void recheck(), 2000);
    return () => clearInterval(timer);
  }, [opened, recheck]);

  const openSettings = async () => {
    setOpening(true);
    const res = await askExtension('CP_WEB_OPEN_EXT_SETTINGS', {}, 3000);
    setOpening(false);
    if (res?.ok) setOpened(true);
    else toast.error('Could not open the settings. Open chrome://extensions yourself and click Details on AutoApply CV.');
  };

  return (
    <Portal>
    <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative shrink-0 bg-gradient-to-br from-[#0F2A22] to-[#0E6B57] px-5 py-4 text-white">
          <button onClick={onClose} className="absolute right-3 top-3 rounded p-1 text-white/70 hover:text-white" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
            <Puzzle className="h-4 w-4" /> AutoApply CV extension
          </div>
          <h2 className="mt-0.5 text-lg font-extrabold">{allowed ? 'Private windows are on' : 'Allow private windows'}</h2>
        </div>
        {allowed ? (
          <div className="space-y-4 overflow-y-auto p-5">
            <p className="flex items-center gap-2 text-sm text-emerald-800">
              <CheckCircle2 className="h-5 w-5" /> Done. <b>Login</b> now opens each candidate in a private window, and the extension can apply there.
            </p>
            <button onClick={onClose} className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
              Continue
            </button>
          </div>
        ) : (
          <div className="space-y-3 overflow-y-auto p-5">
            <p className="text-sm text-gray-600">
              The <b>Login</b> button opens each candidate in a private window so you stay logged in here. Chrome needs your OK once:
            </p>
            <ol className="space-y-2.5 text-sm text-gray-800">
              <li className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">1</span>
                <span>Click <b>Open extension settings</b> below.</span>
              </li>
              <li className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">2</span>
                <span className="flex-1">
                  Scroll to <b>Allow in Incognito</b> and turn it on.
                  <span className="mt-2 flex items-center justify-between rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-700">
                    Allow in Incognito
                    <span aria-hidden="true" className="relative inline-block h-4 w-8 rounded-full bg-[#1a73e8]">
                      <span className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full bg-white" />
                    </span>
                  </span>
                </span>
              </li>
              <li className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">3</span>
                <span>Come back to this tab. It updates by itself.</span>
              </li>
            </ol>
            {opened ? (
              // After the settings page was opened: reload this page to pick up the new setting.
              <button
                onClick={() => window.location.reload()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <RefreshCw className="h-4 w-4" /> I've turned it on, reload
              </button>
            ) : (
              <button
                onClick={() => void openSettings()}
                disabled={opening || status.state === 'missing'}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {opening ? <Loader2 className="h-4 w-4 animate-spin" /> : <Puzzle className="h-4 w-4" />} Open extension settings
              </button>
            )}
            {status.state === 'missing' && (
              <p className="text-xs text-amber-800">
                The extension isn't connected in this browser.{' '}
                <a href={CHROME_STORE_URL} target="_blank" rel="noreferrer" className="font-semibold underline">
                  Install it
                </a>{' '}
                first, then reload this page.
              </p>
            )}
            {opened && (
              <button onClick={() => void openSettings()} className="w-full text-center text-xs font-semibold text-emerald-800 hover:underline">
                Open the settings again
              </button>
            )}
            <button onClick={onClose} className="w-full text-center text-xs font-semibold text-gray-500 hover:text-gray-800">
              Not now
            </button>
          </div>
        )}
      </div>
    </div>
    </Portal>
  );
}

/** Compact status for the header; when private windows are off, clicking it opens the pop-up. */
export function ExtensionChip() {
  const { status } = useExtensionStatus();
  const [ask, setAsk] = useState(false);
  if (status.state === 'checking') return null;
  const good = status.state === 'ready' && status.incognitoAllowed && status.upToDate;
  // Connected and ready: just the extension icon with a green tick. The full chip only appears when something needs fixing.
  if (good && status.state === 'ready') {
    return (
      <span
        title={`AutoApply CV extension ${status.version} connected`}
        aria-label="Extension connected"
        className="relative hidden h-8 w-8 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 md:inline-flex"
      >
        <Puzzle className="h-4 w-4" />
        <CheckCircle2 className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-white text-emerald-600" />
      </span>
    );
  }
  const text =
    status.state === 'stale'
      ? 'Extension updated: reload page'
      : status.state === 'missing'
      ? 'Extension not found'
      : !status.upToDate
        ? `Extension ${status.version}: update needed`
        : status.incognitoAllowed
          ? `Extension ${status.version}`
          : 'Extension: private windows off';
  const fixable = status.state === 'ready' && status.upToDate && !status.incognitoAllowed;
  return (
    <>
      <button
        type="button"
        onClick={() => (status.state === 'stale' ? window.location.reload() : fixable && setAsk(true))}
        title={good ? 'AutoApply CV extension connected' : fixable ? 'Click to allow private windows' : 'See the extension card on Overview'}
        className={`hidden md:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
          good ? 'cursor-default border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
        } ${fixable || status.state === 'stale' ? 'cursor-pointer' : ''}`}
      >
        <Puzzle className="h-3.5 w-3.5" /> {text}
        {fixable && <span className="underline">Fix</span>}
      </button>
      {ask && <AllowPrivateDialog onClose={() => setAsk(false)} />}
    </>
  );
}

/** What stops campaigns from running in this Chrome (null = all good, 'checking' = not known yet). */
export function extensionProblem(status: ExtensionStatus): null | 'checking' | 'missing' | 'stale' | 'old' | 'private' {
  if (status.state === 'checking') return 'checking';
  if (status.state === 'missing') return 'missing';
  if (status.state === 'stale') return 'stale';
  if (!status.upToDate) return 'old';
  if (!status.incognitoAllowed) return 'private';
  return null;
}

/** One row for checklists: extension found, up to date, private windows allowed; with the fix for each case. */
export function ExtensionCheckRow() {
  const { status, recheck } = useSharedExtensionStatus();
  const [ask, setAsk] = useState(false);
  const problem = extensionProblem(status);
  const text =
    problem === 'checking'
      ? 'Checking the AutoApply CV extension…'
      : problem === 'missing'
        ? 'The AutoApply CV extension is not installed in this Chrome.'
        : problem === 'stale'
          ? 'The extension was updated: reload this page.'
          : problem === 'old'
            ? `Extension ${status.state === 'ready' ? status.version : ''} is too old: update it to ${NEEDED_VERSION} or newer.`
            : problem === 'private'
              ? 'Private windows are off for the extension, so it cannot open candidates.'
              : `Extension ${status.state === 'ready' ? status.version : ''} connected, private windows allowed.`;
  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-xl px-3 py-2.5 text-sm ${
        problem === null ? 'bg-emerald-50 text-emerald-900' : problem === 'checking' ? 'bg-gray-50 text-gray-600' : 'bg-amber-50 text-amber-900'
      }`}
    >
      {problem === null ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : problem === 'checking' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Puzzle className="h-4 w-4 shrink-0" />}
      <span className="min-w-0 flex-1">{text}</span>
      {problem === 'missing' && (
        <>
          <a href={CHROME_STORE_URL} target="_blank" rel="noreferrer" className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700">
            Install
          </a>
          <button type="button" onClick={() => void recheck()} className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold hover:bg-amber-100">
            Check again
          </button>
        </>
      )}
      {problem === 'old' && (
        <a href={CHROME_STORE_URL} target="_blank" rel="noreferrer" className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700">
          Update
        </a>
      )}
      {problem === 'stale' && (
        <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700">
          Reload page
        </button>
      )}
      {problem === 'private' && (
        <button type="button" onClick={() => setAsk(true)} className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700">
          Fix
        </button>
      )}
      {ask && <AllowPrivateDialog onClose={() => setAsk(false)} />}
    </div>
  );
}

/** Overview card: what to fix so Login opens private windows. */
export function ExtensionCard() {
  const { status, recheck } = useExtensionStatus();
  const [ask, setAsk] = useState(false);
  const needsPrivate = status.state === 'ready' && status.upToDate && !status.incognitoAllowed;
  // Ask once per browser session when private windows are off.
  useEffect(() => {
    if (!needsPrivate) return;
    try {
      if (sessionStorage.getItem('cpAskedPrivate')) return;
      sessionStorage.setItem('cpAskedPrivate', '1');
    } catch {
      // storage blocked: still ask
    }
    setAsk(true);
  }, [needsPrivate]);
  if (status.state === 'checking') return null;
  if (needsPrivate) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>Private windows are off.</b> Allow them once so <b>Login</b> opens each candidate without logging you out here.
          </span>
        </div>
        <button onClick={() => setAsk(true)} className="shrink-0 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">
          Allow private windows
        </button>
        {ask && <AllowPrivateDialog onClose={() => { setAsk(false); void recheck(); }} />}
      </div>
    );
  }
  if (status.state === 'ready' && status.incognitoAllowed && status.upToDate) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm text-emerald-900">
        <CheckCircle2 className="h-4 w-4" /> Extension {status.version} connected. <b>Login</b> opens each candidate in a private window.
      </div>
    );
  }
  if (status.state === 'stale') {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-5 py-4 text-sm text-sky-900 sm:flex-row sm:items-center sm:justify-between">
        <span>
          <b>The extension was updated or restarted.</b> Reload this page to connect to it again.
        </span>
        <button onClick={() => window.location.reload()} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800">
          <RefreshCw className="h-4 w-4" /> Reload page
        </button>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 space-y-2">
      <div className="flex items-center gap-2 font-semibold">
        <ShieldAlert className="h-4 w-4" />
        {status.state === 'missing'
          ? 'AutoApply CV extension not found in this browser'
          : !status.upToDate
            ? `Extension ${status.version} is out of date (need ${NEEDED_VERSION} or newer)`
            : 'Private windows are off for the extension'}
      </div>
      {status.state === 'missing' ? (
        <p>
          Install it to apply for candidates and to open their logins in private windows.{' '}
          <a href={CHROME_STORE_URL} target="_blank" rel="noreferrer" className="font-semibold underline">
            Get the extension
          </a>
          . Already installed? Reload this page.
        </p>
      ) : !status.upToDate ? (
        <p>Open chrome://extensions, turn on Developer mode and click Update, or reinstall from the store.</p>
      ) : (
        <ol className="list-decimal pl-5 space-y-0.5">
          <li>
            Open <span className="font-mono">chrome://extensions</span> (copy it into the address bar).
          </li>
          <li>
            Click <b>Details</b> on AutoApply CV.
          </li>
          <li>
            Turn on <b>Allow in Incognito</b>, then come back here.
          </li>
        </ol>
      )}
      <button onClick={() => void recheck()} className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold">
        Check again
      </button>
    </div>
  );
}

// ── Which candidate is open in the private window (asked from the extension) ──────────────
// One shared poll for every Login button on the page: every 5 s while any button is shown, and on tab focus.
type PrivateState = { open: boolean; candidateId?: string; name?: string };
let privateState: PrivateState = { open: false };
const privateListeners = new Set<() => void>();
let privateTimer: number | null = null;

async function refreshPrivateWindow() {
  const res = await askExtension<PrivateState>('CP_WEB_PRIVATE_STATUS', {}, 2500);
  const next: PrivateState = res?.ok && res.open ? { open: true, candidateId: res.candidateId, name: res.name } : { open: false };
  if (next.open !== privateState.open || next.candidateId !== privateState.candidateId) {
    privateState = next;
    privateListeners.forEach((l) => l());
  }
}
const onPrivateFocus = () => void refreshPrivateWindow();

export function usePrivateWindow() {
  const [, force] = useState(0);
  useEffect(() => {
    const listener = () => force((n) => n + 1);
    privateListeners.add(listener);
    if (privateListeners.size === 1) {
      void refreshPrivateWindow();
      privateTimer = window.setInterval(() => void refreshPrivateWindow(), 5000);
      window.addEventListener('focus', onPrivateFocus);
    }
    return () => {
      privateListeners.delete(listener);
      if (!privateListeners.size) {
        if (privateTimer) window.clearInterval(privateTimer);
        privateTimer = null;
        window.removeEventListener('focus', onPrivateFocus);
      }
    };
  }, []);
  return { ...privateState, refresh: refreshPrivateWindow };
}

// Where the private window goes after logging in. The extension then logs in on the job site with the saved login.
const LOGIN_TARGETS = [
  { key: 'indeed', label: 'Indeed', url: 'https://in.indeed.com/', mark: 'i', bg: 'bg-[#003A9B]' },
  { key: 'naukri', label: 'Naukri', url: 'https://www.naukri.com/mnjuser/homepage', mark: 'N', bg: 'bg-[#2D6CDF]' },
  { key: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/jobs/', mark: 'in', bg: 'bg-[#0A66C2]' },
  { key: 'dashboard', label: 'Dashboard only', url: '', mark: '', bg: 'bg-emerald-700' },
] as const;
type LoginTarget = (typeof LOGIN_TARGETS)[number]['key'];
const LAST_TARGET_KEY = 'cpTeamLoginTarget';
function lastTarget(): LoginTarget {
  try {
    const v = localStorage.getItem(LAST_TARGET_KEY);
    return (LOGIN_TARGETS.some((t) => t.key === v) ? v : 'indeed') as LoginTarget;
  } catch {
    return 'indeed';
  }
}

/** Login button: opens the candidate's account in a private window (or shows a link to paste in one). */
/** notReady: setup steps still open (CV, onboarding, consent). Login stays off until they are all done. */
export function CandidateLoginButton({ candidateId, name, compact = false, notReady = [] }: { candidateId: string; name: string; compact?: boolean; notReady?: string[] }) {
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState<{ url: string; reason: string } | null>(null);
  const [askPrivate, setAskPrivate] = useState(false);
  const priv = usePrivateWindow();
  const isOpen = priv.open && priv.candidateId === candidateId;
  // What stops Login from opening a private window by itself: no extension, an old one, or private windows not allowed.
  const ext = useSharedExtensionStatus();
  const problem: null | 'missing' | 'stale' | 'old' | 'private' =
    ext.status.state === 'missing'
      ? 'missing'
      : ext.status.state === 'stale'
        ? 'stale'
        : ext.status.state === 'ready' && !ext.status.upToDate
          ? 'old'
          : ext.status.state === 'ready' && !ext.status.incognitoAllowed
            ? 'private'
            : null;

  // "Go to tab": bring this candidate's private window to the front.
  const goToTab = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await askExtension('CP_WEB_FOCUS_PRIVATE', { candidateId }, 3000);
    if (!res?.ok) {
      await priv.refresh();
      toast.error(`${name}'s private window is closed. Click Login to open it again.`);
    }
  };

  const [menu, setMenu] = useState<{ top: number; left: number } | null>(null);
  const [preferred, setPreferred] = useState<LoginTarget>('indeed');

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (menu) {
      setMenu(null);
      return;
    }
    setPreferred(lastTarget());
    const r = e.currentTarget.getBoundingClientRect();
    const width = 248;
    // Below the button, kept on screen; above it when there is no room below.
    const left = Math.min(Math.max(8, r.right - width), window.innerWidth - width - 8);
    const top = r.bottom + 300 > window.innerHeight ? Math.max(8, r.top - 300) : r.bottom + 6;
    setMenu({ top, left });
  };

  const linkFor = () => teamApi<{ url: string }>(`/api/team/candidates/${encodeURIComponent(candidateId)}/login-link`, { method: 'POST' });

  // "Copy login link": for another Chrome profile (to run several candidates at once).
  const copyLink = async () => {
    setMenu(null);
    setBusy(true);
    try {
      const { url } = await linkFor();
      try {
        await navigator.clipboard.writeText(url);
        toast.success(`Login link for ${name} copied. Paste it in the other Chrome profile within 2 minutes.`);
      } catch {
        setFallback({ url, reason: 'profile' });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create the login link');
    } finally {
      setBusy(false);
    }
  };

  const open = async (target: LoginTarget) => {
    setMenu(null);
    try {
      localStorage.setItem(LAST_TARGET_KEY, target);
    } catch {
      // not remembered
    }
    const site = LOGIN_TARGETS.find((t) => t.key === target)!;
    setBusy(true);
    try {
      const { url } = await linkFor();
      const res = await askExtension<{ reason?: string; error?: string }>('CP_WEB_OPEN_PRIVATE', { url, candidateId, name, siteUrl: site.url }, 4000);
      if (res?.ok) {
        const where = site.url ? ` with ${site.label}` : '';
        toast.success(
          priv.open && priv.candidateId && priv.candidateId !== candidateId
            ? `${name} opened${where}. The private window is now logged in as ${name} instead of ${priv.name || 'the previous candidate'}.`
            : `${name} opened in a private window${where}. Click Start in the extension sidebar to apply.`,
        );
        void priv.refresh();
      } else {
        setFallback({ url, reason: !res ? (bridgeSeen() ? 'stale' : 'missing') : res.reason === 'NOT_ALLOWED' ? 'not_allowed' : 'failed' });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create the login link');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!fallback) return;
    try {
      await navigator.clipboard.writeText(fallback.url);
      toast.success('Link copied. Paste it in a private window (Ctrl+Shift+N).');
    } catch {
      toast.error('Could not copy. Select the link and copy it.');
    }
  };

  if (isOpen) {
    return (
      <button
        onClick={(e) => void goToTab(e)}
        title={`${name} is open in the private window. Click to bring it to the front.`}
        className={
          compact
            ? 'inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2 py-1 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800'
            : 'inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800'
        }
      >
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-200" />
        </span>
        Go to tab
      </button>
    );
  }

  return (
    <>
      <button
        onClick={toggleMenu}
        disabled={busy || notReady.length > 0}
        aria-haspopup="menu"
        aria-expanded={Boolean(menu)}
        title={
          notReady.length
            ? `Finish ${name}'s setup first: ${notReady.join(', ')}`
            : priv.open && priv.name
            ? `Log in as ${name} in the private window (it is logged in as ${priv.name} now; that switches to ${name})`
            : `Log in as ${name} in a private window`
        }
        className={
          compact
            ? 'inline-flex items-center gap-1 rounded-md border border-emerald-700/30 bg-white px-2 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-400 disabled:hover:bg-white'
            : 'inline-flex items-center gap-2 rounded-lg border border-emerald-700/30 bg-white px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-400 disabled:hover:bg-white'
        }
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5" />} Login
        {problem ? (
          <span
            title={problem === 'missing' ? 'Extension not installed' : problem === 'private' ? 'Private windows not allowed for the extension' : problem === 'old' ? 'Extension needs an update' : 'Reload the page to reconnect the extension'}
            className="h-2 w-2 rounded-full bg-amber-500"
          />
        ) : null}
        <ChevronDown className="h-3 w-3 opacity-70" />
      </button>
      {menu && (
        <Portal>
          <div className="fixed inset-0 z-[65]" onClick={(e) => { e.stopPropagation(); setMenu(null); }} />
          <div
            role="menu"
            className="fixed z-[66] w-[248px] overflow-hidden rounded-xl border border-gray-200 bg-white py-1.5 shadow-2xl"
            style={{ top: menu.top, left: menu.left }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === 'Escape' && setMenu(null)}
          >
            {problem && (
              <div className={`mx-2 mb-1.5 rounded-lg px-2.5 py-2 text-xs ${problem === 'missing' ? 'bg-rose-50 text-rose-900' : 'bg-amber-50 text-amber-900'}`}>
                <div className="flex items-start gap-1.5 font-semibold">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {problem === 'missing'
                    ? 'Extension not installed'
                    : problem === 'private'
                      ? 'Private windows are not allowed yet'
                      : problem === 'old'
                        ? 'Extension needs an update'
                        : 'Extension lost its connection'}
                </div>
                <div className="mt-0.5 pl-5 text-[11px] opacity-90">
                  {problem === 'missing'
                    ? 'Install it to open candidates in a private window. Until then you get a link to copy.'
                    : problem === 'private'
                      ? 'Turn on "Allow in Incognito" for the extension so Login opens the window for you.'
                      : problem === 'old'
                        ? `Update to version ${NEEDED_VERSION} or newer (chrome://extensions, then Update).`
                        : 'Reload this page, then click Login again.'}
                </div>
                <div className="mt-1.5 pl-5">
                  {problem === 'missing' ? (
                    <a href={CHROME_STORE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700">
                      <Puzzle className="h-3 w-3" /> Install extension
                    </a>
                  ) : problem === 'private' ? (
                    <button
                      onClick={() => {
                        setMenu(null);
                        setAskPrivate(true);
                      }}
                      className="rounded-md bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                    >
                      Allow private windows
                    </button>
                  ) : problem === 'stale' ? (
                    <button onClick={() => window.location.reload()} className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-700">
                      <RefreshCw className="h-3 w-3" /> Reload page
                    </button>
                  ) : null}
                </div>
              </div>
            )}
            <div className="px-3 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Open {name.split(' ')[0]} in a private window with
            </div>
            {LOGIN_TARGETS.map((t) => (
              <button
                key={t.key}
                role="menuitem"
                onClick={() => void open(t.key)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-gray-800 hover:bg-emerald-50 focus:bg-emerald-50 focus:outline-none"
              >
                {t.mark ? (
                  <img src={`/brand/${t.key}.png`} alt="" width={24} height={24} className="h-6 w-6 rounded-md object-contain" />
                ) : (
                  <span className="grid h-6 w-6 place-items-center rounded-md bg-emerald-100 text-emerald-800">
                    <LogIn className="h-3.5 w-3.5" />
                  </span>
                )}
                <span className="flex-1 font-medium">{t.label}</span>
                {t.key === preferred && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500">Last used</span>}
              </button>
            ))}
            <div className="my-1.5 border-t border-gray-100" />
            <button
              role="menuitem"
              onClick={() => void copyLink()}
              className="flex w-full items-start gap-2.5 px-3 py-2 text-left text-sm text-gray-800 hover:bg-gray-50 focus:bg-gray-50 focus:outline-none"
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-gray-100 text-gray-700">
                <Copy className="h-3.5 w-3.5" />
              </span>
              <span>
                <span className="block font-medium">Copy login link</span>
                <span className="block text-xs text-gray-500">For another Chrome profile, to run several candidates at once</span>
              </span>
            </button>
          </div>
        </Portal>
      )}
      {fallback && (
        <Portal>
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/40 backdrop-blur-sm p-4" onClick={(e) => { e.stopPropagation(); setFallback(null); }}>
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900">Open {name} in a private window</h2>
              <button onClick={() => setFallback(null)} className="rounded p-1 text-gray-500 hover:text-gray-900" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-gray-600">
              {fallback.reason === 'profile'
                ? 'Copy this link and paste it in the address bar of the other Chrome profile. It logs that profile in as this candidate.'
                : fallback.reason === 'stale'
                ? 'The extension was updated or restarted, so this page lost its connection. Reload this page and click Login again, or use the link below.'
                : fallback.reason === 'missing'
                ? "The AutoApply CV extension isn't connected in this browser, so it can't open the private window for you."
                : fallback.reason === 'not_allowed'
                  ? 'The extension is not allowed in private windows yet.'
                  : "The extension couldn't open the private window."}{' '}
              Copy this link and paste it in a private window (<b>Ctrl+Shift+N</b>). It works once, for 2 minutes. Don't open it in this
              window: it would log you out of your own account.
            </p>
            <div className="flex gap-2">
              <input id="login-link-url" readOnly value={fallback.url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 font-mono text-xs" />
              <button onClick={() => void copy()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
                <Copy className="h-4 w-4" /> Copy
              </button>
            </div>
            {fallback.reason === 'not_allowed' && (
              <div className="flex flex-col gap-2 rounded-lg bg-amber-50 px-3 py-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                <span>Allow private windows once and Login opens them for you. The extension also needs this to apply jobs there.</span>
                <button onClick={() => setAskPrivate(true)} className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700">
                  Allow private windows
                </button>
              </div>
            )}
            {askPrivate && <AllowPrivateDialog onClose={() => setAskPrivate(false)} />}
          </div>
        </div>
        </Portal>
      )}
      {askPrivate && !fallback && (
        <AllowPrivateDialog
          onClose={() => {
            setAskPrivate(false);
            void ext.recheck();
          }}
        />
      )}
    </>
  );
}

// ── Campaign automatic mode: this Chrome profile's worker, started from the campaign page ─────────────────────
type WorkerState = {
  enabled?: boolean;
  status?: string;
  message?: string;
  updatedAt?: number;
  lastCheckAt?: number; // last time it asked the server for a task
  log?: { at: number; text: string }[];
  current?: {
    name: string;
    platform: string;
    submitted?: number;
    target: number;
    skipped?: number;
    failed?: number;
    step?: string;
    profileNeeded?: boolean;
    profileDone?: boolean;
    flag?: { event?: string; detail?: string } | null;
  } | null;
};

const WORKER_STEPS = ['Worker on', 'Find a candidate', 'Private window & sign-in', 'Job site login', 'Profile check', 'Applying'];

/** Which step the worker is on (0-5), and whether that step is stuck, from what the extension reports. */
function workerStage(w: WorkerState | null): { index: number; error: boolean } {
  if (!w?.enabled) return { index: -1, error: false };
  const cur = w.current;
  if (!cur) {
    if (w.status === 'blocked') return { index: 2, error: true }; // private windows not allowed
    return { index: 1, error: w.status === 'error' || w.status === 'needs_login' };
  }
  const step = String(cur.step || '').toLowerCase();
  if (cur.flag?.event === 'otp') return { index: 3, error: true };
  if (cur.flag?.event === 'no_hires' || cur.flag?.event === 'error') return { index: 5, error: true };
  if (/didn't work/.test(step)) return { index: 2, error: true };
  if ((cur.submitted || 0) > 0 || /applying|starting to apply|run didn't start|going to the job search/.test(step)) return { index: 5, error: /didn't start/.test(step) };
  if (/profile/.test(step)) return { index: 4, error: false };
  if (/logged in|logging in|naukri login|opening .* login/.test(step)) return { index: 3, error: false };
  if (/signed in as/.test(step)) return { index: 3, error: false };
  return { index: 2, error: false };
}

function WorkerProgress({ worker }: { worker: WorkerState }) {
  const { index, error } = workerStage(worker);
  const cur = worker.current;
  const log = (worker.log || []).slice(-6).reverse();
  return (
    <div className="mt-3 rounded-xl bg-white px-3 py-3 ring-1 ring-gray-200">
      <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-6" aria-label="Worker progress">
        {WORKER_STEPS.map((label, i) => {
          const state = i < index ? 'done' : i === index ? (error ? 'error' : 'now') : 'todo';
          return (
            <li key={label} className="min-w-0">
              <div
                className={`h-1.5 rounded-full ${
                  state === 'done' ? 'bg-emerald-500' : state === 'now' ? 'animate-pulse bg-sky-500' : state === 'error' ? 'bg-rose-500' : 'bg-gray-200'
                }`}
              />
              <div
                className={`mt-1.5 flex items-center gap-1 text-[11px] font-semibold leading-tight ${
                  state === 'done' ? 'text-emerald-700' : state === 'now' ? 'text-sky-700' : state === 'error' ? 'text-rose-700' : 'text-gray-400'
                }`}
              >
                {state === 'done' && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                {state === 'now' && <Loader2 className="h-3 w-3 shrink-0 animate-spin" />}
                {state === 'error' && <X className="h-3 w-3 shrink-0" />}
                <span className="truncate">{label}</span>
              </div>
            </li>
          );
        })}
      </ol>
      <p className={`mt-2.5 text-xs font-medium ${error ? 'text-rose-700' : 'text-gray-700'}`}>
        <span className="font-bold">Now:</span>{' '}
        {cur?.flag?.event === 'otp'
          ? `${cur.name}: Naukri asked for an OTP. This candidate is skipped and retried in 30 minutes.`
          : worker.message || 'Looking for a candidate…'}
      </p>
      {cur && (
        <div className="mt-2">
          <div className="flex justify-between text-xs font-semibold text-gray-800">
            <span>
              {cur.name} · {cur.platform === 'naukri' ? 'Naukri' : cur.platform}
            </span>
            <span className="tabular-nums text-emerald-800">
              {cur.submitted || 0}/{cur.target} applied
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5 text-center">
            {[
              ['Applied', cur.submitted || 0, 'text-emerald-700'],
              ['Left', Math.max(0, cur.target - (cur.submitted || 0)), 'text-gray-900'],
              ['Skipped', cur.skipped || 0, 'text-amber-700'],
              ['Failed', cur.failed || 0, 'text-rose-700'],
            ].map(([label, value, tone]) => (
              <div key={label as string} className="rounded-lg bg-gray-50 px-2 py-1.5">
                <div className={`text-base font-extrabold tabular-nums ${tone}`}>{value}</div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">{label}</div>
              </div>
            ))}
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${Math.min(100, Math.round(((cur.submitted || 0) / Math.max(1, cur.target)) * 100))}%` }} />
          </div>
        </div>
      )}
      {log.length > 0 && (
        <details className="mt-2.5 group">
          <summary className="cursor-pointer text-xs font-semibold text-gray-500 hover:text-gray-800">What happened (latest first)</summary>
          <ul className="mt-1.5 space-y-1">
            {log.map((entry, i) => (
              <li key={`${entry.at}-${i}`} className="flex gap-2 text-xs text-gray-600">
                <span className="shrink-0 tabular-nums text-gray-400">{new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                <span className="min-w-0">{entry.text}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/**
 * "Run in this Chrome": starts / stops the extension's campaign worker in this Chrome profile and shows what it
 * is doing (polled every 5 s). An older extension without campaign mode doesn't answer: then it says to reload it.
 */
export function CampaignWorkerCard() {
  const { status } = useSharedExtensionStatus();
  const problem = extensionProblem(status);
  const [worker, setWorker] = useState<WorkerState | null>(null);
  const [noSupport, setNoSupport] = useState(false);
  const [busy, setBusy] = useState(false);

  const ask = useCallback(async (action: 'status' | 'start' | 'stop' | 'skip') => {
    const res = await askExtension<{ worker?: WorkerState }>('CP_WEB_CAMPAIGN_WORKER', { action }, action === 'status' ? 2500 : 8000);
    if (!res) {
      setNoSupport(true);
      return null;
    }
    setNoSupport(false);
    setWorker(res.worker || {});
    return res.worker || {};
  }, []);

  useEffect(() => {
    if (problem) return;
    void ask('status');
    const t = window.setInterval(() => void ask('status'), 5000);
    return () => window.clearInterval(t);
  }, [ask, problem]);

  const toggle = async (action: 'start' | 'stop') => {
    setBusy(true);
    const w = await ask(action);
    setBusy(false);
    if (!w) toast.error('The extension did not answer. Reload it on chrome://extensions, then reload this page.');
    else if (action === 'start') toast.success('Worker started in this Chrome. It opens the first candidate in a private window.');
  };

  if (problem && problem !== 'checking') return <ExtensionCheckRow />;
  if (problem === 'checking') return null;

  const on = Boolean(worker?.enabled);
  const cur = on ? worker?.current : null;
  const tone = !on ? 'border-gray-200 bg-white' : worker?.status === 'error' || worker?.status === 'blocked' ? 'border-rose-200 bg-rose-50/60' : 'border-emerald-200 bg-emerald-50/60';
  return (
    <div className={`rounded-2xl border p-4 ${tone}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${on ? (cur ? 'animate-pulse bg-emerald-500' : 'bg-sky-500') : 'bg-gray-300'}`} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-gray-900">
            Worker in this Chrome: {on ? (cur ? 'applying' : worker?.status === 'idle' ? 'waiting' : worker?.status === 'error' || worker?.status === 'blocked' ? 'needs attention' : 'starting') : 'off'}
          </div>
          <div className="truncate text-xs text-gray-600">
            {noSupport
              ? 'This extension has no campaign mode yet: reload it on chrome://extensions (or update it), then reload this page.'
              : on
                ? worker?.current
                  ? `Working on ${worker.current.name}`
                  : worker?.lastCheckAt
                    ? `Last asked the server for a candidate ${Math.max(0, Math.round((Date.now() - worker.lastCheckAt) / 1000))}s ago (every 20 s while this page is open)`
                    : 'Starting…'
                : 'Start it to open candidates here one by one: private window, Naukri login, apply until the target.'}
          </div>
        </div>
        {!noSupport && (
          <div className="flex items-center gap-2">
            {cur && (
              <button type="button" onClick={() => void ask('skip')} className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                Skip candidate
              </button>
            )}
            <button
              type="button"
              onClick={() => void toggle(on ? 'stop' : 'start')}
              disabled={busy}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-60 ${
                on ? 'border border-rose-200 bg-white text-rose-700 hover:bg-rose-50' : 'bg-emerald-700 text-white hover:bg-emerald-800'
              }`}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {on ? 'Stop worker' : 'Start worker in this Chrome'}
            </button>
          </div>
        )}
      </div>
      {on && !noSupport && worker && <WorkerProgress worker={worker} />}
    </div>
  );
}
