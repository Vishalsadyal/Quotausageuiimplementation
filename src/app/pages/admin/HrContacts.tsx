import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Contact, Loader2, Mail, Phone, RefreshCw, Search, X } from "lucide-react";
import { EXP_BUCKETS, JOB_TYPES, JobBadges, PostDescription, WORK_MODES } from "../../components/HrJobDetails";

// Admin > HR Contacts: the shared recruiter pool (src/lib/hr-contacts.ts, app/api/admin/hr-contacts).
// Who collected contacts (from their outreach), who received them (Pro Connect), and the pool itself.

type Plan = "free" | "pro" | "coach" | "connect";
type Person = { id: string; name: string; email: string; plan: Plan };
type Summary = {
  total: number; phones: number; emails: number; new24h: number; new7d: number;
  waValid: number; waInvalid: number; waUnknown: number; emailValid: number; removals: number;
  deliveredTotal: number; deliveredToday: number; messagedTotal: number; privateOutreach: number; withLink: number;
};
type ContactRow = {
  id: string; kind: "phone" | "email"; value: string; recruiterName: string; company: string; jobTitle: string; location: string;
  postUrl: string; postSnippet: string; workMode: string; jobType: string; expMin: number | null; expMax: number | null; waStatus: string; emailStatus: string; seenCount: number; contributorCount: number; deliveries: number;
  firstSeenAt: string; lastSeenAt: string; collectedBy: Array<Person & { at: string }>;
};
type Data = {
  summary: Summary;
  contributors: Array<{ user: Person; collected: number; lastAt: string | null; privateContacts: number }>;
  receivers: Array<{ user: Person; received: number; messaged: number; lastAt: string | null }>;
  contacts: ContactRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

const PAGE_SIZE = 25;
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "-");
const n = (v: number) => v.toLocaleString("en-IN");

const planBadge: Record<Plan, string> = {
  free: "bg-gray-100 text-gray-700 border-gray-200",
  pro: "bg-violet-100 text-violet-800 border-violet-200",
  coach: "bg-amber-100 text-amber-800 border-amber-200",
  connect: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200",
};

