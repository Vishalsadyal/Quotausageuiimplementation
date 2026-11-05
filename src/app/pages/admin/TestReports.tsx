import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, RefreshCw, Trash2, X } from "lucide-react";

// Admin > Test reports: tester accounts (Admin > Users, role Tester) run the extension in tester mode on
// LinkedIn, Naukri and Indeed. Goal: 30 applies in a row per site. Each failure has the step log and form HTML.

type Provider = "linkedin" | "naukri" | "indeed";
type SiteProgress = { provider: Provider; streak: number; best: number; done: boolean; lastAt: string | null; applied: number; failed: number };
type Tester = { id: string; name: string; email: string; sites: SiteProgress[] };
type ReportRow = {
  id: string;
  userId: string;
  provider: Provider;
  outcome: "applied" | "failed" | "stuck";
  streak: number;
  jobUrl: string;
  title: string;
  company: string;
  reason: string;
  pageUrl: string;
  extVersion: string;
  createdAt: string;
};
type StepEntry = { t?: string; kind?: string; text?: string; [key: string]: unknown };
type ReportDetail = ReportRow & {
  best: number;
  stepLog: StepEntry[] | null;
  html: string | null;
  user: { name: string; email: string };
};

const SITE_LABEL: Record<Provider, string> = { linkedin: "LinkedIn", naukri: "Naukri", indeed: "Indeed" };

const formatTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "-");

