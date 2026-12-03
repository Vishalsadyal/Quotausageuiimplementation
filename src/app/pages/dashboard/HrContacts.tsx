import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import {
  CheckCircle2,
  Contact,
  Copy,
  Loader2,
  Mail,
  MessageCircle,
  Send,
  X,
} from "lucide-react";
import { Switch } from "../../components/ui/switch";
import { useAuth } from "../../context/AuthContext";
import { LockedPreview } from "../../components/LockedPreview";
import { EMPTY_JOB_FILTER, EXP_BUCKETS, JOB_TYPES, JobBadges, PostDescription, WORK_MODES, passesJobFilter, type JobFilterState } from "../../components/HrJobDetails";
import { OTHER_ROLES, matchesSearch, type HrPoolFacets } from "src/lib/hr-job-filters";
import { HrBulkSend } from "../../components/HrBulkSend";
import { HrConnectUpsell } from "../../components/HrConnectUpsell";

import { PageTitle } from "../../components/PageTitle";
// HR Contacts: recruiters other AutoApply CV users messaged from public LinkedIn hiring posts.
// Pro Connect gets 20 new contacts a day matched to their roles; everyone else sees a locked
// preview. The sharing switch is for every user (it controls whether THEIR sends add contacts).

type HrContactRow = {
  id: string;
  kind: "phone" | "email";
  value: string;
  recruiterName: string;
  company: string;
  jobTitle: string;
  location: string;
  postUrl: string;
  postSnippet: string;
  workMode: string;
  jobType: string;
  expMin: number | null;
  expMax: number | null;
  waStatus: string;
  emailStatus: string;
  lastSeenAt: string;
  contributorCount: number;
};
type Delivery = {
  id: string;
  day: string;
  sentAt: string | null;
  contact: HrContactRow;
  matchedRoles: string[];
  // Where each matched role was found: the job title, or only the post description.
  matchedWhere?: Record<string, "title" | "description">;
};
type Settings = { shareOutreachContacts: boolean; dailyEmail: boolean };
type HrContactsData =
  | {
      unlocked: false;
      dailyLimit: number;
      demoLimit: number;
      demo: Delivery[];
      rolePhrases: string[];
      settings: Settings;
      pool: HrPoolFacets;
      preview: { freshThisWeek: number; matchingYourRoles: number; samples: Array<{ jobTitle: string; company: string }> };
    }
  | {
      unlocked: true;
      day: string;
      dailyLimit: number; // contacts that can be shown a day (anti-scraping cap)
      pageSize: number;
      viewedToday: number;
      available: number; // not shown yet and matching the current filters
      pool: HrPoolFacets;
      settings: Settings;
      roles: string[];
      rolePhrases: string[];
      today: Delivery[];
      history: Delivery[];
    };

function passesRoles(d: Delivery, roles: string[]) {
  return roles.length === 0 || roles.some((r) => (r === OTHER_ROLES ? d.matchedRoles.length === 0 : d.matchedRoles.includes(r)));
}

/**
 * How many pool contacts match the page's filters, from the pool counts: exact for one filter; with several,
 * the smallest single count (an upper bound, never more than really match).
 */
function filteredPoolCount(pool: HrPoolFacets, roles: string[], job: JobFilterState) {
  const counts: number[] = [];
  if (roles[0]) counts.push(roles[0] === OTHER_ROLES ? pool.otherRoles : pool.roles[roles[0]] || 0);
  if (job.modes[0]) counts.push(pool.modes[job.modes[0]] || 0);
  if (job.types[0]) counts.push(pool.types[job.types[0]] || 0);
  if (job.exp) counts.push(pool.exp[job.exp] || 0);
  if (job.location) counts.push(pool.locations.find(([place]) => place === job.location)?.[1] || 0);
  return counts.length ? Math.min(...counts) : pool.total;
}

/** The page's filters as API query parameters (Pro Connect's "Load more" and the "available" count use them). */
function filterParams(roles: string[], job: JobFilterState, search: string) {
  const p = new URLSearchParams();
  if (search) p.set("q", search);
  if (roles[0]) p.set("role", roles[0]);
  if (job.modes[0]) p.set("mode", job.modes[0]);
  if (job.types[0]) p.set("type", job.types[0]);
  if (job.exp) p.set("exp", job.exp);
  if (job.location) p.set("location", job.location);
  return p;
}

