import { Link } from 'react-router';
import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, CalendarDays, ChevronRight, RefreshCw, Send, Sparkles, Trophy, UploadCloud, Users } from 'lucide-react';
import { CandidateTable } from './CandidateTable';
import { needsSetup, useTeam } from './teamApi';
import { ExtensionCard } from './teamExtension';
import { Avatar, ProgressRing, StatCard, WeekChart } from './ui';
import { useAuth } from '../../context/AuthContext';

// Team > Overview: greeting with today's progress, key numbers, the last 7 days, who needs attention, top
// candidates this week, latest candidates.

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function TeamOverview() {
  const { data, reload } = useTeam();
  const { user } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const { totals, team } = data;
  const firstName = (user?.name || '').split(/\s+/)[0] || 'there';
  const today = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date());

  const attention = useMemo(
    () =>
      data.candidates
        .filter((c) => needsSetup(c) || (c.status === 'active' && c.applied.today < c.dailyCap))
        .sort((a, b) => Number(needsSetup(b)) - Number(needsSetup(a)) || a.applied.today / a.dailyCap - b.applied.today / b.dailyCap)
        .slice(0, 5),
    [data.candidates],
  );
  const top = useMemo(() => [...data.candidates].filter((c) => c.applied.week > 0).sort((a, b) => b.applied.week - a.applied.week).slice(0, 5), [data.candidates]);
  const maxWeek = Math.max(1, ...top.map((c) => c.applied.week));
  const weekAvg = Math.round(data.daily.reduce((n, d) => n + d.count, 0) / 7);

  const refresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  if (!totals.candidates) {
    return (
      <div className="space-y-6">
        <ExtensionCard />
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F2A22] via-[#13342A] to-[#0E6B57] p-8 text-white sm:p-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="relative max-w-xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-100">
              <Sparkles className="h-3.5 w-3.5" /> Welcome, {firstName}
            </span>
            <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">Add your candidates to get started</h1>
            <p className="text-emerald-50/80">
              Upload their CVs together or import a spreadsheet. We read name, email, phone, roles, city and experience from each one. Your
              plan covers up to {team.candidateLimit} candidates.
            </p>
            <Link to="/team/add" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#0F2A22] hover:bg-emerald-50">
              <UploadCloud className="h-4 w-4" /> Add candidates <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting + today's progress */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F2A22] via-[#13342A] to-[#0E6B57] p-6 text-white sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-teal-300/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-3 min-w-0">
            <div className="text-sm text-emerald-100/80">{today}</div>
            <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">
              {greeting()}, {firstName}
            </h1>
            <p className="max-w-lg text-emerald-50/80">
              <span className="font-bold text-white tabular-nums">{totals.appliedToday.toLocaleString('en-IN')}</span> of{' '}
              <span className="tabular-nums">{totals.targetToday.toLocaleString('en-IN')}</span> applications sent today across {totals.active} active
              candidate{totals.active === 1 ? '' : 's'}.
              {totals.targetToday > totals.appliedToday ? ` ${(totals.targetToday - totals.appliedToday).toLocaleString('en-IN')} to go.` : ' Target reached.'}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link to="/team/candidates?filter=behind" className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#0F2A22] hover:bg-emerald-50">
                <Send className="h-4 w-4" /> Candidates behind today
              </Link>
              <button
                onClick={() => void refresh()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
          </div>
          <ProgressRing value={totals.appliedToday} target={totals.targetToday} />
        </div>
      </section>

      <ExtensionCard />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Users} label="Candidates" value={`${totals.candidates}`} sub={`of ${team.candidateLimit} in your plan · ${totals.active} active`} />
        <StatCard icon={CalendarDays} tone="sky" label="Last 7 days" value={totals.appliedWeek.toLocaleString('en-IN')} sub={`about ${weekAvg} a day`} />
        <StatCard icon={Send} tone="violet" label="All time" value={totals.appliedTotal.toLocaleString('en-IN')} sub="applications sent" />
        <StatCard icon={AlertTriangle} tone="amber" label="Need setup" value={`${totals.needsSetup}`} sub="missing CV, onboarding or consent" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-base font-bold text-gray-900">Applications, last 7 days</h2>
            <span className="text-xs text-gray-500">India time</span>
          </div>
          <WeekChart daily={data.daily} target={totals.targetToday} />
        </section>

        <section className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <Trophy className="h-4 w-4 text-amber-600" /> Top this week
            </h2>
          </div>
          {top.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">No applications this week yet.</p>
          ) : (
            <ul className="space-y-3">
              {top.map((c) => (
                <li key={c.id}>
                  <Link to={`/team/candidates/${c.id}`} className="flex items-center gap-3 rounded-lg p-1 hover:bg-gray-50">
                    <Avatar name={c.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-gray-900">{c.name}</span>
                        <span className="text-sm font-bold tabular-nums text-gray-900">{c.applied.week}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(c.applied.week / maxWeek) * 100}%` }} />
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {attention.length > 0 && (
        <section className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Needs attention
            </h2>
            <Link to="/team/candidates?filter=setup" className="text-sm font-semibold text-emerald-800 hover:underline">
              See all
            </Link>
          </div>
          <ul className="divide-y divide-gray-100">
            {attention.map((c) => {
              const missing = [!c.hasResume && 'CV', !c.onboarded && 'onboarding', !c.consent && 'consent'].filter(Boolean) as string[];
              return (
                <li key={c.id}>
                  <Link to={`/team/candidates/${c.id}`} className="flex items-center gap-3 py-3 hover:bg-gray-50/60">
                    <Avatar name={c.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-gray-900">{c.name}</div>
                      <div className="truncate text-xs text-gray-500">
                        {missing.length ? `Missing ${missing.join(', ')}` : `${c.applied.today} of ${c.dailyCap} applications today`}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        missing.length ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' : 'bg-sky-50 text-sky-800 ring-1 ring-sky-200'
                      }`}
                    >
                      {missing.length ? 'Setup' : 'Behind'}
                    </span>
                    <ChevronRight className="h-4 w-4 text-gray-300" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-gray-900">Latest candidates</h2>
          <Link to="/team/candidates" className="text-sm font-semibold text-emerald-800 hover:underline">
            All {totals.candidates} candidates
          </Link>
        </div>
        <CandidateTable rows={data.candidates.slice(0, 8)} emptyText="No candidates yet." />
      </section>
    </div>
  );
}