function OutcomePill({ outcome }: { outcome: ReportRow["outcome"] }) {
  const style =
    outcome === "applied"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : outcome === "stuck"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-rose-200 bg-rose-50 text-rose-800";
  const label = outcome === "applied" ? "Applied" : outcome === "stuck" ? "Stuck" : "Failed";
  return <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${style}`}>{label}</span>;
}

export default function TestReports() {
  const [goal, setGoal] = useState(30);
  const [testers, setTesters] = useState<Tester[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [onlyFailures, setOnlyFailures] = useState(true);
  const [site, setSite] = useState<Provider | "all">("all");
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/admin/tester-reports", { credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || "Failed to fetch test reports");
      setGoal(data.data.goal || 30);
      setTesters(data.data.testers || []);
      setReports(data.data.reports || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch test reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const testerName = useMemo(() => new Map(testers.map((t) => [t.id, t.name || t.email])), [testers]);
  const visible = reports.filter((r) => (!onlyFailures || r.outcome !== "applied") && (site === "all" || r.provider === site));

  const openReport = async (id: string) => {
    try {
      setDetailLoading(true);
      setCopied(false);
      const res = await fetch(`/api/admin/tester-reports/${id}`, { credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || "Failed to fetch the report");
      setDetail(data.data.report);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch the report");
    } finally {
      setDetailLoading(false);
    }
  };

  const deleteReport = async (id: string) => {
    if (!window.confirm("Delete this report?")) return;
    await fetch(`/api/admin/tester-reports/${id}`, { method: "DELETE", credentials: "include" });
    setReports((prev) => prev.filter((r) => r.id !== id));
    if (detail?.id === id) setDetail(null);
  };

  // Everything needed to debug one failure, as one file.
  const reportJson = (r: ReportDetail) =>
    JSON.stringify(
      {
        site: r.provider,
        outcome: r.outcome,
        reason: r.reason,
        job: { title: r.title, company: r.company, url: r.jobUrl },
        pageUrl: r.pageUrl,
        extVersion: r.extVersion,
        at: r.createdAt,
        steps: r.stepLog || [],
        html: r.html || "",
      },
      null,
      2
    );

  const downloadReport = (r: ReportDetail) => {
    const blob = new Blob([reportJson(r)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `test-report-${r.provider}-${r.id}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="mb-1 text-3xl font-bold text-gray-900">Test reports</h1>
          <p className="text-gray-600">
            Tester accounts run the extension until {goal} applies in a row work on each site. Make someone a tester in Users (role Tester).
          </p>
        </div>
        <button onClick={() => void load()} className="flex items-center gap-2 rounded-xl bg-gray-100 px-4 py-2 font-semibold hover:bg-gray-200">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error ? <div className="text-sm text-red-600">{error}</div> : null}
      {loading ? <div className="text-sm text-gray-500">Loading test reports...</div> : null}
      {!loading && !testers.length ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-600">
          No testers yet. Open Users, edit a user and set Role to Tester. They then reload the extension and start a run on LinkedIn, Naukri or Indeed.
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {testers.map((t) => (
          <div key={t.id} className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="mb-4">
              <div className="font-semibold text-gray-900">{t.name}</div>
              <div className="text-xs text-gray-500">{t.email}</div>
            </div>
            <div className="space-y-3">
              {t.sites.map((s) => (
                <div key={s.provider}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-semibold text-gray-900">{SITE_LABEL[s.provider]}</span>
                    <span className="text-gray-700">
                      {s.done ? (
                        <span className="mr-2 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">Passed</span>
                      ) : null}
                      Streak {s.streak} / {goal} · best {s.best}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full ${s.done ? "bg-emerald-500" : "bg-indigo-500"}`}
                      style={{ width: `${Math.min(100, Math.round((Math.max(s.streak, s.done ? goal : 0) / goal) * 100))}%` }}
                    />
                  </div>
                  <div className="mt-1 text-xs text-gray-500">
                    {s.applied} applied · {s.failed} failed · last result {formatTime(s.lastAt)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 p-4">
          <div className="font-semibold text-gray-900">Results</div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={onlyFailures} onChange={(e) => setOnlyFailures(e.target.checked)} />
            Failures only
          </label>
          <select value={site} onChange={(e) => setSite(e.target.value as Provider | "all")} className="rounded-lg border border-gray-200 px-2 py-1 text-sm">
            <option value="all">All sites</option>
            <option value="linkedin">LinkedIn</option>
            <option value="naukri">Naukri</option>
            <option value="indeed">Indeed</option>
          </select>
          <div className="text-xs text-gray-500">Kept for 30 days.</div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-2">When</th>
                <th className="px-4 py-2">Tester</th>
                <th className="px-4 py-2">Site</th>
                <th className="px-4 py-2">Result</th>
                <th className="px-4 py-2">Job</th>
                <th className="px-4 py-2">Reason</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className="border-t border-gray-100 align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-gray-700">{formatTime(r.createdAt)}</td>
                  <td className="px-4 py-3 text-gray-900">{testerName.get(r.userId) || "-"}</td>
                  <td className="px-4 py-3 text-gray-900">{SITE_LABEL[r.provider] || r.provider}</td>
                  <td className="px-4 py-3">
                    <OutcomePill outcome={r.outcome} />
                  </td>
                  <td className="max-w-[260px] px-4 py-3">
                    <div className="truncate text-gray-900">{r.title || "-"}</div>
                    <div className="truncate text-xs text-gray-500">{r.company}</div>
                  </td>
                  <td className="max-w-[340px] px-4 py-3 text-gray-700">{r.reason || "-"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {r.outcome !== "applied" ? (
                      <button onClick={() => void openReport(r.id)} className="mr-2 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700">
                        View
                      </button>
                    ) : null}
                    <button onClick={() => void deleteReport(r.id)} title="Delete" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {!visible.length && !loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-gray-500">
                    No results yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {detailLoading ? <div className="text-sm text-gray-500">Loading report...</div> : null}
      {detail ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
          <div className="w-full max-w-5xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-lg font-semibold text-gray-900">
                  {SITE_LABEL[detail.provider]} <OutcomePill outcome={detail.outcome} />
                </div>
                <div className="text-sm text-gray-600">
                  {detail.user?.name} · {formatTime(detail.createdAt)} · extension {detail.extVersion || "?"} · best streak {detail.best}
                </div>
              </div>
              <button onClick={() => setDetail(null)} className="rounded-lg p-1 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 space-y-1 text-sm">
              <div>
                <span className="font-semibold text-gray-900">Reason: </span>
                <span className="text-gray-800">{detail.reason || "-"}</span>
              </div>
              <div>
                <span className="font-semibold text-gray-900">Job: </span>
                <span className="text-gray-800">
                  {detail.title || "-"} {detail.company ? `· ${detail.company}` : ""}
                </span>
                {detail.jobUrl ? (
                  <a href={detail.jobUrl} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 text-indigo-700 hover:underline">
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
              <div className="break-all text-xs text-gray-500">Page: {detail.pageUrl || "-"}</div>
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              <button onClick={() => downloadReport(detail)} className="flex items-center gap-2 rounded-lg bg-gray-900 px-3 py-2 text-sm font-semibold text-white hover:bg-black">
                <Download className="h-4 w-4" />
                Download report (for debugging)
              </button>
              <button
                onClick={() => {
                  void navigator.clipboard.writeText(reportJson(detail)).then(() => setCopied(true));
                }}
                className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-200"
              >
                {copied ? "Copied" : "Copy report"}
              </button>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <div className="mb-2 text-sm font-semibold text-gray-900">Steps (newest last)</div>
                <div className="max-h-[480px] overflow-y-auto rounded-xl border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800">
                  {(detail.stepLog || []).length ? (
                    (detail.stepLog || []).map((s, i) => (
                      <div key={i} className="border-b border-gray-100 py-1 last:border-0">
                        <span className="text-gray-500">{s.t ? new Date(String(s.t)).toLocaleTimeString() : ""}</span>{" "}
                        <span className="font-semibold">{String(s.kind || "")}</span> {String(s.text || "")}
                      </div>
                    ))
                  ) : (
                    <div className="text-gray-500">No steps recorded.</div>
                  )}
                </div>
              </div>
              <div>
                <div className="mb-2 text-sm font-semibold text-gray-900">Form at the moment it failed</div>
                {detail.html ? (
                  // sandbox with no permissions: the saved HTML can't run scripts or reach the network as this page.
                  <iframe title="Saved form" sandbox="" srcDoc={detail.html} className="h-[480px] w-full rounded-xl border border-gray-200 bg-white" />
                ) : (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-500">No HTML saved.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
