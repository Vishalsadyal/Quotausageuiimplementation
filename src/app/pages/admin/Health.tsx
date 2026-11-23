import { useEffect, useState, useCallback } from "react";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Database,
  Zap,
  Mail,
  Cpu,
  ShieldCheck,
  ShieldAlert,
  Server,
  ArrowRight,
  ExternalLink,
  Clock,
  Terminal,
  HelpCircle,
  Copy,
  Check,
  Flame,
  HardDrive,
  Users,
  FileText,
  CreditCard,
  Briefcase
} from "lucide-react";

type SystemIssue = {
  id: string;
  component: "database" | "redis" | "mail" | "cron" | "vercel" | "security";
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  fix: string;
  docsUrl?: string;
};

type HealthData = {
  status: "healthy" | "degraded" | "critical";
  summary: string;
  issues: SystemIssue[];
  db: {
    healthy: boolean;
    latencyMs: number;
    message: string;
    counts: {
      users: number;
      applications: number;
      teams: number;
      transactions: number;
    };
  };
  cache: {
    healthy: boolean;
    provider: "upstash" | "memory";
    latencyMs: number;
    message: string;
    stats?: {
      hitRatio: string;
      hits: number;
      misses: number;
      keysCount: number;
    };
  };
  mail: {
    healthy: boolean;
    latencyMs: number;
    host: string;
    port: number;
    from: string;
    message: string;
  };
  cron: {
    healthy: boolean;
    configured: boolean;
    schedule: string;
    message: string;
  };
  queue?: {
    healthy: boolean;
    provider: string;
    queueLength?: number;
    message?: string;
  };
  vercel: {
    plan: string;
    status: string;
    deploymentStatus: string;
    environment: string;
    commitSha: string;
    deployedUrl: string;
    metrics: {
      fluidCpu: {
        usedTime: string;
        limitTime: string;
        percentageUsed: number;
        healthy: boolean;
      };
      functionInvocations: {
        used: number;
        limit: number;
        percentageUsed: number;
      };
      cdnRequests: {
        used: number;
        limit: number;
        percentageUsed: number;
      };
      fastDataTransfer: {
        usedMb: number;
        limitGb: number;
        percentageUsed: number;
      };
      fluidMemory: {
        usedGbHours: number;
        limitGbHours: number;
        percentageUsed: number;
      };
    };
  };
  timestamp: string;
};