function PlanTag({ plan }: { plan: Plan }) {
  return <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${planBadge[plan] || planBadge.free}`}>{plan}</span>;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-gray-900">{value}</div>
      {hint ? <div className="text-xs text-gray-500">{hint}</div> : null}
    </div>
  );
}

const waTone: Record<string, string> = {
  valid: "bg-emerald-50 text-emerald-700",
  invalid: "bg-rose-50 text-rose-700",
  unknown: "bg-gray-100 text-gray-500",
};

export default function HrContacts() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<"" | "phone" | "email">("");
  const [wa, setWa] = useState<"" | "valid" | "invalid" | "unknown">("");
  const [byUser, setByUser] = useState<Person | null>(null);
  const [mode, setMode] = useState("");
  const [type, setType] = useState("");
  const [exp, setExp] = useState("");
  const [location, setLocation] = useState("");
  const [link, setLink] = useState<"" | "1" | "0">("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (search) params.set("q", search);
      if (kind) params.set("kind", kind);
      if (wa) params.set("wa", wa);
      if (byUser) params.set("userId", byUser.id);
      if (mode) params.set("mode", mode);
      if (type) params.set("type", type);
      if (exp) params.set("exp", exp);
      if (location) params.set("location", location);
      if (link) params.set("link", link);
      const res = await fetch(`/api/admin/hr-contacts?${params}`, { credentials: "include" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) throw new Error(body?.message || "Failed to load HR contacts");
      setData(body.data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load HR contacts");
    } finally {
      setLoading(false);
    }
  }, [page, search, kind, wa, byUser, mode, type, exp, location, link]);

  useEffect(() => {
    void load();
  }, [load]);

  const s = data?.summary;
  const pickUser = (u: Person) => {
    setByUser(u);
    setPage(1);
    document.getElementById("hr-contacts-list")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-fuchsia-100">
            <Contact className="h-5 w-5 text-fuchsia-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">HR Contacts</h1>
            <p className="text-sm text-gray-500">The shared recruiter pool: who collected each contact, and who received them on Pro Connect.</p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {s ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Contacts in pool" value={n(s.total)} hint={`${n(s.phones)} phones · ${n(s.emails)} emails`} />
          <Stat label="New" value={`+${n(s.new7d)}`} hint={`last 7 days · +${n(s.new24h)} today`} />
          <Stat label="WhatsApp numbers" value={n(s.waValid)} hint={`on WhatsApp · ${n(s.waInvalid)} not · ${n(s.waUnknown)} unchecked`} />
          <Stat label="Emails checked" value={n(s.emailValid)} hint={`valid domain of ${n(s.emails)}`} />
          <Stat label="Given to Pro Connect" value={n(s.deliveredTotal)} hint={`${n(s.deliveredToday)} today`} />
          <Stat label="Messaged by users" value={n(s.messagedTotal)} hint={s.deliveredTotal ? `${Math.round((s.messagedTotal / s.deliveredTotal) * 100)}% of given` : "of given contacts"} />
          <Stat label="Users' own outreach list" value={n(s.privateOutreach)} hint="saved in their HR Contacts tab" />
          <Stat label="Removal requests" value={n(s.removals)} hint="recruiters who asked to be removed" />
          <Stat label="With LinkedIn post link" value={n(s.withLink)} hint={s.total ? `${Math.round((s.withLink / s.total) * 100)}% of the pool` : "of the pool"} />
        </div>
      ) : loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-fuchsia-500" /></div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-4 py-3">
            <h2 className="font-semibold text-gray-900">Top collectors</h2>
            <p className="text-xs text-gray-500">Users whose outreach added contacts to the pool. Click to see their contacts.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr><th className="px-4 py-2">User</th><th className="px-2 py-2 text-right">Collected</th><th className="px-2 py-2 text-right">Own list</th><th className="px-4 py-2 text-right">Last</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.contributors || []).map((c) => (
                  <tr key={c.user.id} className="cursor-pointer hover:bg-fuchsia-50/50" onClick={() => pickUser(c.user)}>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-1.5 font-medium text-gray-900">{c.user.name || "Unnamed"} <PlanTag plan={c.user.plan} /></div>
                      <div className="text-xs text-gray-500">{c.user.email}</div>
                    </td>
                    <td className="px-2 py-2 text-right font-bold text-fuchsia-700">{n(c.collected)}</td>
                    <td className="px-2 py-2 text-right text-gray-600">{n(c.privateContacts)}</td>
                    <td className="px-4 py-2 text-right text-xs text-gray-500">{fmt(c.lastAt)}</td>
                  </tr>
                ))}
                {data && !data.contributors.length ? <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">No contacts collected yet.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-4 py-3">
            <h2 className="font-semibold text-gray-900">Pro Connect receivers</h2>
            <p className="text-xs text-gray-500">Contacts opened by each user (up to 300 a day) and how many the user actually messaged.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr><th className="px-4 py-2">User</th><th className="px-2 py-2 text-right">Received</th><th className="px-2 py-2 text-right">Messaged</th><th className="px-4 py-2 text-right">Last</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.receivers || []).map((r) => (
                  <tr key={r.user.id}>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-1.5 font-medium text-gray-900">{r.user.name || "Unnamed"} <PlanTag plan={r.user.plan} /></div>
                      <div className="text-xs text-gray-500">{r.user.email}</div>
                    </td>
                    <td className="px-2 py-2 text-right font-bold text-gray-900">{n(r.received)}</td>
                    <td className="px-2 py-2 text-right text-emerald-700">{n(r.messaged)}</td>
                    <td className="px-4 py-2 text-right text-xs text-gray-500">{fmt(r.lastAt)}</td>
                  </tr>
                ))}
                {data && !data.receivers.length ? <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">No contacts handed out yet.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section id="hr-contacts-list" className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3">
          <h2 className="mr-auto font-semibold text-gray-900">
            All contacts {data ? <span className="text-sm font-normal text-gray-500">({n(data.pagination.total)})</span> : null}
          </h2>
          {byUser ? (
            <button type="button" onClick={() => { setByUser(null); setPage(1); }} className="inline-flex items-center gap-1 rounded-full bg-fuchsia-100 px-2.5 py-1 text-xs font-semibold text-fuchsia-800">
              Collected by {byUser.name || byUser.email} <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <form
            onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); setPage(1); }}
            className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-2"
          >
            <Search className="h-4 w-4 text-gray-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, company, number, email…" aria-label="Search contacts" className="w-44 py-1.5 text-sm outline-none sm:w-56" />
          </form>
          <select value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setWa(""); setPage(1); }} aria-label="Type" className="rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-sm">
            <option value="">Phones + emails</option>
            <option value="phone">Phones</option>
            <option value="email">Emails</option>
          </select>
          <select value={wa} onChange={(e) => { setWa(e.target.value as typeof wa); setPage(1); }} aria-label="WhatsApp status" className="rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-sm">
            <option value="">Any WhatsApp status</option>
            <option value="valid">On WhatsApp</option>
            <option value="invalid">Not on WhatsApp</option>
            <option value="unknown">Unchecked</option>
          </select>
          <select value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }} aria-label="Work mode" className="rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-sm">
            <option value="">Any work mode</option>
            {WORK_MODES.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
          <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Job type" className="rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-sm">
            <option value="">Any job type</option>
            {JOB_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
          <select value={exp} onChange={(e) => { setExp(e.target.value); setPage(1); }} aria-label="Experience" className="rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-sm">
            <option value="">Any experience</option>
            {EXP_BUCKETS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
          </select>
          <input
            value={location}
            onChange={(e) => { setLocation(e.target.value); setPage(1); }}
            placeholder="Location"
            aria-label="Location"
            className="w-28 rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-sm outline-none"
          />
          <select value={link} onChange={(e) => { setLink(e.target.value as typeof link); setPage(1); }} aria-label="Post link" className="rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-sm">
            <option value="">With or without link</option>
            <option value="1">Has post link</option>
            <option value="0">No post link</option>
          </select>
        </div>

        {loading && !data ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-fuchsia-500" /></div>
        ) : data && data.contacts.length === 0 ? (
          <div className="py-16 text-center text-sm text-gray-500">No contacts match.</div>
        ) : (
          <div className={`overflow-x-auto ${loading ? "opacity-60" : ""}`}>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2">Contact</th>
                  <th className="px-2 py-2">Recruiter / company</th>
                  <th className="px-2 py-2">Hiring for</th>
                  <th className="px-2 py-2">Collected by</th>
                  <th className="px-2 py-2 text-right">Given</th>
                  <th className="px-4 py-2 text-right">Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.contacts || []).map((c) => (
                  <tr key={c.id} className="align-top">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5 font-mono text-xs text-gray-900">
                        {c.kind === "phone" ? <Phone className="h-3.5 w-3.5 text-gray-400" /> : <Mail className="h-3.5 w-3.5 text-gray-400" />}
                        {c.kind === "phone" ? `+${c.value}` : c.value}
                      </div>
                      <span className={`mt-1 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${waTone[c.kind === "phone" ? c.waStatus : c.emailStatus] || waTone.unknown}`}>
                        {c.kind === "phone"
                          ? c.waStatus === "valid" ? "On WhatsApp" : c.waStatus === "invalid" ? "Not on WhatsApp" : "Unchecked"
                          : c.emailStatus === "valid" ? "Valid domain" : c.emailStatus === "invalid" ? "Bad domain" : "Unchecked"}
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="font-medium text-gray-900">{c.recruiterName || "-"}</div>
                      <div className="text-xs text-gray-500">{c.company || ""}</div>
                    </td>
                    <td className="max-w-md space-y-1 px-2 py-2.5 text-xs text-gray-700">
                      <div className="font-medium text-gray-900">{c.jobTitle || "-"}</div>
                      <JobBadges c={c} />
                      <PostDescription c={c} compact showMissingLink />
                    </td>
                    <td className="px-2 py-2.5 text-xs">
                      {c.collectedBy.map((u) => (
                        <button key={u.id} type="button" onClick={() => pickUser(u)} className="block text-left text-gray-700 hover:text-fuchsia-700 hover:underline">
                          {u.name || u.email} <span className="text-gray-400">· {fmt(u.at)}</span>
                        </button>
                      ))}
                      {c.contributorCount > c.collectedBy.length ? <span className="text-gray-400">+{c.contributorCount - c.collectedBy.length} more</span> : null}
                    </td>
                    <td className="px-2 py-2.5 text-right text-gray-700">{c.deliveries}</td>
                    <td className="px-4 py-2.5 text-right text-xs text-gray-500">
                      {c.seenCount}× <div>{fmt(c.lastSeenAt)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.pagination.totalPages > 1 ? (
          <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-4 py-3 text-sm">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page" className="rounded-lg border border-gray-200 bg-white p-2 disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-gray-600">Page {data.pagination.page} of {data.pagination.totalPages}</span>
            <button type="button" disabled={page >= data.pagination.totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page" className="rounded-lg border border-gray-200 bg-white p-2 disabled:opacity-40">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
