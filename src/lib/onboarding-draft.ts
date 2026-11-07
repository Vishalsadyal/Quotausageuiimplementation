// A copy of the onboarding answers and screen in this browser, so a reload (e.g. "Refresh page"
// after installing the extension) or a later visit picks up exactly where the user left off.
// Many answers are only written to the account at the very end, so without this they were lost.

export type LocalOnboardingDraft = {
  step?: number;
  profile?: Record<string, unknown>;
  preferences?: Record<string, unknown>;
  savedAt?: string;
};

const PREFIX = "aacv:onboarding-draft:";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function readLocalOnboardingDraft(userId: string | null | undefined): LocalOnboardingDraft | null {
  if (!userId) return null;
  try {
    const raw = window.localStorage.getItem(PREFIX + userId);
    if (!raw) return null;
    const draft = JSON.parse(raw) as LocalOnboardingDraft;
    if (!draft || typeof draft !== "object") return null;
    const saved = Date.parse(String(draft.savedAt || ""));
    if (Number.isFinite(saved) && Date.now() - saved > MAX_AGE_MS) return null;
    return draft;
  } catch {
    return null;
  }
}

export function patchLocalOnboardingDraft(userId: string | null | undefined, patch: LocalOnboardingDraft) {
  if (!userId) return;
  try {
    const current = readLocalOnboardingDraft(userId) || {};
    window.localStorage.setItem(PREFIX + userId, JSON.stringify({ ...current, ...patch, savedAt: new Date().toISOString() }));
  } catch {
    // Private window / storage full: the account draft still works.
  }
}

export function clearLocalOnboardingDraft(userId: string | null | undefined) {
  if (!userId) return;
  try {
    window.localStorage.removeItem(PREFIX + userId);
  } catch {
    // ignore
  }
}