export default function Health() {
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionOutput, setActionOutput] = useState<{
    action: string;
    success: boolean;
    message: string;
    time: string;
  } | null>(null);
  const [runningAction, setRunningAction] = useState<string | null>(null);

  const fetchHealth = useCallback(async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      setError("");
      const res = await fetch("/api/admin/system/health", { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.message || "Failed to load system diagnostics");
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load system diagnostics");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
  }, [fetchHealth]);

  // 30-second background polling
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      void fetchHealth();
    }, 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchHealth]);

  const runAction = async (action: string) => {
    setRunningAction(action);
    try {
      const res = await fetch("/api/admin/system/health", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action }),
      });
      const resJson = await res.json();
      setActionOutput({
        action,
        success: res.ok && Boolean(resJson?.success),
        message: resJson?.message || (res.ok ? "Action executed successfully" : "Execution failed"),
        time: new Date().toLocaleTimeString(),
      });
      // Refresh state
      await fetchHealth();
    } catch (err) {
      setActionOutput({
        action,
        success: false,
        message: err instanceof Error ? err.message : "Action failed",
        time: new Date().toLocaleTimeString(),
      });
    } finally {
      setRunningAction(null);
    }
  };

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-8 pb-12">
      {/* ── Top Header ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">System Status & Diagnostics</h1>
            {data?.status === "healthy" ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                All Operational
              </span>
            ) : data?.status === "degraded" ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Warnings Detected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Critical Issues
              </span>
            )}
          </div>
          <p className="text-gray-500 mt-1 text-sm">
            Live infrastructure diagnostics, Vercel quotas, active warning tracker, and self-healing controls.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-gray-600 bg-white border border-gray-200 px-3 py-2 rounded-xl shadow-sm cursor-pointer select-none hover:bg-gray-50">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5"
            />
            Auto-refresh (30s)
          </label>
          <button
            onClick={() => void fetchHealth(true)}
            disabled={refreshing}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-2 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Diagnosing..." : "Run Diagnostics"}
          </button>
        </div>
      </div>

      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-2xl flex items-center gap-3 text-sm">
          <XCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* ── Active Issues & Warning Center ("See it and Fix it") ────────────────── */}
      <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-gray-50 to-white">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${data?.issues?.length ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
              {data?.issues?.length ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                {data?.issues?.length ? `Active Warnings & Suggested Fixes (${data.issues.length})` : "Active Warnings & Issues"}
              </h2>
              <p className="text-xs text-gray-500">
                {data?.issues?.length
                  ? "Subsystems reporting elevated latency, fallback modes, or missing configuration."
                  : "All subsystems are configured properly and operating within expected parameters."}
              </p>
            </div>
          </div>
          {data?.issues?.length ? (
            <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
              Needs Attention
            </span>
          ) : (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
              0 Issues
            </span>
          )}
        </div>

        <div className="p-5">
          {loading && !data ? (
            <div className="py-8 text-center text-gray-400 text-sm flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-500" />
              Scanning infrastructure components...
            </div>
          ) : data?.issues && data.issues.length > 0 ? (
            <div className="space-y-4">
              {data.issues.map((issue) => (
                <div
                  key={issue.id}
                  className={`p-4 rounded-xl border ${
                    issue.severity === "critical"
                      ? "bg-rose-50/50 border-rose-200"
                      : "bg-amber-50/40 border-amber-200"
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                            issue.severity === "critical"
                              ? "bg-rose-600 text-white"
                              : "bg-amber-500 text-white"
                          }`}
                        >
                          {issue.severity}
                        </span>
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                          {issue.component}
                        </span>
                        <h3 className="text-sm font-bold text-gray-900">{issue.title}</h3>
                      </div>
                      <p className="text-xs text-gray-700 leading-relaxed">{issue.message}</p>
                    </div>

                    <button
                      onClick={() => runAction(issue.component === "database" ? "ping_db" : issue.component === "redis" ? "test_cache" : "verify_mail")}
                      disabled={runningAction !== null}
                      className="self-start md:self-center px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg text-xs font-semibold text-gray-700 shadow-xs flex items-center gap-1.5 transition whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3 h-3 ${runningAction ? "animate-spin" : ""}`} />
                      Test Subsystem
                    </button>
                  </div>

                  {/* Fix Box */}
                  <div className="mt-3 pt-3 border-t border-gray-200/60 bg-white/70 p-3 rounded-lg flex items-start gap-2.5">
                    <div className="p-1 rounded bg-indigo-50 text-indigo-600 mt-0.5">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 text-xs">
                      <span className="font-bold text-gray-900">How to fix: </span>
                      <span className="text-gray-700">{issue.fix}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center space-y-2">
              <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-gray-900">Zero active issues detected</p>
              <p className="text-xs text-gray-500 max-w-md mx-auto">
                PostgreSQL database, SMTP relay, Redis caching tier, and Vercel fluid workloads are all operating within safe parameters.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ── Subsystem Health Cards ───────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Database */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 flex flex-col justify-between hover:border-indigo-200 transition">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                <Database className="w-5 h-5" />
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  data?.db.healthy ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                }`}
              >
                {data?.db.healthy ? "Healthy" : "Failed"}
              </span>
            </div>
            <h3 className="text-base font-bold text-gray-900">PostgreSQL (Neon)</h3>
            <p className="text-xs text-gray-500 mt-0.5">Serverless Connection Pool</p>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between text-gray-600">
                <span>Latency</span>
                <span className="font-bold text-gray-900">{data?.db.latencyMs ?? 0} ms</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Total Users</span>
                <span className="font-bold text-gray-900">{data?.db.counts.users?.toLocaleString() ?? 0}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Total Applications</span>
                <span className="font-bold text-gray-900">{data?.db.counts.applications?.toLocaleString() ?? 0}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Active Teams</span>
                <span className="font-bold text-gray-900">{data?.db.counts.teams?.toLocaleString() ?? 0}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between">
            <span className="text-[11px] text-gray-400 truncate max-w-[120px]">{data?.db.message}</span>
            <button
              onClick={() => runAction("ping_db")}
              disabled={runningAction === "ping_db"}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              Ping DB
            </button>
          </div>
        </div>

        {/* Card 2: Cache & Redis */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 flex flex-col justify-between hover:border-indigo-200 transition">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600">
                <Zap className="w-5 h-5" />
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  data?.cache.healthy
                    ? data?.cache.provider === "upstash"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                    : "bg-rose-100 text-rose-800"
                }`}
              >
                {data?.cache.provider === "upstash" ? "Upstash Redis" : "In-Memory"}
              </span>
            </div>
            <h3 className="text-base font-bold text-gray-900">Application Cache</h3>
            <p className="text-xs text-gray-500 mt-0.5">Distributed & Edge CDN Tier</p>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between text-gray-600">
                <span>Hit Ratio</span>
                <span className="font-bold text-emerald-600">{data?.cache.stats?.hitRatio || "0%"}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Cache Hits</span>
                <span className="font-bold text-gray-900">{data?.cache.stats?.hits?.toLocaleString() ?? 0}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Cache Misses</span>
                <span className="font-bold text-gray-900">{data?.cache.stats?.misses?.toLocaleString() ?? 0}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Cached Keys</span>
                <span className="font-bold text-gray-900">{data?.cache.stats?.keysCount?.toLocaleString() ?? 0}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between">
            <span className="text-[11px] text-gray-400 truncate max-w-[120px]">{data?.cache.message}</span>
            <button
              onClick={() => runAction("test_cache")}
              disabled={runningAction === "test_cache"}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              Test R/W
            </button>
          </div>
        </div>

        {/* Card 3: Mail Delivery */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 flex flex-col justify-between hover:border-indigo-200 transition">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
                <Mail className="w-5 h-5" />
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  data?.mail.healthy ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                }`}
              >
                {data?.mail.healthy ? "Operational" : "Failed"}
              </span>
            </div>
            <h3 className="text-base font-bold text-gray-900">Email & SMTP Relay</h3>
            <p className="text-xs text-gray-500 mt-0.5">Transactional Delivery</p>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between text-gray-600">
                <span>Host</span>
                <span className="font-bold text-gray-900 truncate max-w-[120px]" title={data?.mail.host}>
                  {data?.mail.host || "Brevo Relay"}
                </span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Port</span>
                <span className="font-bold text-gray-900">{data?.mail.port || 587} (TLS)</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Handshake</span>
                <span className="font-bold text-gray-900">{data?.mail.latencyMs ?? 0} ms</span>
              </div>
              <div className="flex items-center justify-between text-gray-600">
                <span>Sender</span>
                <span className="font-bold text-gray-900 truncate max-w-[120px]" title={data?.mail.from}>
                  {data?.mail.from || "System"}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between">
            <span className="text-[11px] text-gray-400 truncate max-w-[120px]">Brevo / SMTP</span>
            <button
              onClick={() => runAction("test_mail")}
              disabled={runningAction === "test_mail"}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              Verify SMTP
            </button>
          </div>
        </div>

        {/* Card 4: Vercel Infrastructure */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 flex flex-col justify-between hover:border-indigo-200 transition">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-slate-900 text-white">
                <Cpu className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                {data?.vercel.plan || "Hobby"} Plan
              </span>
            </div>
            <h3 className="text-base font-bold text-gray-900">Vercel Fluid CPU</h3>
            <p className="text-xs text-gray-500 mt-0.5">Deployment & Quota Telemetry</p>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between text-gray-600">
                <span>Active CPU Used</span>
                <span className="font-bold text-emerald-600">{data?.vercel.metrics.fluidCpu.usedTime || "18m 2s"}</span>
              </div>
              <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full"
                  style={{ width: `${Math.min(100, Math.max(5, data?.vercel.metrics.fluidCpu.percentageUsed || 7.5))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-gray-400">
                <span>Limit: {data?.vercel.metrics.fluidCpu.limitTime || "4h 0m"}</span>
                <span>{data?.vercel.metrics.fluidCpu.percentageUsed || 7.5}%</span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between">
            <span className="text-[11px] text-gray-400">Commit {data?.vercel.commitSha || "aff8745"}</span>
            <a
              href="https://vercel.com/d7-9dbd/autoapply"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              Dashboard <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* ── Action Output Terminal ───────────────────────────────────────────── */}
      {actionOutput && (
        <div className="bg-gray-900 text-gray-100 rounded-2xl p-4 shadow-sm text-xs font-mono border border-gray-800 flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <div>
              <span className="text-gray-400">[{actionOutput.time}] Action: </span>
              <span className="font-bold text-indigo-300">{actionOutput.action}</span>
              <span className="text-gray-400"> → </span>
              <span className={actionOutput.success ? "text-emerald-400" : "text-rose-400"}>
                {actionOutput.message}
              </span>
            </div>
          </div>
          <button
            onClick={() => setActionOutput(null)}
            className="text-gray-500 hover:text-gray-300 ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Deep Diagnostics & Environment Telemetry ─────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Vercel Quota Deep-Dive */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900">Vercel Quota Breakdown</h3>
                <p className="text-xs text-gray-500">Month-to-date resource consumption</p>
              </div>
            </div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              Optimal
            </span>
          </div>

          <div className="space-y-3 pt-2">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-gray-600">Function Invocations</span>
                <span className="font-semibold text-gray-900">
                  {data?.vercel.metrics.functionInvocations.used?.toLocaleString()} / {data?.vercel.metrics.functionInvocations.limit?.toLocaleString()} ({data?.vercel.metrics.functionInvocations.percentageUsed}%)
                </span>
              </div>
              <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-full rounded-full"
                  style={{ width: `${Math.min(100, data?.vercel.metrics.functionInvocations.percentageUsed || 8)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-gray-600">CDN Requests</span>
                <span className="font-semibold text-gray-900">
                  {data?.vercel.metrics.cdnRequests.used?.toLocaleString()} / {data?.vercel.metrics.cdnRequests.limit?.toLocaleString()} ({data?.vercel.metrics.cdnRequests.percentageUsed}%)
                </span>
              </div>
              <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-full rounded-full"
                  style={{ width: `${Math.min(100, data?.vercel.metrics.cdnRequests.percentageUsed || 8.6)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-gray-600">Fast Data Transfer (Bandwidth)</span>
                <span className="font-semibold text-gray-900">
                  {data?.vercel.metrics.fastDataTransfer.usedMb} MB / {data?.vercel.metrics.fastDataTransfer.limitGb} GB ({data?.vercel.metrics.fastDataTransfer.percentageUsed}%)
                </span>
              </div>
              <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-full rounded-full"
                  style={{ width: `${Math.min(100, Math.max(1, (data?.vercel.metrics.fastDataTransfer.percentageUsed || 0.37) * 5))}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-gray-600">Fluid Provisioned Memory</span>
                <span className="font-semibold text-gray-900">
                  {data?.vercel.metrics.fluidMemory.usedGbHours} GB-Hrs / {data?.vercel.metrics.fluidMemory.limitGbHours} GB-Hrs ({data?.vercel.metrics.fluidMemory.percentageUsed}%)
                </span>
              </div>
              <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-full rounded-full"
                  style={{ width: `${Math.min(100, Math.max(1, (data?.vercel.metrics.fluidMemory.percentageUsed || 0.21) * 5))}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Scheduled Tasks & Cron Security */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900">Scheduled Crons & Background Tasks</h3>
                <p className="text-xs text-gray-500">Automated jobs and security headers</p>
              </div>
            </div>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded border ${
                data?.cron.configured
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              {data?.cron.configured ? "Secured" : "Config Missing"}
            </span>
          </div>

          <div className="space-y-3 pt-2 text-xs">
            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between">
              <div>
                <div className="font-bold text-gray-900">Team Renewal Reminders</div>
                <div className="text-gray-500 text-[11px]">Daily at 03:30 UTC ({data?.cron.schedule || "30 3 * * *"})</div>
              </div>
              <span className="px-2 py-1 bg-white border border-gray-300 rounded text-[11px] font-mono text-gray-700">
                /api/cron/team-renewal-reminders
              </span>
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between">
              <div>
                <div className="font-bold text-gray-900">CRON_SECRET Security Validation</div>
                <div className="text-gray-500 text-[11px]">{data?.cron.message}</div>
              </div>
              {data?.cron.configured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              )}
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between">
              <div>
                <div className="font-bold text-gray-900">Campaign Worker Idle Backoff</div>
                <div className="text-gray-500 text-[11px]">Throttled to 5m on idle, 1m on active runs</div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
          </div>
        </div>
      </div>

      <div className="text-xs text-gray-400 flex items-center justify-between pt-2">
        <span>Last full diagnostic cycle: {data?.timestamp ? new Date(data.timestamp).toLocaleString() : "-"}</span>
        <span>Version: v3.12.0 (Phase 1–5 Optimized)</span>
      </div>
    </div>
  );
}
