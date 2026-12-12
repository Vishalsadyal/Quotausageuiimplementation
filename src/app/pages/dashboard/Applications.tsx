import { LoadingPanel } from "../../components/LoadingPanel";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Search,
  Calendar,
  FileText,
  RefreshCw,
  ExternalLink,
  Copy,
  Check,
  Zap,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { buildJobSourceUrl, cleanJobText, inferJobProvider, jobProviderLabel, parseExternalJobId } from "src/lib/job-source";
import type { ExtensionProvider } from "src/lib/extension-providers";

import { PageTitle } from "../../components/PageTitle";
import { useSearchParams } from "react-router";
type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled" | "dead_letter";
type DisplayStatus = JobStatus | "skipped";

type Job = {
  id: string;
  status: JobStatus;
  createdAt: string;
  errorMessage?: string | null;
  criteriaJson?: Record<string, unknown>;
};

type PreparedJob = Job & {
  title: string;
  company: string;
  reason: string;
  provider: ExtensionProvider;
  sourceLabel: string;
  sourceUrl: string;
  externalJobId: string;
  displayStatus: DisplayStatus;
  createdLabel: string;
};

const STATUS_BADGES: Record<DisplayStatus, string> = {
  queued: "text-violet-700 bg-violet-100 border-violet-200",
  running: "text-sky-700 bg-sky-100 border-sky-200",
  succeeded: "text-emerald-700 bg-emerald-100 border-emerald-200",
  failed: "text-rose-700 bg-rose-100 border-rose-200",
  cancelled: "text-amber-700 bg-amber-100 border-amber-200",
  skipped: "text-amber-700 bg-amber-100 border-amber-200",
  dead_letter: "text-red-700 bg-red-100 border-red-200",
};

const REASON_CODE_LABELS: Record<string, string> = {
  NO_APPLY_BUTTON: "No Easy Apply button",
  APPLIED_CACHE_HIT: "Already applied earlier",
  RECENTLY_RETRIED: "Skipped: recently retried",
  EASY_APPLY_MODAL_MISSING: "Easy Apply form not opened",
  MAX_SKIPS_REACHED: "Skipped: max skips reached",
  REQUIRED_CUSTOM_FIELDS: "Pending user input",
  PENDING_USER_INPUT: "Pending user input",
  BAD_WORD_TITLE: "Excluded word in the job title",
  BAD_WORD_DESCRIPTION: "Excluded word in the job description",
  ABOUT_COMPANY_BAD_WORD: "Excluded word in the company description",
  TOO_MANY_APPLICANTS: "More applicants than your limit",
  KEYWORD_MISMATCH: "Title does not match your job titles",
  WORK_MODE_FILTER_MISMATCH: "Work mode does not match (remote / on-site / hybrid)",
  BLACKLISTED_COMPANY: "Company is on your blocked list",
  NOT_ONLY_COMPANY: "Not one of your chosen companies",
  ALREADY_APPLIED: "Already applied earlier",
};

