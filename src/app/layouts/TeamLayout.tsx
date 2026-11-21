import { Suspense, useCallback, useEffect, useState } from 'react';
import { CvUploadBar } from '../pages/team/CvUploadBar';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { Settings, LifeBuoy, UserCog, Lightbulb, LayoutDashboard, Loader2, LogOut, Menu, Rocket, UserPlus, Users, X, ArrowLeftRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, fmtDate, teamApi, type TeamData } from '../pages/team/teamApi';
import { ExtensionChip } from '../pages/team/teamExtension';
import { Avatar, initials } from '../pages/team/ui';
import FeedbackPrompt, { type TicketCounts } from '../components/FeedbackPrompt';
import { AppLoader } from '../components/AppLoader';
import { useBrandedTab } from '../hooks/useBrandedTab';

// Team dashboard for agencies (/team). Separate from the candidate dashboard (/dashboard): the agency owner
// manages many candidates here. The team is created by an admin (Admin > Teams).

const NAV = [
  { name: 'Overview', href: '/team', icon: LayoutDashboard },
  { name: 'Candidates', href: '/team/candidates', icon: Users },
  { name: 'Campaigns', href: '/team/campaigns', icon: Rocket, staffManagers: true },
  { name: 'Members', href: '/team/members', icon: UserCog, staffManagers: true },
  { name: 'Settings', href: '/team/settings', icon: Settings },
];

