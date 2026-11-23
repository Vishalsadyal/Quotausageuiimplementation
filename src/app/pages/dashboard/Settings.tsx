import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { ArrowRight, Check, Copy, CreditCard, Eye, EyeOff, KeyRound, Loader2, LogOut, Mail, Phone, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

// Settings: account overview, change password (POST /api/user/password), plan shortcut and log out.

const PLAN_LABEL: Record<string, string> = { free: "Free", pro: "Pro", connect: "Pro Connect", coach: "Career Coach" };

function Section({ icon: Icon, title, hint, children }: { icon: typeof UserRound; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-purple-50 text-purple-700">
          <Icon className="h-4.5 w-4.5" />
        </span>
        <div>
          <h2 className="text-sm font-bold text-gray-900">{title}</h2>
          {hint ? <p className="text-xs text-gray-500">{hint}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function PasswordInput({ id, label, value, onChange, autoComplete }: { id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 block text-xs font-semibold text-gray-700">{label}</span>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 pr-10 text-sm outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </label>
  );
}

function strength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (!pw) return { score: 0, label: "", color: "bg-gray-200" };
  if (score <= 2) return { score, label: "Weak", color: "bg-rose-500" };
  if (score === 3) return { score, label: "Okay", color: "bg-amber-500" };
  return { score, label: "Strong", color: "bg-emerald-500" };
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const s = strength(next);
  const mismatch = Boolean(confirm) && next !== confirm;
  const canSave = current.length > 0 && next.length >= 8 && next === confirm && !busy;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setBusy(true);
    try {
      const res = await fetch("/api/user/password", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) throw new Error(body?.message || "Could not change the password");
      const ended = Number(body.data?.otherSessionsEnded || 0);
      toast.success(ended ? `Password changed. Logged out ${ended} other device${ended === 1 ? "" : "s"}.` : "Password changed");
      setCurrent("");
      setNext("");
      setConfirm("");
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not change the password");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <PasswordInput id="pw-current" label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <PasswordInput id="pw-new" label="New password" value={next} onChange={setNext} autoComplete="new-password" />
          <div className="mt-1.5 flex items-center gap-2">
            <div className="flex flex-1 gap-1">
              {[1, 2, 3, 4, 5].map((i) => (
                <span key={i} className={`h-1 flex-1 rounded-full ${i <= s.score ? s.color : "bg-gray-200"}`} />
              ))}
            </div>
            <span className="w-12 text-right text-[11px] font-semibold text-gray-500">{s.label}</span>
          </div>
        </div>
        <div>
          <PasswordInput id="pw-confirm" label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          {mismatch ? <p className="mt-1 text-[11px] font-medium text-rose-600">Passwords don't match</p> : null}
        </div>
      </div>
      <p className="text-[11px] text-gray-500">At least 8 characters. Other devices are logged out after the change.</p>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <Link to="/forgot-password" className="text-xs font-semibold text-purple-700 hover:underline">
          Forgot your password, or signed up with Google?
        </Link>
        <div className="flex items-center gap-2">
        <button type="button" onClick={onDone} className="rounded-xl px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100">
          Cancel
        </button>
        <button
          type="submit"
          disabled={!canSave}
          className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Change password
        </button>
        </div>
      </div>
    </form>
  );
}

export default function Settings() {
  const { user, logout, refreshUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const initials = (user?.name || user?.email || "U")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const plan = PLAN_LABEL[user?.plan || "free"] || user?.plan || "Free";
  const teamPlan = user?.managedTeam?.name;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Account header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/80 bg-gradient-to-br from-purple-50 via-white to-indigo-50/60 p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-lg font-bold text-white shadow-md">{initials}</div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-gray-900">{user?.name || "Your account"}</h1>
            <div className="truncate text-sm text-gray-500">{user?.email}</div>
            {user?.id ? (
              // The account ID, for support ("send us your user ID").
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(user.id)
                    .then(() => toast.success("User ID copied"))
                    .catch(() => toast.error("Copy failed"));
                }}
                title="Copy user ID"
                className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-gray-500 hover:text-purple-700"
              >
                <span className="shrink-0">User ID:</span>
                <span className="truncate font-mono text-gray-700">{user.id}</span>
                <Copy className="h-3 w-3 shrink-0" />
              </button>
            ) : null}
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <span className="rounded-md border border-purple-200 bg-purple-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-800">
                {teamPlan ? "Team Pro" : plan}
              </span>
              <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${user?.onboardingCompleted ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                {user?.onboardingCompleted ? "Profile complete" : "Setup pending"}
              </span>
            </div>
          </div>
        </div>
        <button
          onClick={async () => {
            setRefreshing(true);
            await refreshUser().catch(() => null);
            setRefreshing(false);
          }}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 sm:self-center"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Section icon={UserRound} title="Account details" hint="What we have on file for you.">
            <dl className="grid gap-3 sm:grid-cols-2">
              {[
                { icon: UserRound, label: "Name", value: user?.name },
                { icon: Mail, label: "Email", value: user?.email },
                { icon: Phone, label: "Phone", value: user?.phone },
                { icon: CreditCard, label: "Plan", value: teamPlan ? `Team Pro (from ${teamPlan})` : plan },
              ].map((row) => (
                <div key={row.label} className="flex items-start gap-2.5 rounded-xl border border-gray-100 bg-gray-50/60 p-3">
                  <row.icon className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                  <div className="min-w-0">
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{row.label}</dt>
                    <dd className="truncate text-sm font-semibold text-gray-900">{row.value || "-"}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <Link to="/dashboard/profile" className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 hover:underline">
              Edit profile and resume <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Section>

          <Section icon={KeyRound} title="Password" hint="The password you use to log in.">
            {changingPassword ? (
              <ChangePassword onDone={() => setChangingPassword(false)} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-sm tracking-widest text-gray-400">••••••••</span>
                <button
                  onClick={() => setChangingPassword(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-bold text-gray-800 hover:bg-gray-50"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Change password
                </button>
              </div>
            )}
          </Section>
        </div>

        <div className="space-y-5">
          <Section icon={CreditCard} title="Plan & billing">
            <div className="rounded-xl border border-purple-100 bg-purple-50/50 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Current plan</div>
              <div className="text-base font-extrabold text-purple-800">{teamPlan ? "Team Pro" : plan}</div>
              {teamPlan ? <div className="text-xs text-gray-600">Provided by {teamPlan}</div> : null}
            </div>
            {!teamPlan ? (
              <Link
                to="/dashboard/billing"
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gray-900 py-2 text-xs font-bold text-white hover:bg-black"
              >
                {user?.plan === "free" ? "Upgrade plan" : "Manage billing"} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </Section>

          <Section icon={ShieldCheck} title="Security">
            <ul className="space-y-2 text-xs text-gray-600">
              <li className="flex gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> Passwords are stored encrypted, never in plain text.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> Changing your password logs out your other devices.
              </li>
            </ul>
            <button
              onClick={() => logout()}
              className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
            >
              <LogOut className="h-3.5 w-3.5" /> Log out of this device
            </button>
          </Section>
        </div>
      </div>
    </div>
  );
}