function formatReasonCode(value: unknown) {
  const raw = cleanJobText(value);
  if (!raw) return "";
  const upper = raw.toUpperCase();
  if (REASON_CODE_LABELS[upper]) return REASON_CODE_LABELS[upper];
  return raw
    .toLowerCase()
    .split(/[_\s]+/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function normalizeJobTitle(value: unknown) {
  let text = cleanJobText(value);
  if (!text) return "Auto-Apply Job";
  text = text.replace(/\s+with verification$/i, "");
  const doubledNoSpace = text.match(/^(.{4,}?)\1$/i);
  if (doubledNoSpace?.[1]) text = cleanJobText(doubledNoSpace[1]);
  const doubledWithSpace = text.match(/^(.{4,}?)\s+\1$/i);
  if (doubledWithSpace?.[1]) text = cleanJobText(doubledWithSpace[1]);
  return text || "Auto-Apply Job";
}

function getJobReason(job: Job) {
  const code = cleanJobText(job.criteriaJson?.reasonCode);
  const explicit = cleanJobText(job.criteriaJson?.reason || job.errorMessage);
  // The exclude word that caused the skip, e.g. Excluded word in the job description: "Sales".
  const word = cleanJobText(job.criteriaJson?.matchedWord);
  if (code) return word ? `${formatReasonCode(code)}: "${word}"` : formatReasonCode(code);
  if (explicit) return explicit;
  return "";
}

function getDisplayStatus(job: Job): DisplayStatus {
  if (job.status === "cancelled") return "skipped";
  return job.status;
}

function statusLabel(value: DisplayStatus) {
  if (value === "succeeded") return "submitted";
  if (value === "dead_letter") return "dead letter";
  return value;
}

type StatusFilter = "" | "submitted" | "failed" | "skipped";
const STATUS_CARDS = [
  { id: "", label: "All", count: "total", box: "border-gray-200/80 bg-white", text: "text-gray-500", number: "text-gray-900", ring: "ring-gray-400" },
  { id: "submitted", label: "Submitted", count: "submitted", box: "border-emerald-200 bg-emerald-50/70", text: "text-emerald-700", number: "text-emerald-800", ring: "ring-emerald-500" },
  { id: "failed", label: "Failed", count: "failed", box: "border-rose-200 bg-rose-50/70", text: "text-rose-700", number: "text-rose-800", ring: "ring-rose-500" },
  { id: "skipped", label: "Skipped", count: "skipped", box: "border-amber-200 bg-amber-50/70", text: "text-amber-700", number: "text-amber-800", ring: "ring-amber-500" },
] as const;

function JobActions({
  sourceUrl,
  sourceLabel,
  externalJobId,
  copiedJobId,
  onCopy,
  compact = false,
}: {
  sourceUrl: string;
  sourceLabel: string;
  externalJobId: string;
  copiedJobId: string;
  onCopy: (jobId: string) => Promise<void>;
  compact?: boolean;
}) {
  const isCopied = copiedJobId === externalJobId;
  const sizeClass = compact ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-xs";
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={!sourceUrl}
        onClick={() => {
          if (!sourceUrl) return;
          window.open(sourceUrl, "_blank", "noopener,noreferrer");
        }}
        className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition-colors ${sizeClass} ${
          sourceUrl
            ? "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
            : "bg-gray-50 border-gray-100 text-gray-400 cursor-not-allowed"
        }`}
        title={sourceUrl ? `Open on ${sourceLabel}` : `${sourceLabel} link not available`}
      >
        <ExternalLink className="w-3.5 h-3.5" />
        {sourceLabel}
      </button>

      <button
        type="button"
        disabled={!externalJobId}
        onClick={() => void onCopy(externalJobId)}
        className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition-colors ${sizeClass} ${
          externalJobId
            ? "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
            : "bg-gray-50 border-gray-100 text-gray-400 cursor-not-allowed"
        }`}
        title={externalJobId ? `Copy ${sourceLabel} Job ID` : "Job ID not available"}
      >
        {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
        {isCopied ? "Copied" : "Copy ID"}
      </button>
    </div>
  );
}

// Page buttons: first, last, and two around the current one; 0 marks a gap ("…").
function pageNumbers(current: number, last: number): number[] {
  const wanted = new Set([1, last, current - 1, current, current + 1].filter((n) => n >= 1 && n <= last));
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: number[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(0);
    out.push(n);
  });
  return out;
}