export default function TeamLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [data, setData] = useState<TeamData | null>(null);
  const [error, setError] = useState<{ message: string; noTeam: boolean } | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  // Help: Suggest a feature (the feedback popup) and Support tickets, same as the candidate dashboard.
  const [feedbackSignal, setFeedbackSignal] = useState(0);
  const [tickets, setTickets] = useState<TicketCounts>({ total: 0, open: 0, newReplies: 0, latestReplyAt: null });
  const { user, logout } = useAuth();

  const reload = useCallback(async () => {
    try {
      setData(await teamApi<TeamData>('/api/team'));
      setError(null);
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : 'Could not load your team', noTeam: e instanceof ApiError && e.code === 'NO_TEAM' });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    document.body.classList.add('cp-in-dashboard');
    return () => document.body.classList.remove('cp-in-dashboard');
  }, []);
  // Smaller text on every team page and its pop-ups (src/styles/index.css: body.cp-team).
  useEffect(() => {
    document.body.classList.add('cp-team');
    return () => document.body.classList.remove('cp-team');
  }, []);

  useEffect(() => setSidebarOpen(false), [location.pathname]);

  const pageTitle =
    location.pathname === '/team'
      ? 'Overview'
      : location.pathname.startsWith('/team/candidates/')
        ? 'Candidate'
        : location.pathname === '/team/add'
          ? 'Add candidates'
        : location.pathname === '/team/tickets'
          ? 'Support tickets'
        : NAV.find((n) => location.pathname.startsWith(n.href) && n.href !== '/team')?.name || 'Team';
  // Tab title and icon: the agency's brand when white label is on.
  const brand = data?.team.whiteLabel ? data.team.brandName || data.team.name : '';
  useBrandedTab(
    !data ? 'Team dashboard | AutoApply CV' : brand ? `${pageTitle} · ${brand}` : `${pageTitle} · ${data.team.name} | AutoApply CV`,
    brand ? data?.team.logoUrl || null : null,
    location.pathname,
  );

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  if (error) {
    return (
      <div className="min-h-screen bg-[#F4F6F2] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-emerald-900/10 rounded-2xl p-8 text-center space-y-4">
          <Users className="w-10 h-10 mx-auto text-emerald-700" />
          <h1 className="text-xl font-bold text-gray-900">{error.noTeam ? 'No team dashboard on this account' : 'Could not load your team'}</h1>
          <p className="text-gray-600 text-sm">
            {error.noTeam
              ? 'The team dashboard is for agencies that manage many candidates. Contact AutoApply CV to set up a team plan for this account.'
              : error.message}
          </p>
          <div className="flex gap-3 justify-center">
            {!error.noTeam && (
              <button onClick={() => void reload()} className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold">
                Try again
              </button>
            )}
            <Link to="/dashboard" className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700">
              Go to my dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <AppLoader fullScreen />
    );
  }

  const expiresSoon =
    data.team.planExpiresAt && new Date(data.team.planExpiresAt).getTime() - Date.now() < 5 * 24 * 60 * 60 * 1000;

  const used = data.totals.candidates;
  const limit = data.team.candidateLimit;
  const usedPct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));
  const daysLeft = data.team.planExpiresAt ? Math.max(0, Math.ceil((new Date(data.team.planExpiresAt).getTime() - Date.now()) / 86400000)) : null;
  // Free plan: today's applications across the team, out of 3 for each active candidate.
  const appliesToday = data.totals.appliedToday;
  const appliesTarget = data.totals.targetToday;
  const appliesPct = appliesTarget ? Math.min(100, Math.round((appliesToday / appliesTarget) * 100)) : 0;
  return (
    <div className="dashboard-compact team-gradient min-h-screen">
      <CvUploadBar />
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside
        className={`fixed left-0 top-0 z-50 flex h-full w-64 transform flex-col bg-gradient-to-b from-[#0F241D] to-[#0B1A15] transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex items-center justify-between px-5 py-5">
          <Link to="/team" className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-sm font-extrabold text-white shadow-lg shadow-emerald-900/40">
              {initials(data.team.name)}
            </span>
            <div className="min-w-0">
              <div className="truncate font-bold text-white">{data.team.name}</div>
              <div className="text-xs text-emerald-300/80">Team dashboard</div>
            </div>
          </Link>
          <button onClick={() => setSidebarOpen(false)} className="p-2 text-gray-400 lg:hidden" aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">Manage</div>
          {NAV.filter((item) => !('staffManagers' in item) || data.viewer?.role !== 'recruiter').map((item) => {
            const active =
              item.href === '/team' ? location.pathname === '/team' : location.pathname === item.href || location.pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                to={item.href}
                className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active ? 'bg-white/10 text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {active && <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-400" />}
                <item.icon className={`h-[18px] w-[18px] ${active ? 'text-emerald-300' : ''}`} />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-1 px-3 pb-3">
          <div className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">Help</div>
          <Link
            to="/team/tickets"
            className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              location.pathname === '/team/tickets' ? 'bg-white/10 text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            {location.pathname === '/team/tickets' && <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-400" />}
            <LifeBuoy className={`h-[18px] w-[18px] ${location.pathname === '/team/tickets' ? 'text-emerald-300' : ''}`} />
            <span className="flex-1">Support tickets</span>
            {tickets.newReplies > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold leading-4 text-white">{tickets.newReplies > 9 ? '9+' : tickets.newReplies}</span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setFeedbackSignal((n) => n + 1)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-gray-300 transition-colors hover:bg-white/5 hover:text-white"
          >
            <Lightbulb className="h-[18px] w-[18px] text-amber-300" />
            Suggest a feature
          </button>
        </div>

        <div className="space-y-1 border-t border-white/10 px-3 py-3">
          <Link to="/dashboard" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-gray-300 hover:bg-white/5 hover:text-white">
            <ArrowLeftRight className="h-4 w-4" /> My own dashboard
          </Link>
          <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-gray-300 hover:bg-white/5 hover:text-white">
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-white/60 bg-white/55 backdrop-blur-md">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <button onClick={() => setSidebarOpen(true)} className="-ml-2 p-2 text-gray-700 lg:hidden" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">{data.team.name}</div>
                <div className="truncate text-base font-bold text-gray-900">{pageTitle}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Plan usage (moved here from the sidebar) */}
              <Link
                to={data.viewer?.role === 'owner' || !data.viewer ? '/team/settings#plan' : '/team'}
                title={daysLeft === null ? 'Free agency plan' : daysLeft === 0 ? 'Plan ended' : `Plan until ${fmtDate(data.team.planExpiresAt)}`}
                className="hidden items-center gap-3 rounded-xl px-3 py-1.5 hover:bg-gray-50 md:flex"
              >
                {daysLeft === null ? (
                  // Free plan: candidates and today's applications for the whole team, side by side.
                  <div className="flex items-center gap-3 text-[13px]">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-500">Candidates</span>
                      <div className="h-2 w-14 overflow-hidden rounded-full bg-gray-100">
                        <div className={`h-full rounded-full ${usedPct >= 100 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${usedPct}%` }} />
                      </div>
                      <span className="font-bold tabular-nums text-gray-900">
                        {used}/{limit}
                      </span>
                    </div>
                    <span className="h-4 w-px bg-gray-200" aria-hidden="true" />
                    <div className="flex items-center gap-2" title="3 applications a day for each candidate on the free plan; resets at midnight India time">
                      <span className="font-semibold text-gray-500">Applies today</span>
                      {appliesTarget > 0 ? (
                        <>
                          <div className="h-2 w-14 overflow-hidden rounded-full bg-gray-100">
                            <div className={`h-full rounded-full ${appliesPct >= 100 ? 'bg-amber-500' : 'bg-sky-500'}`} style={{ width: `${appliesPct}%` }} />
                          </div>
                          <span className="font-bold tabular-nums text-gray-900">
                            {appliesToday}/{appliesTarget}
                          </span>
                        </>
                      ) : (
                        <span className="font-semibold text-gray-400">3 each</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-[13px]">
                    <span className="font-semibold text-gray-500">Candidates</span>
                    <div className="h-2 w-16 overflow-hidden rounded-full bg-gray-100">
                      <div className={`h-full rounded-full ${usedPct >= 90 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${usedPct}%` }} />
                    </div>
                    <span className="font-bold tabular-nums text-gray-900">
                      {used}/{limit}
                    </span>
                  </div>
                )}
                <span
                  className={`whitespace-nowrap text-[13px] font-semibold ${
                    daysLeft === null ? 'text-emerald-700' : daysLeft <= 5 ? 'text-amber-700' : 'text-gray-500'
                  }`}
                >
                  {daysLeft === null
                    ? appliesTarget > 0 && appliesToday >= appliesTarget
                      ? 'Upgrade for unlimited'
                      : 'Free · Upgrade'
                    : daysLeft === 0
                      ? 'Plan ended'
                      : `${daysLeft} days left`}
                </span>
              </Link>
              <ExtensionChip />
              <Link
                to="/team/add"
                className="hidden items-center gap-2 rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 sm:inline-flex"
              >
                <UserPlus className="h-4 w-4" /> Add candidates
              </Link>
              <span title={user?.name || ''}>
                <Avatar name={user?.name || 'You'} size="sm" />
              </span>
            </div>
          </div>
        </header>

        {!data.team.active && (
          <div className="mx-4 sm:mx-8 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            Your team plan is {data.team.status === 'paused' ? 'paused' : 'over'}. You can still see your candidates, but you can't add new ones.{' '}
            <Link to="/team/settings#plan" className="font-semibold underline">
              Renew in Settings
            </Link>
          </div>
        )}
        {data.team.active && expiresSoon && (
          <div className="mx-4 sm:mx-8 mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Your team plan ends on {fmtDate(data.team.planExpiresAt)}.{' '}
            <Link to="/team/settings#plan" className="font-semibold underline">
              Renew now
            </Link>
          </div>
        )}

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
          <Suspense fallback={<AppLoader />}>
            <Outlet context={{ data, reload }} />
          </Suspense>
        </main>
      </div>

      {user && (
        <FeedbackPrompt
          userId={String(user.id)}
          page={location.pathname}
          extensionApplied={0}
          openSignal={feedbackSignal}
          autoPrompt={false}
          onTickets={setTickets}
        />
      )}
    </div>
  );
}
