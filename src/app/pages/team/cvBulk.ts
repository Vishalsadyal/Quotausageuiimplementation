import { useSyncExternalStore } from 'react';
import { ApiError, teamApi } from './teamApi';

// Bulk CV upload that keeps running while the agency moves around the team dashboard (module-level store, not tied
// to a page). Each CV is matched to a candidate on the server (email, phone, then a clear name fit) and attached at
// once; the ones it can't place wait on the review page (/team/cvs) for the agency to pick the person.

export type CvItem = {
  key: string;
  file: File;
  state: 'waiting' | 'working' | 'attached' | 'unmatched' | 'error';
  candidateId?: string;
  name?: string;
  matchedBy?: string;
  onboarded?: boolean;
  missing?: string[];
  replaced?: boolean;
  message?: string;
  emails?: string[];
  phones?: string[];
  suggestions?: Array<{ id: string; name: string }>;
  /** false = trying again will not help (not a CV file, too big, unreadable). */
  retryable?: boolean;
};

type State = { items: CvItem[]; running: boolean; startedAt: number; finishedAt: number };
let state: State = { items: [], running: false, startedAt: 0, finishedAt: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  emit();
};
const patchItem = (key: string, p: Partial<CvItem>) => set({ items: state.items.map((i) => (i.key === key ? { ...i, ...p } : i)) });

export const CV_ACCEPT = '.pdf,.doc,.docx,.rtf,application/pdf,application/msword,application/rtf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const isCvFile = (f: File) => /\.(pdf|docx?|rtf)$/i.test(f.name);
const MAX_MB = 5;

type MatchResponse = {
  matched: boolean;
  matchedBy?: string;
  candidateId?: string;
  name?: string;
  onboarded?: boolean;
  missing?: string[];
  replaced?: boolean;
  emails?: string[];
  phones?: string[];
  suggestions?: Array<{ id: string; name: string }>;
};

async function send(item: CvItem, candidateId?: string) {
  patchItem(item.key, { state: 'working', message: '' });
  const fd = new FormData();
  // Plain file name: from a folder pick, the browser would otherwise send "Folder/name.pdf".
  fd.append('resume', item.file, item.file.name.split(/[\\/]/).pop() || item.file.name);
  fd.append('finishOnboarding', 'true');
  if (candidateId) fd.append('candidateId', candidateId);
  try {
    const r = await teamApi<MatchResponse>('/api/team/candidates/resume-match', { method: 'POST', body: fd });
    if (r.matched) {
      patchItem(item.key, {
        state: 'attached',
        candidateId: r.candidateId,
        name: r.name,
        matchedBy: r.matchedBy,
        onboarded: r.onboarded,
        missing: r.missing,
        replaced: r.replaced,
      });
    } else {
      patchItem(item.key, { state: 'unmatched', emails: r.emails, phones: r.phones, suggestions: r.suggestions || [] });
    }
  } catch (e) {
    // A file we can't read stays failed; a dropped connection, expired session or server error can be retried.
    const status = e instanceof ApiError ? e.status : 0;
    const retryable = !(status === 400 || status === 404 || status === 413 || status === 422);
    patchItem(item.key, { state: 'error', message: e instanceof Error ? e.message : 'Could not read this CV', retryable });
  }
}

let onDone: (() => void) | null = null;

/** Adds CVs to the queue and starts (or keeps) the background run. 4 at a time. */
export function startCvUpload(files: File[], whenDone?: () => void) {
  const fresh: CvItem[] = files.map((file, i) => {
    const bad = !isCvFile(file) ? 'Not a CV file (PDF, DOC or DOCX)' : file.size > MAX_MB * 1024 * 1024 ? `Bigger than ${MAX_MB} MB` : '';
    return { key: `${Date.now()}-${i}-${file.name}`, file, state: bad ? 'error' : 'waiting', message: bad, retryable: !bad };
  });
  if (whenDone) onDone = whenDone;
  const keepOld = state.running ? state.items : [];
  set({ items: [...keepOld, ...fresh], running: true, startedAt: state.running ? state.startedAt : Date.now(), finishedAt: 0 });
  if (keepOld.length) return; // the running workers pick the new ones up
  runQueue();
}

// 4 workers take "waiting" CVs until none are left.
function runQueue() {
  const worker = async () => {
    for (;;) {
      const next = state.items.find((i) => i.state === 'waiting');
      if (!next) return;
      patchItem(next.key, { state: 'working' });
      await send(next);
    }
  };
  void Promise.all([worker(), worker(), worker(), worker()]).then(() => {
    set({ running: false, finishedAt: Date.now() });
    onDone?.();
  });
}

/** CVs that failed for a reason worth trying again (network, session, server), not wrong type or too big. */
export const canRetry = (i: CvItem) => i.state === 'error' && i.retryable !== false;

/** "Retry failed": puts every retryable failed CV back in the queue (or just one, by key). */
export function retryFailed(key?: string) {
  const todo = state.items.filter((i) => canRetry(i) && (!key || i.key === key));
  if (!todo.length) return;
  set({ items: state.items.map((i) => (todo.includes(i) ? { ...i, state: 'waiting', message: '' } : i)) });
  if (state.running) return;
  set({ running: true, startedAt: Date.now(), finishedAt: 0 });
  runQueue();
}

/** The agency picked the person for a CV (unmatched, or to move it to someone else). */
export async function attachCvTo(key: string, candidateId: string) {
  const item = state.items.find((i) => i.key === key);
  if (item) await send(item, candidateId);
}

export function clearCvUpload() {
  if (state.running) return;
  set({ items: [], startedAt: 0, finishedAt: 0 });
}

export function useCvUpload() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function cvCounts(items: CvItem[]) {
  const c = { total: items.length, done: 0, attached: 0, unmatched: 0, error: 0, byName: 0 };
  for (const i of items) {
    if (i.state === 'attached') c.attached += 1;
    if (i.state === 'attached' && /name/.test(i.matchedBy || '')) c.byName += 1;
    if (i.state === 'unmatched') c.unmatched += 1;
    if (i.state === 'error') c.error += 1;
  }
  c.done = c.attached + c.unmatched + c.error;
  return c;
}

/** "about 40 sec left" from the average time per CV so far. */
export function timeLeft(startedAt: number, done: number, total: number) {
  if (!done) return 'working out time left…';
  const ms = ((Date.now() - startedAt) / done) * (total - done);
  return ms < 60000 ? `about ${Math.max(1, Math.round(ms / 1000))} sec left` : `about ${Math.round(ms / 60000)} min left`;
}

// Leaving the site mid-run would drop the CVs still waiting.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (state.running) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}