function timeAgo(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return `${Math.floor(days / 30)} mo ago`;
}

function introMessage(c: HrContactRow, myName: string) {
  const greeting = c.recruiterName && c.recruiterName !== "Recruiter" ? `Hi ${c.recruiterName.split(" ")[0]},` : "Hi,";
  const role = c.jobTitle ? `the ${c.jobTitle} role` : "your opening";
  const at = c.company ? ` at ${c.company}` : "";
  return `${greeting}\n\nI saw your post about ${role}${at} and I'd love to be considered. I think my experience is a strong fit, and I can share my resume right away.\n\nThanks,\n${myName}`;
}

export default function HrContacts() {
  const { user } = useAuth();
  const [data, setData] = useState<HrContactsData | null>(null);

  // Keep the menu's "HR Contacts (N new)" count in step with this page (DashboardLayout reads the same key).
  const newThisWeek = data?.pool?.newThisWeek;
  useEffect(() => {
    if (!user?.id || typeof newThisWeek !== "number") return;
    try {
      window.localStorage.setItem(`cp:hrNew:${user.id}`, JSON.stringify({ count: newThisWeek, at: Date.now() }));
    } catch {
      // storage blocked: the menu fetches the count itself
    }
    window.dispatchEvent(new CustomEvent("cp:hrContactsNew", { detail: { count: newThisWeek } }));
  }, [user?.id, newThisWeek]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"today" | "history">("today");
  const [savingSetting, setSavingSetting] = useState<keyof Settings | null>(null);
  const [composeFor, setComposeFor] = useState<Delivery | null>(null);
  const [roleFilter, setRoleFilter] = useState<string[]>([]);
  const [jobFilter, setJobFilter] = useState<JobFilterState>(EMPTY_JOB_FILTER);

  // Filters what is on screen right away; the API gets it once typing stops.
  const [search, setSearch] = useState("");
  const [apiSearch, setApiSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setApiSearch(search.trim()), 600);
    return () => window.clearTimeout(timer);
  }, [search]);

  const [loadingMore, setLoadingMore] = useState(false);

  // The filters go to the API too: "available" (and Load more) count only contacts matching them.
  const load = useCallback(
    async (withHistory = false, more = false) => {
      if (more) setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const params = filterParams(roleFilter, jobFilter, apiSearch);
        if (withHistory) params.set("history", "1");
        if (more) params.set("more", "1");
        const query = params.toString();
        const res = await fetch(`/api/user/hr-contacts${query ? `?${query}` : ""}`, { credentials: "include" });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.success) throw new Error(body?.message || "Could not load HR contacts");
        setData(body.data as HrContactsData);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load HR contacts");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [roleFilter, jobFilter, apiSearch]
  );

  useEffect(() => {
    void load(tab === "history");
  }, [load, tab]);

  const saveSetting = async (key: keyof Settings, value: boolean) => {
    if (!data) return;
    setSavingSetting(key);
    const previous = data.settings;
    setData({ ...data, settings: { ...previous, [key]: value } } as HrContactsData);
    try {
      const res = await fetch("/api/user/hr-contacts", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      if (!res.ok) throw new Error();
      toast.success("Saved");
    } catch {
      setData({ ...data, settings: previous } as HrContactsData);
      toast.error("Could not save, try again");
    } finally {
      setSavingSetting(null);
    }
  };

  // Contacts the extension messaged (it saves them on the account itself).
  const showSent = (ids: string[]) => {
    const sent = new Set(ids);
    const isNew = (x: Delivery) => !x.sentAt && sent.has(x.id);
    const mark = (x: Delivery) => (isNew(x) ? { ...x, sentAt: new Date().toISOString() } : x);
    setData((d) => (d?.unlocked && (d.today.some(isNew) || d.history.some(isNew)) ? { ...d, today: d.today.map(mark), history: d.history.map(mark) } : d));
  };

  const markSent = async (delivery: Delivery) => {
    if (delivery.id.startsWith("demo-")) {
      setData((d) => (d && d.unlocked === false ? { ...d, demo: d.demo.map((x) => (x.id === delivery.id ? { ...x, sentAt: new Date().toISOString() } : x)) } : d));
      return; // free demo contacts are not stored as deliveries
    }
    showSent([delivery.id]);
    await fetch("/api/user/hr-contacts/sent", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deliveryId: delivery.id }),
    }).catch(() => null);
  };

  const openWhatsApp = (delivery: Delivery) => {
    const text = encodeURIComponent(introMessage(delivery.contact, user?.name || ""));
    window.open(`https://wa.me/${delivery.contact.value}?text=${text}`, "_blank", "noopener");
    // Opening the chat doesn't mean it was sent, and a contact marked "Sent" is skipped by "Message all".
    toast("Did you send the WhatsApp message?", {
      id: `wa-sent-${delivery.id}`,
      duration: 120_000,
      action: { label: "Yes, sent", onClick: () => void markSent(delivery) },
    });
  };

  const copyValue = async (c: HrContactRow) => {
    try {
      await navigator.clipboard.writeText(c.kind === "phone" ? `+${c.value}` : c.value);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed");
    }
  };

  // Role filter: any selected role (or "Other") keeps a contact; job filters apply on top. They hide loaded rows,
  // and "Load more" fetches more contacts that match them.
  const passesRoleFilter = useCallback(
    (d: Delivery) =>
      passesJobFilter(d.contact, jobFilter) &&
      passesRoles(d, roleFilter) &&
      matchesSearch(search, [d.contact.jobTitle, d.contact.company, d.contact.recruiterName, d.contact.location, d.contact.postSnippet]),
    [roleFilter, jobFilter, search]
  );

  const visibleToday = useMemo(() => (data?.unlocked ? data.today.filter(passesRoleFilter) : []), [data, passesRoleFilter]);

  const historyByDay = useMemo(() => {
    if (!data?.unlocked) return [];
    const groups = new Map<string, Delivery[]>();
    for (const d of data.history.filter(passesRoleFilter)) groups.set(d.day, [...(groups.get(d.day) || []), d]);
    return Array.from(groups.entries());
  }, [data, passesRoleFilter]);

  // "Message all": what is on screen, minus contacts already messaged or known to be unreachable.
  const toMessage = useMemo(
    () =>
      (tab === "today" ? visibleToday : historyByDay.flatMap(([, items]) => items))
        .filter((d) => !d.sentAt && (d.contact.kind === "phone" ? d.contact.waStatus : d.contact.emailStatus) !== "invalid")
        .map(({ id, contact: c }) => ({ id, kind: c.kind, value: c.value, name: c.recruiterName, company: c.company, jobTitle: c.jobTitle })),
    [tab, visibleToday, historyByDay]
  );



  return (
    <div className="space-y-4">
      <PageTitle
        icon={<Contact className="w-5 h-5 text-emerald-600 shrink-0" />}
        title="HR Contacts"
        subtitle="Recruiters who recently shared their WhatsApp or email in LinkedIn hiring posts, matched to the roles you want."
        badge={
          data && data.unlocked === false && data.demo.length > 0 ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">{data.demo.length} free today</span>
              <Link to="/dashboard/billing" className="whitespace-nowrap text-emerald-700 hover:underline">
                See all {data.pool.total} →
              </Link>
            </span>
          ) : null
        }
        tip={
          data && data.unlocked === false && data.demo.length > 0
            ? `Your ${data.demo.length} free HR contacts for today: real recruiters hiring now, message them for free. Pro Connect shows you all ${data.pool.total} recruiters hiring for your roles.`
            : null
        }
      />

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {!data && loading && (
        <div className="flex items-center justify-center rounded-2xl border border-gray-200 bg-white py-16 text-sm text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading contacts…
        </div>
      )}

      {data && data.unlocked === false && (
        <LockedView data={data} onWhatsApp={openWhatsApp} onEmail={setComposeFor} onCopy={copyValue} />
      )}

      {data?.unlocked && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 text-xs font-semibold">
              {(["today", "history"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`rounded-lg px-3 py-1.5 ${tab === t ? "bg-emerald-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}
                >
                  {t === "today" ? `Today (${data.today.length})` : "Earlier"}
                </button>
              ))}
            </div>
            {user?.id && <HrBulkSend contacts={toMessage} userId={user.id} myName={user.name || ""} onSent={showSent} />}
          </div>

          <FilterRow
            search={search}
            onSearch={setSearch}
            roles={data.rolePhrases}
            facets={data.pool}
            shown={tab === "today" ? visibleToday.length : historyByDay.reduce((n, [, items]) => n + items.length, 0)}
            role={roleFilter[0] || ""}
            onRole={(r) => setRoleFilter(r ? [r] : [])}
            job={jobFilter}
            onJob={setJobFilter}
          />

          {tab === "today" &&
            (visibleToday.length ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {visibleToday.map((d) => (
                  <ContactCard key={d.id} delivery={d} onWhatsApp={openWhatsApp} onEmail={setComposeFor} onCopy={copyValue} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center text-sm text-gray-500">
                {data.today.length
                  ? data.available > 0
                    ? "None of the loaded contacts match these filters yet. Load more below to get ones that do."
                    : "No contacts match these filters. Clear the filters to see all of today's contacts."
                  : "No new contacts right now. New recruiters are added all day, check back later."}
              </div>
            ))}

          {/* Load more: the next page of contacts matching the filters, up to the daily view limit. */}
          {tab === "today" && (
            <div className="flex flex-col items-center gap-1.5 py-1">
              {data.viewedToday >= data.dailyLimit ? (
                <p className="text-xs text-gray-500">
                  You&apos;ve opened {data.viewedToday} contacts today, the daily limit. {data.available > 0 ? `${data.available} more are waiting for you tomorrow.` : ""}
                </p>
              ) : data.available > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => void load(false, true)}
                    disabled={loadingMore}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {loadingMore ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    Load {Math.min(data.pageSize, data.available, data.dailyLimit - data.viewedToday)} more
                  </button>
                  <span className="text-[11px] text-gray-500">
                    {data.available} more {apiSearch || roleFilter.length || jobFilter.modes.length || jobFilter.types.length || jobFilter.exp || jobFilter.location ? "match these filters" : "match your roles"} ·{" "}
                    {data.viewedToday} of {data.dailyLimit} opened today
                  </span>
                </>
              ) : data.today.length ? (
                <p className="text-xs text-gray-500">That&apos;s every matching contact for now. New recruiters are added all day.</p>
              ) : null}
            </div>
          )}

          {tab === "history" &&
            (historyByDay.length ? (
              historyByDay.map(([day, items]) => (
                <div key={day} className="space-y-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400">{day}</h2>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {items.map((d) => (
                      <ContactCard key={d.id} delivery={d} onWhatsApp={openWhatsApp} onEmail={setComposeFor} onCopy={copyValue} />
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center text-sm text-gray-500">
                {loading
                  ? "Loading…"
                  : data.history.length
                    ? "No earlier contacts match these filters. Clear the filters to see them all."
                    : "Contacts from earlier days will show here."}
              </div>
            ))}
        </>
      )}

      {data && (
        <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3">
          <h2 className="text-sm font-bold text-gray-900">Settings</h2>
          <SettingRow
            title="Share recruiters I message"
            description="When you send a WhatsApp or email from the extension, the recruiter's name, contact and role are added to the shared HR Contacts list. Turning this off stops your future sends from being added."
            checked={data.settings.shareOutreachContacts}
            busy={savingSetting === "shareOutreachContacts"}
            onChange={(v) => void saveSetting("shareOutreachContacts", v)}
          />
          {data.unlocked && (
            <SettingRow
              title="Email me my contacts every morning"
              description={`Your first ${data.pageSize} matching contacts of the day, sent to ${user?.email || "your email"} at about 9 AM IST.`}
              checked={data.settings.dailyEmail}
              busy={savingSetting === "dailyEmail"}
              onChange={(v) => void saveSetting("dailyEmail", v)}
            />
          )}
        </div>
      )}

      {composeFor && (
        <EmailComposer
          delivery={composeFor}
          myName={user?.name || ""}
          onClose={() => setComposeFor(null)}
          onSent={() => {
            void markSent(composeFor);
            setComposeFor(null);
          }}
        />
      )}
    </div>
  );
}

/** All filters in one compact row of dropdowns: role, work mode, job type, experience, location. */
function FilterRow({
  roles,
  facets,
  shown,
  role,
  onRole,
  job,
  onJob,
  search = "",
  onSearch,
}: {
  search?: string;
  onSearch?: (search: string) => void;
  roles: string[];
  facets: HrPoolFacets; // counts over every matching contact in the pool, not only the loaded ones
  shown: number;
  role: string;
  onRole: (role: string) => void;
  job: JobFilterState;
  onJob: (next: JobFilterState) => void;
}) {
  const active = Boolean(search.trim() || role || job.modes.length || job.types.length || job.exp || job.location);
  // Roles with no contacts in the pool are left out (the selected one always stays).
  const roleOptions = roles.filter((r) => (facets.roles[r] || 0) > 0 || r === role);
  const select = (on: boolean) =>
    `h-8 rounded-lg border px-2 text-xs ${on ? "border-emerald-500 bg-emerald-50 font-semibold text-emerald-800" : "border-gray-200 bg-white text-gray-700"}`;
  const count = (n: number | undefined) => ` (${n || 0})`;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2">
      <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Filters</span>
      {onSearch && (
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          maxLength={80}
          placeholder="Search company, recruiter, skill…"
          aria-label="Search contacts"
          className={`w-56 ${select(!!search.trim())}`}
        />
      )}
      {roles.length > 0 ? (
        <select value={role} onChange={(e) => onRole(e.target.value)} aria-label="Role" className={select(!!role)}>
          <option value="">All roles{count(facets.total)}</option>
          {roleOptions.map((r) => (
            <option key={r} value={r}>{r}{count(facets.roles[r])}</option>
          ))}
          {facets.otherRoles > 0 && <option value={OTHER_ROLES}>Other roles{count(facets.otherRoles)}</option>}
        </select>
      ) : (
        <Link to="/dashboard/jobs/linkedin/preferences" className="text-xs font-semibold text-emerald-700 hover:underline">
          Add target roles
        </Link>
      )}
      <select value={job.modes[0] || ""} onChange={(e) => onJob({ ...job, modes: e.target.value ? [e.target.value] : [] })} aria-label="Work mode" className={select(job.modes.length > 0)}>
        <option value="">Any work mode</option>
        {WORK_MODES.map((m) => (
          <option key={m.key} value={m.key}>{m.label}{count(facets.modes[m.key])}</option>
        ))}
      </select>
      <select value={job.types[0] || ""} onChange={(e) => onJob({ ...job, types: e.target.value ? [e.target.value] : [] })} aria-label="Job type" className={select(job.types.length > 0)}>
        <option value="">Any job type</option>
        {JOB_TYPES.map((t) => (
          <option key={t.key} value={t.key}>{t.label}{count(facets.types[t.key])}</option>
        ))}
      </select>
      <select value={job.exp} onChange={(e) => onJob({ ...job, exp: e.target.value })} aria-label="Experience" className={select(!!job.exp)}>
        <option value="">Any experience</option>
        {EXP_BUCKETS.map((b) => (
          <option key={b.key} value={b.key}>{b.label}{count(facets.exp[b.key])}</option>
        ))}
      </select>
      <select value={job.location} onChange={(e) => onJob({ ...job, location: e.target.value })} aria-label="Location" className={select(!!job.location)}>
        <option value="">Any location</option>
        {facets.locations.map(([l, n]) => (
          <option key={l} value={l}>{l}{count(n)}</option>
        ))}
      </select>
      <span className="ml-auto text-[11px] text-gray-500">
        {active ? `Showing ${shown} loaded · ${facets.total} match your roles` : `${facets.total} contact${facets.total === 1 ? "" : "s"} match your roles`}
        {active && (
          <button
            type="button"
            onClick={() => {
              onRole("");
              onJob(EMPTY_JOB_FILTER);
              onSearch?.("");
            }}
            className="ml-2 font-semibold text-emerald-700 hover:underline"
          >
            Clear
          </button>
        )}
      </span>
    </div>
  );
}

const FALLBACK_SAMPLES = [
  { jobTitle: "React Developer", company: "Fintech startup" },
  { jobTitle: "Data Analyst", company: "E-commerce company" },
  { jobTitle: "Java Backend Engineer", company: "SaaS company" },
  { jobTitle: "UI/UX Designer", company: "Product studio" },
  { jobTitle: "DevOps Engineer", company: "Cloud services" },
  { jobTitle: "Business Analyst", company: "Consulting firm" },
];

// Made-up contacts in the shape of the real list, for the blurred preview. Only job titles and
// companies come from the server; numbers and emails are never sent to locked accounts.
function sampleDeliveries(samples: Array<{ jobTitle: string; company: string }>): Delivery[] {
  return [...samples, ...FALLBACK_SAMPLES].slice(0, 6).map((s, i) => {
    const isEmail = i % 3 === 2;
    return {
      id: `sample-${i}`,
      day: "",
      sentAt: null,
      matchedRoles: [],
      contact: {
        id: `sample-${i}`,
        kind: isEmail ? "email" : "phone",
        value: isEmail ? "hiring@company.com" : "919800000000",
        recruiterName: "Recruiter",
        company: s.company || "Company",
        jobTitle: s.jobTitle || "Hiring",
        location: "India",
        postUrl: "https://www.linkedin.com",
        postSnippet: "We're hiring! Share your CV on WhatsApp or email. Immediate joiners preferred.",
        workMode: ["remote", "hybrid", "onsite"][i % 3],
        jobType: i % 4 === 3 ? "internship" : "fulltime",
        expMin: i % 4 === 3 ? 0 : 1 + (i % 3) * 2,
        expMax: i % 4 === 3 ? 1 : 3 + (i % 3) * 2,
        waStatus: "valid",
        emailStatus: "valid",
        lastSeenAt: new Date().toISOString(),
        contributorCount: 1,
      },
    };
  });
}

function LockedView({
  data,
  onWhatsApp,
  onEmail,
  onCopy,
}: {
  data: Extract<HrContactsData, { unlocked: false }>;
  onWhatsApp: (d: Delivery) => void;
  onEmail: (d: Delivery) => void;
  onCopy: (c: HrContactRow) => void;
}) {
  const { preview, demo } = data;
  const lockedCount = Math.max(0, data.pool.total - demo.length);
  // The same filters Pro Connect has, working on today's free contacts. The counts are the whole pool's:
  // a peek at how many recruiters Pro Connect would show for each option.
  const [roleFilter, setRoleFilter] = useState<string[]>([]);
  const [jobFilter, setJobFilter] = useState<JobFilterState>(EMPTY_JOB_FILTER);
  const facets = data.pool;
  const shown = useMemo(() => demo.filter((d) => passesJobFilter(d.contact, jobFilter) && passesRoles(d, roleFilter)), [demo, jobFilter, roleFilter]);
  // Blurred cards stand for the rest of the daily list; they are made up, never real contacts.
  const samples = useMemo(() => sampleDeliveries(preview.samples), [preview.samples]);
  const noop = () => undefined;
  const topRole = Object.entries(data.pool.roles).sort((a, b) => b[1] - a[1])[0]?.[0];
  return (
    <div className="space-y-4">
      {/* The one upgrade banner, at the top of the page. When the filters find no free contact it shows
          how many Pro Connect contacts match them instead. */}
      <HrConnectUpsell
        pool={data.pool}
        samples={preview.samples}
        topRole={topRole}
        slim
        freeCount={demo.length}
        matchingFilters={demo.length > 0 && shown.length === 0 ? filteredPoolCount(data.pool, roleFilter, jobFilter) : undefined}
      />

      {demo.length > 0 && (
        <div className="space-y-2">
          <FilterRow
            roles={data.rolePhrases}
            facets={facets}
            shown={shown.length}
            role={roleFilter[0] || ""}
            onRole={(r) => setRoleFilter(r ? [r] : [])}
            job={jobFilter}
            onJob={setJobFilter}
          />
          {shown.length ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {shown.map((d) => (
                <ContactCard key={d.id} delivery={d} onWhatsApp={onWhatsApp} onEmail={onEmail} onCopy={onCopy} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-gray-200 bg-white px-6 py-4 text-center text-sm text-gray-500">
              None of today&apos;s free contacts match these filters.
            </div>
          )}
        </div>
      )}

      <LockedPreview
        bare
        title={
          demo.length > 0
            ? `${lockedCount} more HR contacts match your roles`
            : preview.matchingYourRoles > 0
              ? `${preview.matchingYourRoles} recruiters hiring for your roles this week`
              : `${preview.freshThisWeek} recruiters shared their contact this week`
        }
        description={`See every HR contact hiring for your roles (${data.pool.total} right now), WhatsApp-checked numbers and recruiter emails from real hiring posts, plus an email with new ones every morning. Includes everything in Pro.`}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {samples.map((d) => (
            <ContactCard key={d.id} delivery={d} onWhatsApp={noop} onEmail={noop} onCopy={noop} />
          ))}
        </div>
      </LockedPreview>
    </div>
  );
}

function ContactCard({
  delivery,
  onWhatsApp,
  onEmail,
  onCopy,
}: {
  delivery: Delivery;
  onWhatsApp: (d: Delivery) => void;
  onEmail: (d: Delivery) => void;
  onCopy: (c: HrContactRow) => void;
}) {
  const c = delivery.contact;
  const isPhone = c.kind === "phone";
  const verified = isPhone ? c.waStatus === "valid" : c.emailStatus === "valid";
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-bold text-gray-900 truncate">{c.jobTitle || "Hiring"}</div>
          <div className="text-xs text-gray-500 truncate">
            {[c.company, c.recruiterName].filter(Boolean).join(" · ") || "Recruiter"}
          </div>
        </div>
        {delivery.sentAt ? (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">
            <CheckCircle2 className="w-3 h-3" /> Sent
          </span>
        ) : (
          <span className="shrink-0 text-[10px] text-gray-400">posted {timeAgo(c.lastSeenAt)}</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {isPhone ? <MessageCircle className="w-4 h-4 text-emerald-600" /> : <Mail className="w-4 h-4 text-sky-600" />}
        <span className="font-medium text-gray-900 break-all">{isPhone ? `+${c.value}` : c.value}</span>
        {verified && (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            {isPhone ? "On WhatsApp" : "Email OK"}
          </span>
        )}
        {c.contributorCount > 1 && <span className="text-[10px] text-gray-400">found by {c.contributorCount} users</span>}
      </div>

      {/* Why it is listed: the user's role / skill it matched, in the job title or the post description. */}
      {delivery.matchedRoles.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Matched</span>
          {delivery.matchedRoles.slice(0, 4).map((role) => (
            <span key={role} className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
              {role}
              <span className="font-normal text-violet-500"> · in {delivery.matchedWhere?.[role] === "title" ? "title" : "description"}</span>
            </span>
          ))}
        </div>
      )}

      <JobBadges c={c} />

      <PostDescription c={c} />

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {isPhone ? (
          <button
            type="button"
            onClick={() => onWhatsApp(delivery)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onEmail(delivery)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
          >
            <Send className="w-3.5 h-3.5" /> Email
          </button>
        )}
        <button
          type="button"
          onClick={() => onCopy(c)}
          className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <Copy className="w-3.5 h-3.5" /> Copy
        </button>
      </div>
    </div>
  );
}

function SettingRow({
  title,
  description,
  checked,
  busy,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  busy: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="text-xs font-semibold text-gray-900">{title}</div>
        <p className="text-[11px] text-gray-500 mt-0.5 max-w-2xl">{description}</p>
      </div>
      <Switch checked={checked} disabled={busy} onCheckedChange={onChange} aria-label={title} />
    </div>
  );
}

// Sends through the existing HR outreach mailer: from AutoApply CV, replies go to the user.
function EmailComposer({
  delivery,
  myName,
  onClose,
  onSent,
}: {
  delivery: Delivery;
  myName: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const c = delivery.contact;
  const [subject, setSubject] = useState(`Application: ${c.jobTitle || "your opening"}${c.company ? ` at ${c.company}` : ""}`);
  const [body, setBody] = useState(introMessage(c, myName));
  const [sending, setSending] = useState(false);

  const send = async () => {
    setSending(true);
    try {
      const res = await fetch("/api/user/hr-outreach/send", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail: c.value, toName: c.recruiterName, subject, body, company: c.company }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.success) throw new Error(result?.error || "Email not sent");
      toast.success(`Email sent to ${c.value}`);
      onSent();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Email not sent");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true" aria-label="Email recruiter">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <div className="min-w-0">
            <div className="text-sm font-bold text-gray-900">Email {c.recruiterName || "recruiter"}</div>
            <div className="text-[11px] text-gray-500 truncate">To {c.value} · replies come to your email</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2 p-4">
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            aria-label="Subject"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={9}
            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            aria-label="Message"
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-100 px-4 py-3">
          <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || !subject.trim() || !body.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Send email
          </button>
        </div>
      </div>
    </div>
  );
}
