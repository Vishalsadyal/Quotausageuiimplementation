import { underPerDay } from "src/lib/per-day";
import { isUnlimitedPlan } from "src/lib/plans";
import { Link } from 'react-router';
import { CreditCard, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useExtensionPipelineStats } from '../hooks/useExtensionPipelineStats';

// The user's plan, today's applies, Hires and recruiter messages, with Upgrade / Billing.
// Shown on the dashboard home (moved there from the sidebar). Team candidates see "Plan provided by <team>".
export function PlanCard() {
  const { user } = useAuth();
  const extensionStats = useExtensionPipelineStats();
  const dailyCap = Math.max(1, user?.dailyHireCap ?? 3);
  const mergedDailyUsed = Math.min(dailyCap, Math.max(user?.dailyHireUsed ?? 0, extensionStats.loaded ? extensionStats.appliedToday : 0));
  const hireBalance = user?.hireBalance ?? 0;
  const outreachBonus = user?.outreachBonusHires ?? 0;
  const freeLeft = user?.plan === 'free' ? Math.max(0, dailyCap - mergedDailyUsed) : 0;
  const isUnlimited = isUnlimitedPlan(user?.plan);
  const managingTeamName = user?.managedTeam?.name || '';
  const isTeamPro = Boolean(managingTeamName) && user?.plan === 'pro';
  const planText = isTeamPro ? 'Team Pro' : user?.plan || 'Free';

  return (
    <div className="p-3.5 bg-white border border-gray-200/80 rounded-xl shadow-xs space-y-2.5">
      {/* Plan badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Plan</span>
          <span
            className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-md border tracking-wider ${
              isTeamPro
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : isUnlimited
                ? 'bg-purple-100 text-purple-800 border-purple-300'
                : user?.plan === 'coach'
                ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                : 'bg-gray-100 text-gray-700 border-gray-200'
            }`}
          >
            {planText}
          </span>
        </div>
        {!isUnlimited && hireBalance > 0 ? (
          <span className="text-[11px] font-bold text-purple-700 whitespace-nowrap">{hireBalance.toLocaleString()} Hires</span>
        ) : null}
      </div>

      {isUnlimited ? (
        <div className="text-[10px] text-gray-500 flex justify-between items-center bg-gray-50/80 px-2 py-1 rounded-lg border border-gray-100">
          <span>Applies today</span>
          <span className="font-semibold text-gray-800">{mergedDailyUsed} · Unlimited</span>
        </div>
      ) : (
        /* What a free user has right now: today's free applies and the signup recruiter messages. */
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-purple-100 bg-purple-50/60 px-2 py-1.5">
            <div className="text-base font-extrabold leading-tight text-purple-700">
              {user?.plan === 'free' ? freeLeft : Math.max(0, dailyCap - mergedDailyUsed)}
              <span className="text-[10px] font-semibold text-purple-400">/{dailyCap}</span>
            </div>
            <div className="text-[10px] font-medium leading-tight text-gray-600">applies left today · {dailyCap} free each day</div>
          </div>
          <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 px-2 py-1.5">
            <div className="text-base font-extrabold leading-tight text-emerald-700">{outreachBonus}</div>
            <div className="text-[10px] font-medium leading-tight text-gray-600">free recruiter messages</div>
          </div>
        </div>
      )}

      {/* Upgrade or Manage Billing (a team-managed plan is paid by the team) */}
      {isTeamPro ? (
        <div className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-center text-[11px] font-semibold text-emerald-800">
          Plan provided by {managingTeamName}
        </div>
      ) : user?.plan !== 'pro' && user?.plan !== 'coach' && user?.plan !== 'connect' ? (
        <div className="space-y-1.5 pt-0.5">
          <Link
            to="/dashboard/billing"
            className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-xs hover:shadow-purple-500/20 transition-all cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 fill-white text-white" />
            <span>Starter ₹99 for 7 days · {underPerDay(99, 7)}</span>
          </Link>
          <Link
            to="/dashboard/billing"
            className="w-full flex items-center justify-center gap-1 py-1 px-2 text-[10px] font-medium text-gray-500 hover:text-purple-700 transition-colors"
          >
            <CreditCard className="w-3 h-3" />
            <span>Manage Billing / Top Up</span>
          </Link>
        </div>
      ) : (
        <Link
          to="/dashboard/billing"
          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-colors"
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Manage Billing</span>
        </Link>
      )}
    </div>
  );
}

export default PlanCard;
