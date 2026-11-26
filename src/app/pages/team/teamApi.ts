import { useOutletContext } from 'react-router';

// Shared types and fetch helper for the team dashboard (/team, src/app/layouts/TeamLayout.tsx).

export type TeamCandidateRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  targetRoles: string;
  /** Finished their own onboarding (roles, city, experience, answers). */
  onboarded: boolean;
  /** When the extension last filled their Naukri profile (null = not yet). */
  naukriOptimizedAt?: string | null;
  cvInDrive?: boolean; // CV file saved in the company Google Drive
  city: string;
  experienceYears: string;
  status: 'active' | 'paused';
  consent: boolean;
  hasResume: boolean;
  dailyCap: number;
  /** Staff member who works on this candidate (null = unassigned). */
  assignedTo?: { id: string; name: string } | null;
  applied: { today: number; week: number; total: number; lastAppliedAt: string | null };
  createdAt: string;
};

export type TeamData = {
  team: {
    id: string;
    name: string;
    candidateLimit: number;
    dailyApplyCap: number;
    status: 'active' | 'paused';
    active: boolean;
    planExpiresAt: string | null;
    contactEmail: string;
    contactPhone: string;
    website: string;
    whiteLabel: boolean;
    brandName: string;
    brandColor: string;
    logoUrl: string | null;
  };
  totals: {
    candidates: number;
    active: number;
    appliedToday: number;
    appliedWeek: number;
    appliedTotal: number;
    targetToday: number;
    needsSetup: number;
  };
  /** Applications per day, last 7 India days, oldest first. */
  daily: Array<{ date: string; count: number }>;
  /** Who is looking: owner, manager (all candidates) or recruiter (assigned only). */
  viewer?: { role: 'owner' | 'manager' | 'recruiter'; memberId: string | null; name: string };
  seats?: { total: number; used: number };
  /** Active staff, for assigning candidates (empty for recruiters). */
  members?: Array<{ id: string; name: string; role: string }>;
  candidates: TeamCandidateRow[];
};

export type TeamOutlet = { data: TeamData; reload: () => Promise<void> };

export function useTeam() {
  return useOutletContext<TeamOutlet>();
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

// The login session (access cookie) runs out after a while. On a 401 the session is renewed once and the request
// is sent again. One renewal at a time for every caller: the refresh token rotates, so two parallel renewals (e.g.
// 4 CV uploads hitting 401 together) would make the second one fail and log the user out.
let refreshing: Promise<boolean> | null = null;
function renewSession() {
  if (!refreshing) {
    refreshing = fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        // Let requests that started just before the renewal reuse it, then allow a new one later.
        window.setTimeout(() => (refreshing = null), 5000);
      });
  }
  return refreshing;
}

export async function teamApi<T>(url: string, init?: RequestInit): Promise<T> {
  const isForm = init?.body instanceof FormData;
  const send = () =>
    fetch(url, {
      credentials: 'include',
      ...(isForm ? {} : { headers: { 'Content-Type': 'application/json' } }),
      ...init,
    });
  let res = await send();
  if (res.status === 401 && !url.startsWith('/api/auth/') && (await renewSession())) res = await send();
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new ApiError(body?.message || 'Request failed', res.status, body?.errorCode);
  return body.data as T;
}

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export const fmtRelative = (iso: string | null | undefined) => {
  if (!iso) return 'Never';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
};

/** Setup steps still open, by name (Login waits for all of them). */
export const setupMissing = (c: Pick<TeamCandidateRow, 'hasResume' | 'onboarded' | 'consent'>) =>
  [!c.hasResume && 'CV', !c.onboarded && 'Onboarding', !c.consent && 'Consent'].filter(Boolean) as string[];
export const needsSetup = (c: Pick<TeamCandidateRow, 'hasResume' | 'onboarded' | 'consent'>) =>
  !c.hasResume || !c.onboarded || !c.consent;