export default function Applications() {
  const [jobs, setJobs] = useState<Job[]>([]);
  // ?q= comes from the search box in the dashboard header.
  const [searchParams] = useSearchParams();
  const headerQuery = searchParams.get("q") || "";
  const [searchQuery, setSearchQuery] = useState(headerQuery);
  useEffect(() => {
    if (headerQuery) setSearchQuery(headerQuery);
  }, [headerQuery]);
  const [loading, setLoading] = useState(true);
  // First successful load done: until then a loading panel shows instead of empty columns and zeros.
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [copiedJobId, setCopiedJobId] = useState("");
  // Pagination: the server sends one page; the counters come from its statusCounts (all jobs).
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  // The search box, sent to the server 400ms after typing stops (it searches every job, not one page).
  const [serverQuery, setServerQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("");

  const loadInFlightRef = useRef(false);

  // Latest page/size/search, so the extension-import refresh reloads what is on screen.
  const queryRef = useRef({ page, pageSize, serverQuery, status });
  queryRef.current = { page, pageSize, serverQuery, status };

  const load = async () => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    const { page: p, pageSize: size, serverQuery: q, status: only } = queryRef.current;
    try {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ page: String(p), limit: String(size) });
      if (q) params.set("q", q);
      if (only) params.set("status", only);
      const res = await fetch(`/api/auto-apply/jobs?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || "Failed to fetch applications");
      setJobs((data?.data?.jobs || []) as Job[]);
      setTotal(Number(data?.data?.pagination?.total || 0));
      setTotalPages(Math.max(1, Number(data?.data?.pagination?.totalPages || 1)));
      setStatusCounts((data?.data?.statusCounts || {}) as Record<string, number>);
      setLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch applications");
    } finally {
      loadInFlightRef.current = false;
      setLoading(false);
      // Changed while this was loading (a quick second press): load what is asked for now.
      const now = queryRef.current;
      if (now.page !== p || now.pageSize !== size || now.serverQuery !== q || now.status !== only) void load();
    }
  };

  // Reload when the page, page size, search or status filter changes.
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, serverQuery, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchQuery.trim();
      if (next === serverQuery) return;
      setServerQuery(next);
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [searchQuery, serverQuery]);

  useEffect(() => {
    const onImported = () => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };
    window.addEventListener("cp:extensionImported", onImported);
    return () => window.removeEventListener("cp:extensionImported", onImported);
  }, []);

  const prepared = useMemo<PreparedJob[]>(() => {
    return jobs.map((job) => {
      const provider = inferJobProvider(job.criteriaJson);
      const sourceUrl = buildJobSourceUrl(job.criteriaJson, provider);
      return {
        ...job,
        title: normalizeJobTitle(job.criteriaJson?.title || job.criteriaJson?.keywords),
        company: cleanJobText(job.criteriaJson?.company) || jobProviderLabel(provider),
        reason: getJobReason(job),
        provider,
        sourceLabel: jobProviderLabel(provider),
        sourceUrl,
        externalJobId:
          parseExternalJobId(job.criteriaJson?.jobId, provider) ||
          parseExternalJobId(job.criteriaJson?.externalJobId, provider) ||
          parseExternalJobId(sourceUrl, provider),
        displayStatus: getDisplayStatus(job),
        createdLabel: new Date(job.createdAt).toLocaleDateString(),
      };
    });
  }, [jobs]);

  // The search already ran on the server, so the page is exactly what to show.
  const filtered = prepared;

  // Counters over ALL the user's jobs (statusCounts from the server), not just this page.
  const summary = useMemo(() => {
    const n = (key: string) => Number(statusCounts[key] || 0);
    return {
      total: Object.values(statusCounts).reduce((sum, v) => sum + Number(v || 0), 0),
      submitted: n("succeeded"),
      failed: n("failed") + n("dead_letter"),
      skipped: n("cancelled"),
    };
  }, [statusCounts]);
  const firstShown = total ? (page - 1) * pageSize + 1 : 0;
  const lastShown = Math.min(total, page * pageSize);

  const copyJobId = async (externalJobId: string) => {
    if (!externalJobId) return;
    try {
      await navigator.clipboard.writeText(externalJobId);
      setCopiedJobId(externalJobId);
      window.setTimeout(() => setCopiedJobId(""), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-4">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-center justify-between gap-2.5"
      >
        <div data-guide="applications-header">
          <PageTitle title="Applications" subtitle="Real application pipeline from your auto-apply jobs." />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void load()}
            className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="rounded-xl border border-gray-200/80 bg-white p-3 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, company, status, reason, or job id..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-gray-200 focus:border-purple-400 focus:ring-2 focus:ring-purple-100 outline-none"
            />
          </div>
        </div>
      </motion.div>

      {!loaded ? (
        <LoadingPanel what="your applications" detail="Getting every job the extension applied to or skipped." error={error} onRetry={() => void load()} shape="rows" />
      ) : (
      <>
      {error ? <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">{error}</div> : null}
      {loading ? <div className="text-xs text-gray-400 py-2">Refreshing…</div> : null}

      {/* The counters are the status filter: press one to see only those applications. */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5" role="group" aria-label="Filter by status">
        {STATUS_CARDS.map((card) => {
          const on = status === card.id;
          return (
            <button
              key={card.label}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setStatus(on ? "" : card.id);
                setPage(1);
              }}
              className={`rounded-xl border p-3 text-left shadow-xs transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${card.box} ${on ? `ring-2 ${card.ring}` : ""}`}
            >
              <div className={`text-[10px] uppercase font-bold tracking-wider ${card.text}`}>{card.label}</div>
              <div className={`text-lg font-bold mt-0.5 ${card.number}`}>{summary[card.count]}</div>
            </button>
          );
        })}
      </div>

      {/* List view only (the Kanban board was removed). Stays on screen during a refresh. */}
      {(
        <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
          <div className="md:hidden divide-y divide-gray-100">
            {filtered.map((job) => (
              <article key={job.id} className="p-4 space-y-3">
                <div>
                  <h4 className="font-semibold text-gray-900 leading-snug">{job.title}</h4>
                  <div className="text-sm text-gray-600 mt-1">{job.company}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS_BADGES[job.displayStatus]}`}>
                    {statusLabel(job.displayStatus)}
                  </span>
                  <span className="text-xs text-gray-500">{job.createdLabel}</span>
                  {job.externalJobId ? <span className="text-xs text-gray-500">ID: {job.externalJobId}</span> : null}
                </div>

                {job.reason ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
                    <span className="font-semibold">Reason:</span> {job.reason}
                  </div>
                ) : null}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                  <JobActions
                    sourceUrl={job.sourceUrl}
                    sourceLabel={job.sourceLabel}
                    externalJobId={job.externalJobId}
                    copiedJobId={copiedJobId}
                    onCopy={copyJobId}
                  />
                </div>
              </article>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[1040px]">
              <thead className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase">
                <tr>
                  <th className="text-left px-4 py-3">Job</th>
                  <th className="text-left px-4 py-3">Company</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Reason</th>
                  <th className="text-left px-4 py-3">Created</th>
                  <th className="text-left px-4 py-3">Job ID</th>
                  <th className="text-left px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((job) => (
                  <tr key={job.id} className="border-b border-gray-100 text-sm">
                    <td className="px-4 py-3 font-medium text-gray-900 max-w-[320px] whitespace-normal break-words">{job.title}</td>
                    <td className="px-4 py-3 text-gray-700">{job.company}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS_BADGES[job.displayStatus]}`}>
                        {statusLabel(job.displayStatus)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-amber-700 max-w-[280px] whitespace-normal break-words">{job.reason || "-"}</td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{job.createdLabel}</td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{job.externalJobId || "-"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <JobActions
                          sourceUrl={job.sourceUrl}
                          sourceLabel={job.sourceLabel}
                          externalJobId={job.externalJobId}
                          copiedJobId={copiedJobId}
                          onCopy={copyJobId}
                          compact
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-sm text-gray-500">
              {serverQuery ? "No applications match your search." : status ? `No ${status} applications.` : "No applications yet."}
            </div>
          ) : null}
          {total > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-xs text-gray-600">
              <div className="flex items-center gap-2">
                <span>
                  Showing <span className="font-semibold text-gray-900">{firstShown}–{lastShown}</span> of{" "}
                  <span className="font-semibold text-gray-900">{total}</span>
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-gray-400">·</span> Per page
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-md border border-gray-200 bg-white px-1.5 py-1 text-xs outline-none focus:border-purple-400"
                  >
                    {[10, 25, 50, 100].map((size) => (
                      <option key={size} value={size}>{size}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1 || loading}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-1 font-semibold hover:bg-gray-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                {pageNumbers(page, totalPages).map((n, i) =>
                  n === 0 ? (
                    <span key={`gap-${i}`} className="px-1 text-gray-400">…</span>
                  ) : (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPage(n)}
                      disabled={loading}
                      className={`min-w-[28px] rounded-md px-2 py-1 font-semibold ${n === page ? "bg-purple-600 text-white" : "border border-gray-200 hover:bg-gray-50"}`}
                    >
                      {n}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages || loading}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-1 font-semibold hover:bg-gray-50 disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
      </>
      )}

    </div>
  );
}
