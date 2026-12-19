import { underPerDay } from "src/lib/per-day";
import { isUnlimitedPlan } from "src/lib/plans";
import { onExtensionImported } from "src/lib/extension-import-events";
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import {
  LayoutDashboard,
  Briefcase,
  FileText,
  Target,
  BarChart3,
  MessageSquare,
  Settings,
  Bell,
  Menu,
  X,
  LogOut,
  User,
  CreditCard,
  ChevronDown,
  Zap,
  PlayCircle,
  Contact,
  Gift,
  Users,
  ExternalLink,
  Bot,
  Search,
  Sparkles,
  Loader2,
  Star,
  LifeBuoy,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { hasCompletedRequiredOnboarding } from 'src/lib/onboarding';
import { useExtensionPipelineStats } from '../hooks/useExtensionPipelineStats';
import {
  DASHBOARD_TOUR_JOBS_EXTENSION,
  DASHBOARD_TOUR_ONBOARDING_EXTENSION,
  queueDashboardTourRequest,
} from 'src/lib/dashboard-tour';
import { APPLICATIONS_PATH, JOBS_SECTIONS, jobsSectionPath, type JobsProvider } from '../pages/dashboard/jobsSections';
import { usePendingQuestions } from '../hooks/usePendingQuestions';
import PendingQuestionsPrompt from '../components/PendingQuestionsPrompt';
import FeedbackPrompt, { type TicketCounts } from '../components/FeedbackPrompt';
import { SuggestFeatureInline } from '../components/SuggestFeature';
import { PageTitleSlotContext } from '../components/PageTitle';
import { toast } from 'sonner';
import { GuideLauncher, GuideProvider } from '../components/guide/LiveGuide';
import { AppLoader } from '../components/AppLoader';
import MaintenanceBanner from '../components/MaintenanceBanner';
import { useBrandedTab } from '../hooks/useBrandedTab';
import { resolveSeo } from '../seo/seoConfig';

const AssistantPanel = lazy(() =>
  import('../pages/dashboard/Assistant').then((m) => ({ default: m.AssistantChat })),
);

/** Hosts the live guides around the dashboard, so the "Guide me" button and the spotlight work on every dashboard page. */
export default function DashboardLayout() {
  const { user } = useAuth();
  const openMenuRef = useRef<(() => void) | null>(null);
  const onboardingDone = hasCompletedRequiredOnboarding(user) && Boolean(user?.onboardingCompleted);
  return (
    <GuideProvider
      user={user ? { id: String(user.id), resumeFileName: user.resumeFileName, onboardingCompleted: user.onboardingCompleted } : null}
      offerEnabled={onboardingDone}
      openMenu={() => openMenuRef.current?.()}
    >
      <DashboardLayoutInner registerOpenMenu={(open) => { openMenuRef.current = open; }} />
    </GuideProvider>
  );
}

function DashboardLayoutInner({ registerOpenMenu }: { registerOpenMenu: (open: () => void) => void }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // On phones the menu is closed, and the guide needs it open to point at a menu item.
  useEffect(() => {
    registerOpenMenu(() => setMobileMenuOpen(true));
  }, [registerOpenMenu]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const location = useLocation();
  // Header spot for the page title (components/PageTitle.tsx). Overview and AI Assistant have no title:
  // the header shows the search box there instead.
  const [pageTitleSlot, setPageTitleSlot] = useState<HTMLDivElement | null>(null);
  const showHeaderSearch = /^\/dashboard\/?$/.test(location.pathname) || location.pathname.startsWith('/dashboard/assistant');
  const navigate = useNavigate();
  const { user, logout, refreshUser, stopImpersonation } = useAuth();
  // Questions the extension is waiting on: popup + bell badge (components/PendingQuestionsPrompt.tsx).
  const { questions: pendingQuestions } = usePendingQuestions(Boolean(user));
  const [pendingPromptSignal, setPendingPromptSignal] = useState(0);
  const [feedbackSignal, setFeedbackSignal] = useState(0);
  // My Tickets shows under Settings only for users who reported a problem (a bad rating or a bug).
  const [tickets, setTickets] = useState<TicketCounts>({ total: 0, open: 0, newReplies: 0, latestReplyAt: null });

  // My Tickets reports how many team replies still wait for the user's answer (pages/dashboard/Tickets.tsx),
  // so the bell drops one as soon as they reply.
  useEffect(() => {
    const onAttention = (e: Event) => {
      const count = Number((e as CustomEvent<{ count: number }>).detail?.count) || 0;
      setTickets((prev) => ({ ...prev, newReplies: count }));
    };
    window.addEventListener('cp:ticketsAttention', onAttention);
    return () => window.removeEventListener('cp:ticketsAttention', onAttention);
  }, []);

  // A new team reply on a ticket: one popup per reply (remembered for this browser session).
  useEffect(() => {
    if (!user || !tickets.newReplies || !tickets.latestReplyAt) return;
    if (location.pathname === '/dashboard/tickets') return;
    const key = `cp:ticketReplyNotified:${user.id}`;
    try {
      if (window.sessionStorage.getItem(key) === tickets.latestReplyAt) return;
      window.sessionStorage.setItem(key, tickets.latestReplyAt);
    } catch {
      // storage blocked: the popup may show again on the next page load
    }
    toast('AutoApply CV team replied to your ticket', {
      description: tickets.newReplies > 1 ? `${tickets.newReplies} tickets have a new reply.` : 'Open My Tickets to read it and reply.',
      duration: 12000,
      action: { label: 'View', onClick: () => navigate('/dashboard/tickets') },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickets.newReplies, tickets.latestReplyAt, user?.id]);
  const [stoppingImpersonation, setStoppingImpersonation] = useState(false);

  const handleStopImpersonation = async () => {
    setStoppingImpersonation(true);
    try {
      await stopImpersonation();
      navigate('/admin/users', { replace: true });
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Failed to return to admin');
      navigate('/admin/login', { replace: true });
    } finally {
      setStoppingImpersonation(false);
    }
  };
  const extensionStats = useExtensionPipelineStats();

  const onboardingComplete = hasCompletedRequiredOnboarding(user) && Boolean(user?.onboardingCompleted);
  const dailyCap = Math.max(1, user?.dailyHireCap ?? 3);
  const mergedDailyUsed = Math.min(
    dailyCap,
    Math.max(user?.dailyHireUsed ?? 0, extensionStats.loaded ? extensionStats.appliedToday : 0)
  );
  const hireBalance = user?.hireBalance ?? 0;
  // Signup bonus usable only for WhatsApp / email recruiter messages (shown next to the Hires).
  const outreachBonus = user?.outreachBonusHires ?? 0;
  const freeLeft = user?.plan === 'free' ? Math.max(0, dailyCap - mergedDailyUsed) : 0;
  const spendableNow = isUnlimitedPlan(user?.plan) ? Number.MAX_SAFE_INTEGER : Math.max(0, hireBalance + freeLeft);
  const needsHires = spendableNow <= 0;
  // Free users have no paid Hires, so "0 Hires" alone read as "you got nothing": show today's free applies too.
  const isUnlimited = isUnlimitedPlan(user?.plan);
  // Candidate managed by an agency team: the dashboard carries the team's name ("white label") and the plan
  // the team pays for shows as Team Pro.
  // Team name for the plan label; brand (name, colour, logo) only when the team turned white label on.
  const managingTeamName = user?.managedTeam?.name || '';
  // Staff of a white-label agency see the same brand on their own dashboard.
  const brandSource = user?.managedTeam?.whiteLabel ? user.managedTeam : user?.staffTeam?.whiteLabel ? user.staffTeam : null;
  const teamBrand = brandSource?.name || '';
  const brandColor = brandSource?.color || '';
  const brandLogo = brandSource?.logoUrl || '';
  const isTeamPro = Boolean(managingTeamName) && user?.plan === 'pro';
  // White label: the tab shows the agency's name and logo instead of AutoApply CV.
  useBrandedTab(teamBrand ? resolveSeo(location.pathname).title.replace(/AutoApply CV/g, teamBrand) : '', brandLogo || null, location.pathname);
  const teamInitials = teamBrand
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const planText = isTeamPro ? 'Team Pro' : user?.plan || 'Free';
  const creditLabel = isUnlimited
    ? 'Unlimited'
    : user?.plan === 'free'
    ? `${dailyCap} free each day${hireBalance > 0 ? ` + ${hireBalance.toLocaleString()} Hires` : ''}`
    : `${hireBalance.toLocaleString()} Hires`;
  const primaryTourId = onboardingComplete ? DASHBOARD_TOUR_JOBS_EXTENSION : DASHBOARD_TOUR_ONBOARDING_EXTENSION;
  const primaryTourRoute = onboardingComplete ? '/dashboard/jobs' : '/dashboard/onboarding';

  // The slide-in assistant is redundant on the full assistant page; Esc closes it.
  const onAssistantPage = location.pathname === '/dashboard/assistant';
  useEffect(() => {
    if (onAssistantPage) setAssistantOpen(false);
  }, [onAssistantPage]);
  useEffect(() => {
    if (!assistantOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAssistantOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [assistantOpen]);

  // Hide the public "Ask me" chat widget while inside the dashboard.
  useEffect(() => {
    document.body.classList.add('cp-in-dashboard');
    return () => document.body.classList.remove('cp-in-dashboard');
  }, []);

  // Wallet / quota refresh after the extension saves applications: only while this tab is visible, at most
  // every 2 minutes (each refresh is a /api/auth/me call).
  useEffect(() => onExtensionImported(() => {
    refreshUser().catch(() => {});
  }, 120_000), [refreshUser]);

  // Close dropdowns on outside click or route change
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    setProfileOpen(false);
    setOpenDropdown(null);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Agency owners also get a link to their team dashboard (/team).
  const [hasTeam, setHasTeam] = useState(false);
  // Asked once a day per account (6 hours while there is no team; kept in localStorage): it ran on every dashboard load (2026-12-18 logs: 7% of calls).
  useEffect(() => {
    if (!user?.id) return;
    const key = `cp:hasTeam:${user.id}`;
    let cancelled = false;
    try {
      const saved = JSON.parse(window.localStorage.getItem(key) || 'null') as { hasTeam: boolean; at: number } | null;
      if (saved && Date.now() - saved.at < (saved.hasTeam ? 24 : 6) * 60 * 60 * 1000) {
        setHasTeam(Boolean(saved.hasTeam));
        return;
      }
    } catch {
      // storage blocked: ask the server
    }
    fetch('/api/team/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!body?.success) return;
        const has = Boolean(body.data?.hasTeam);
        try {
          window.localStorage.setItem(key, JSON.stringify({ hasTeam: has, at: Date.now() }));
        } catch {
          // storage blocked
        }
        if (!cancelled) setHasTeam(has);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // "HR Contacts (300 new)": recruiters who posted this week for the user's roles. Kept in localStorage for
  // 24 hours (the count reads the whole pool, so not on every page); the HR Contacts page refreshes it on open.
  const [hrNew, setHrNew] = useState(0);
  useEffect(() => {
    if (!user?.id) return;
    const key = `cp:hrNew:${user.id}`;
    let cancelled = false;
    try {
      const saved = JSON.parse(window.localStorage.getItem(key) || 'null') as { count: number; at: number } | null;
      if (saved) setHrNew(Number(saved.count) || 0);
      // Once a day: the count runs the HR pool query (Fluid Active CPU was ~91% of the Hobby limit on 2026-12-02).
      // Opening HR Contacts refreshes it for free.
      if (saved && Date.now() - saved.at < 24 * 60 * 60 * 1000) return;
    } catch {
      // storage blocked or bad JSON: fetch below
    }
    fetch('/api/user/hr-contacts?summary=1', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        const count = Number(body?.data?.newThisWeek);
        if (cancelled || !Number.isFinite(count)) return;
        setHrNew(count);
        try {
          window.localStorage.setItem(key, JSON.stringify({ count, at: Date.now() }));
        } catch {
          // storage blocked: the count just isn't kept
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id]);
  useEffect(() => {
    const onCount = (e: Event) => {
      const count = Number((e as CustomEvent<{ count: number }>).detail?.count);
      if (Number.isFinite(count)) setHrNew(count);
    };
    window.addEventListener('cp:hrContactsNew', onCount);
    return () => window.removeEventListener('cp:hrContactsNew', onCount);
  }, []);

  // Top navigation menu items
  const navigation = [
    ...(hasTeam ? [{ name: 'Team dashboard', href: '/team', icon: Users }] : []),
    { name: 'Overview', href: '/dashboard', icon: LayoutDashboard },
    { name: 'AI Assistant', href: '/dashboard/assistant', icon: Bot },
    { name: 'Auto Apply', href: '/dashboard/jobs/linkedin', icon: Target, matchPrefix: '/dashboard/jobs', extraMatchPrefixes: ['/dashboard/applications'] },
    {
      name: 'HR Contacts',
      href: '/dashboard/hr-contacts',
      icon: Contact,
      matchPrefix: '/dashboard/hr-contacts',
      badge: hrNew > 0 ? `${hrNew.toLocaleString('en-IN')} new` : undefined,
      badgeTone: 'green',
    },
    {
      name: 'Recruitment Agency',
      href: 'https://recruitment.autoapplycv.in/index.html',
      icon: Users,
      isExternal: true,
    },
    { name: 'ATS Resume', href: '/dashboard/resume', icon: FileText },
    { name: 'Interview Call AI', href: '/dashboard/interview', icon: MessageSquare },
    { name: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
    onboardingComplete
      ? { name: 'Billing', href: '/dashboard/billing', icon: CreditCard, badge: planText }
      : { name: 'Onboarding', href: '/dashboard/onboarding', icon: FileText },
    { name: 'Refer & Earn', href: '/dashboard/referrals', icon: Gift },
    { name: 'Settings', href: '/dashboard/settings', icon: Settings },
    ...(tickets.total > 0
      ? [{
          name: 'My Tickets',
          href: '/dashboard/tickets',
          icon: LifeBuoy,
          badge: tickets.open > 0 ? `${tickets.open} open` : undefined,
        }]
      : []),
  ];

  // Auto Apply sections open as sub-items under the menu entry, on the provider in use.
  const jobsProvider: JobsProvider = location.pathname.startsWith('/dashboard/jobs/indeed') ? 'indeed' : 'linkedin';
  type JobsSubItem = { id: string; label: string; href: string; icon: typeof Briefcase };
  const jobsSubItems: JobsSubItem[] = JOBS_SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    icon: section.icon,
    href: jobsSectionPath(jobsProvider, section.id),
  }));
  // The Applications page is listed inside Auto Apply, after Screening Answers.
  const screeningAt = jobsSubItems.findIndex((sub) => sub.id === 'screening');
  jobsSubItems.splice(screeningAt + 1, 0, { id: 'applications', label: 'Applications', icon: Briefcase, href: APPLICATIONS_PATH });

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const handleStartTour = () => {
    queueDashboardTourRequest(primaryTourId);
    if (location.pathname !== primaryTourRoute) {
      navigate(primaryTourRoute);
    }
  };

  // The one-question-per-screen onboarding is full screen, without the sidebar and header
  // (kept for admins impersonating a user, so the "stop impersonating" bar stays reachable).
  if (location.pathname === '/dashboard/onboarding' && !location.search.includes('classic=1') && !user?.impersonatedBy) {
    return <Outlet />;
  }

  return (
    <div className="dashboard-theme dashboard-compact min-h-screen bg-[#FAFBFC] relative overflow-hidden flex">
      {/* Ambient background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(80rem_60rem_at_20%_10%,rgba(99,102,241,0.18)_0,transparent_55%),radial-gradient(70rem_50rem_at_80%_0%,rgba(139,92,246,0.18)_0,transparent_55%),radial-gradient(60rem_50rem_at_50%_100%,rgba(6,182,212,0.12)_0,transparent_60%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:linear-gradient(to_right,rgba(15,23,42,0.15)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.15)_1px,transparent_1px)] [background-size:48px_48px]"
      />

      {/* Mobile Sidebar Backdrop Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-gray-900/50 backdrop-blur-xs z-40 lg:hidden transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ── Vertical Sidebar Navigation ── */}
      <aside
        className={`fixed top-0 left-0 h-full w-60 bg-white/95 backdrop-blur-2xl border-r border-gray-200/80 z-50 flex flex-col shadow-xs transform transition-transform duration-300 ease-in-out ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        {/* Sidebar Brand Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100/80">
          {teamBrand ? (
            <Link to="/dashboard" className="flex min-w-0 items-center gap-2.5 group">
              {brandLogo ? (
                <img src={brandLogo} alt="" className="h-8 w-8 shrink-0 rounded-xl object-cover shadow-xs transition-transform group-hover:scale-105" />
              ) : (
                <span
                  style={brandColor ? { background: brandColor } : undefined}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-xs font-extrabold text-white shadow-xs transition-transform group-hover:scale-105"
                >
                  {teamInitials}
                </span>
              )}
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-bold text-base leading-tight text-gray-900">{teamBrand}</span>
                <span className="text-[10px] text-gray-400 font-semibold tracking-wider uppercase">Dashboard</span>
              </div>
            </Link>
          ) : (
            <Link to="/" className="flex items-center gap-2.5 group">
              <img
                src="/logos/android-chrome-192x192.png"
                alt="AutoApply CV"
                className="w-8 h-8 rounded-xl shadow-xs transition-transform group-hover:scale-105 shrink-0"
                loading="eager"
                decoding="async"
              />
              <div className="flex flex-col">
                <span className="font-bold text-base text-gradient leading-tight">AutoApply CV</span>
                <span className="text-[10px] text-gray-400 font-semibold tracking-wider uppercase">Dashboard</span>
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Menu Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-200">
          {navigation.map((item) => {
            const isMatchPrefix =
              ((item as any).matchPrefix && location.pathname.startsWith((item as any).matchPrefix)) ||
              Boolean(((item as any).extraMatchPrefixes as string[] | undefined)?.some((prefix) => location.pathname.startsWith(prefix)));
            const isDirectMatch = location.pathname === item.href;
            const isActive = isDirectMatch || isMatchPrefix;

            if ((item as any).isExternal) {
              return (
                <a
                  key={item.name}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-purple-700 bg-purple-50/70 hover:bg-purple-100/80 border border-purple-200/60 shadow-2xs transition-all duration-200 group"
                >
                  <div className="flex items-center gap-2.5">
                    <item.icon className="w-4 h-4 text-purple-600 transition-transform group-hover:scale-110" />
                    <span>{item.name}</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-purple-500 opacity-80" />
                </a>
              );
            }

            const showJobsSubItems = item.href === '/dashboard/jobs/linkedin' && isActive;

            return (
              <div key={item.name}>
                <Link
                  to={item.href}
                  data-guide={`nav-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  state={item.href === '/dashboard/assistant' && !isActive ? { from: location.pathname } : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 group ${
                    isActive
                      ? 'gradient-primary text-white shadow-xs font-bold'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-purple-50/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <item.icon className={`w-4 h-4 transition-transform group-hover:scale-110 ${isActive ? 'text-white' : 'text-gray-400 group-hover:text-purple-600'}`} />
                    <span>{item.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(item as any).badge && (
                      <span
                        className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md border tracking-wider ${
                          isActive
                            ? 'bg-white/25 text-white border-white/40'
                            : (item as any).badgeTone === 'green'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        {(item as any).badge}
                      </span>
                    )}
                    {isActive && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                  </div>
                </Link>
                {/* Under Billing: upgrade button for free users (team candidates' plan is paid by the team) */}
                {item.href === '/dashboard/billing' && !isTeamPro && !isUnlimited && user?.plan !== 'coach' && (
                  <Link
                    to="/dashboard/billing"
                    onClick={() => setMobileMenuOpen(false)}
                    className="mx-3 mt-1 mb-1 flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:from-purple-500 hover:to-indigo-500"
                  >
                    <Zap className="h-3.5 w-3.5 fill-white text-white" />
                    Starter ₹99 for 7 days · {underPerDay(99, 7)}
                  </Link>
                )}
                {showJobsSubItems && (
                  <div className="mt-1 ml-5 pl-3 border-l border-purple-100 space-y-0.5">
                    {jobsSubItems.map((sub) => {
                      const isSubActive = location.pathname === sub.href;
                      return (
                        <Link
                          key={sub.id}
                          to={sub.href}
                          data-guide={`sub-${sub.id}`}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-colors ${
                            isSubActive
                              ? 'bg-purple-50 text-purple-700 font-bold'
                              : 'text-gray-500 font-medium hover:text-gray-900 hover:bg-gray-50'
                          }`}
                        >
                          <sub.icon className={`w-3.5 h-3.5 ${isSubActive ? 'text-purple-600' : 'text-gray-400'}`} />
                          <span>{sub.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Sidebar footer: Rate us (the plan card is on the dashboard home, components/PlanCard.tsx) */}
        <div className="p-3 border-t border-gray-100/80 bg-gray-50/50 space-y-2">
          {/* Rate us: opens the feedback popup (components/FeedbackPrompt.tsx) */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setFeedbackSignal((n) => n + 1);
            }}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors"
          >
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
            <span>Rate us &amp; suggest a feature</span>
          </button>
        </div>
      </aside>

      {/* ── Main Content Area with Top Header ── */}
      <div className="flex-1 lg:pl-60 flex flex-col min-h-screen relative z-10 w-full">
        {user?.impersonatedBy && (
          <div className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-amber-400 px-4 py-2 text-sm font-medium text-amber-950">
            <span>
              Viewing as <strong>{user.name || user.email}</strong> ({user.email}). Actions you take affect this account.
            </span>
            <button
              onClick={() => void handleStopImpersonation()}
              disabled={stoppingImpersonation}
              className="rounded-lg bg-amber-950 px-3 py-1 text-xs font-semibold text-white hover:bg-black disabled:opacity-60"
            >
              {stoppingImpersonation ? 'Returning…' : 'Return to admin'}
            </button>
          </div>
        )}

        {/* Sticky Top Header */}
        <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-gray-200/80 shadow-xs">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-4">
              {/* Mobile Sidebar Toggle & Logo */}
              <div className="flex min-w-0 items-center gap-1 sm:gap-3 lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
                  aria-label="Open Sidebar Menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                {teamBrand ? (
                  <Link to="/dashboard" className="flex shrink-0 items-center gap-2">
                    {brandLogo ? (
                      <img src={brandLogo} alt="" className="h-7 w-7 rounded-xl object-cover" />
                    ) : (
                      <span
                        style={brandColor ? { background: brandColor } : undefined}
                        className="grid h-7 w-7 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-[10px] font-extrabold text-white"
                      >
                        {teamInitials}
                      </span>
                    )}
                    <span className="hidden max-w-[140px] truncate font-bold text-sm text-gray-900 sm:inline">{teamBrand}</span>
                  </Link>
                ) : (
                  <Link to="/" className="flex shrink-0 items-center gap-2">
                    <img
                      src="/logos/android-chrome-192x192.png"
                      alt="AutoApply CV"
                      className="w-7 h-7 rounded-xl"
                    />
                    <span className="hidden sm:inline font-bold text-sm text-gradient whitespace-nowrap">AutoApply CV</span>
                  </Link>
                )}
              </div>

              {/* The page's title (components/PageTitle.tsx renders into this on large screens). */}
              {/* Page title, or the search box on Overview / AI Assistant. */}
              <div className="hidden min-w-0 flex-1 lg:block">
                <div ref={setPageTitleSlot} className={showHeaderSearch ? 'hidden' : 'min-w-0'} />
                <form
                  role="search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = String(new FormData(e.currentTarget).get('q') || '').trim();
                    navigate(q ? `/dashboard/applications?q=${encodeURIComponent(q)}` : '/dashboard/applications');
                  }}
                  className={showHeaderSearch ? 'relative max-w-md' : 'hidden'}
                >
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    name="q"
                    type="search"
                    aria-label="Search your applications"
                    placeholder="Search jobs, applications, companies..."
                    className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-gray-200 bg-gray-50/70 focus:bg-white focus:border-purple-300 focus:ring-4 focus:ring-purple-100 transition-all outline-none"
                  />
                </form>
              </div>

              {/* Suggest a feature (where the search box was). Free and Starter only: Pro is the reward,
                  so it means nothing to Pro / Max. */}
              <div className="hidden shrink-0 md:block">
                {user && onboardingComplete && (user.plan === 'free' || user.plan === 'pro') && (
                  <SuggestFeatureInline onOpen={() => setFeedbackSignal((n) => n + 1)} />
                )}
              </div>

              {/* Right Utility Group */}
              <div className="flex items-center gap-1.5 sm:gap-3 ml-auto">
                {/* Guide me: live walkthroughs, plus the extension install walkthrough */}
                <GuideLauncher onInstallTour={handleStartTour} />

                {/* Hires Top Pill */}
                <Link
                  to="/dashboard/billing"
                  className="flex items-center gap-1 sm:gap-2 px-2.5 py-1.5 bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-xl hover:shadow-xs hover:border-purple-300 transition-all shrink-0"
                >
                  <Zap className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                  <span className="text-xs font-bold text-purple-700">
                    {creditLabel}
                  </span>
                  {outreachBonus > 0 && !isUnlimitedPlan(user?.plan) && (
                    <span title="Free WhatsApp / email messages to recruiters" className="text-[10px] font-bold text-emerald-700">+{outreachBonus} free msgs</span>
                  )}
                </Link>

                {/* AI Assistant panel toggle */}
                {!onAssistantPage && (
                  <button
                    type="button"
                    onClick={() => setAssistantOpen((v) => !v)}
                    aria-label="Ask AI assistant"
                    aria-expanded={assistantOpen}
                    className={`flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                      assistantOpen
                        ? 'gradient-primary text-white shadow-xs'
                        : 'text-purple-700 bg-purple-50 border border-purple-200/60 hover:bg-purple-100'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Ask AI</span>
                  </button>
                )}

                {/* Notifications Bell */}
                {/* Counts questions the extension is waiting on and new team replies on tickets. Questions
                    come first (they hold up the run); with none, the bell opens My Tickets. */}
                <button
                  type="button"
                  aria-label={
                    pendingQuestions.length
                      ? `${pendingQuestions.length} questions need your answer`
                      : tickets.newReplies
                      ? `${tickets.newReplies} new replies on your tickets`
                      : 'Notifications'
                  }
                  onClick={() => {
                    if (!pendingQuestions.length && tickets.newReplies > 0) navigate('/dashboard/tickets');
                    else setPendingPromptSignal((n) => n + 1);
                  }}
                  className="relative p-1.5 sm:p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors shrink-0"
                >
                  <Bell className="w-4 h-4" />
                  {pendingQuestions.length + tickets.newReplies > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-[10px] font-semibold leading-4 text-white text-center ring-2 ring-white">
                      {pendingQuestions.length + tickets.newReplies > 9 ? '9+' : pendingQuestions.length + tickets.newReplies}
                    </span>
                  )}
                </button>

                {/* User Account Dropdown */}
                <div className="relative" ref={profileRef}>
                  <button
                    type="button"
                    onClick={() => setProfileOpen(!profileOpen)}
                    aria-label="Account menu"
                    className="flex shrink-0 items-center gap-2 p-1 sm:pl-1.5 rounded-xl hover:bg-gray-100 border border-transparent hover:border-gray-200 transition-all"
                  >
                    <img
                      src={user?.avatar || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400'}
                      alt={user?.name || 'User'}
                      className="w-7 h-7 rounded-lg object-cover border border-purple-200 shadow-2xs"
                    />
                    <div className="text-left hidden sm:block">
                      <div className="text-xs font-semibold text-gray-800 leading-tight max-w-[90px] truncate">
                        {user?.name || 'My Account'}
                      </div>
                      <div className={`text-[10px] font-medium capitalize leading-tight ${isTeamPro ? 'text-emerald-700' : 'text-purple-600'}`}>
                        {isTeamPro ? 'Team Pro plan' : `${user?.plan || 'free'} plan`}
                      </div>
                    </div>
                    <ChevronDown className={`hidden sm:block w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${profileOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {/* Profile Menu Dropdown */}
                  {profileOpen && (
                    <div className="absolute right-0 top-full mt-2 w-56 bg-white/95 backdrop-blur-xl border border-gray-200 rounded-2xl shadow-xl py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                      <div className="px-4 py-2 border-b border-gray-100">
                        <p className="text-xs font-bold text-gray-900 truncate">{user?.name}</p>
                        <p className="text-[11px] text-gray-500 truncate">{user?.email}</p>
                      </div>
                      <Link
                        to="/dashboard/profile"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-gray-700 hover:bg-purple-50 hover:text-purple-700 transition-colors"
                        onClick={() => setProfileOpen(false)}
                      >
                        <User className="w-4 h-4 text-gray-400" />
                        <span>Profile</span>
                      </Link>
                      {/* Agency owners switch to their team dashboard; anyone can start a free agency. */}
                      <Link
                        to={hasTeam ? '/team' : '/agency-signup'}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors"
                        onClick={() => setProfileOpen(false)}
                      >
                        <Users className="w-4 h-4 text-emerald-600" />
                        <span>{hasTeam ? 'Switch to team dashboard' : 'Start an agency (free)'}</span>
                      </Link>
                      <Link
                        to="/dashboard/billing"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-gray-700 hover:bg-purple-50 hover:text-purple-700 transition-colors"
                        onClick={() => setProfileOpen(false)}
                      >
                        <CreditCard className="w-4 h-4 text-gray-400" />
                        <span>Billing</span>
                      </Link>
                      <Link
                        to="/dashboard/settings"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-gray-700 hover:bg-purple-50 hover:text-purple-700 transition-colors"
                        onClick={() => setProfileOpen(false)}
                      >
                        <Settings className="w-4 h-4 text-gray-400" />
                        <span>Settings</span>
                      </Link>
                      <div className="my-1 border-t border-gray-100" />
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <LogOut className="w-4 h-4 text-red-500" />
                        <span>Logout</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
          <MaintenanceBanner className="mb-4" />
          <Suspense fallback={<AppLoader />}>
            <PageTitleSlotContext.Provider value={pageTitleSlot}>
              <Outlet />
            </PageTitleSlotContext.Provider>
          </Suspense>
        </main>
      </div>

      {/* AI Assistant slide-in panel */}
      {assistantOpen && (
        <>
          <div
            className="fixed inset-0 z-50 bg-slate-900/20 backdrop-blur-[1px] sm:hidden"
            onClick={() => setAssistantOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] border-l border-gray-200 bg-white shadow-2xl animate-in slide-in-from-right duration-200"
            aria-label="AI Assistant"
          >
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-purple-500" />
                </div>
              }
            >
              <AssistantPanel variant="panel" page={location.pathname} onClose={() => setAssistantOpen(false)} />
            </Suspense>
          </aside>
        </>
      )}

      {user && (
        <FeedbackPrompt
          userId={String(user.id)}
          page={location.pathname}
          extensionApplied={extensionStats.loaded ? extensionStats.applied : 0}
          openSignal={feedbackSignal}
          autoPrompt={!user.impersonatedBy}
          onTickets={setTickets}
          rewardIdeas={user.plan === 'free' || user.plan === 'pro'}
        />
      )}
      {user && <PendingQuestionsPrompt userId={String(user.id)} questions={pendingQuestions} openSignal={pendingPromptSignal} />}
    </div>
  );
}
