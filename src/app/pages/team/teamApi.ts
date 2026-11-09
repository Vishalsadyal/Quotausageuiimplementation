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

export async function teamApi<T>(url: string, init?: RequestInit): Promise<T> {
  const isForm = init?.body instanceof FormData;
  const res = await fetch(url, {
    credentials: 'include',
    ...(isForm ? {} : { headers: { 'Content-Type': 'application/json' } }),
    ...init,
  });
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

export const needsSetup = (c: Pick<TeamCandidateRow, 'hasResume' | 'onboarded' | 'consent'>) =>
  !c.hasResume || !c.onboarded || !c.consent;
