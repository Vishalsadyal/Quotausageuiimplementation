import { useCallback, useEffect, useState } from "react";
import { Database, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

// Admin > Database space: size of the free Neon database and delete buttons for rows nobody needs (src/lib/db-space.ts).

type Kind = {
  key: string;
  label: string;
  detail: string;
  table: string;
  defaultDays: number | null;
  minDays: number;
  days: number | null;
  rows: number;
  bytes: number;
};
type Table = { name: string; bytes: number; rows: number; dead: number };
type Overview = { bytes: number; limitBytes: number; tables: Table[] };

const mb = (bytes: number) => `${(bytes / 1048576).toLocaleString("en-IN", { maximumFractionDigits: bytes < 10 * 1048576 ? 1 : 0 })} MB`;

async function api<T>(init?: RequestInit): Promise<T> {
  const res = await fetch("/api/admin/db-space", {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(body?.message || "Request failed");
  return body.data as T;
}

export default function DbSpace() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [kinds, setKinds] = useState<Kind[]>([]);
  const [days, setDays] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string>("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<Overview & { kinds: Kind[] }>();
      setOverview({ bytes: data.bytes, limitBytes: data.limitBytes, tables: data.tables });
      setKinds(data.kinds);
      setDays(Object.fromEntries(data.kinds.filter((k) => k.days !== null).map((k) => [k.key, Number(k.days)])));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const recount = async (kind: Kind, d: number) => {
    setBusy(`count:${kind.key}`);
    try {
      const c = await api<{ rows: number; bytes: number; days: number | null }>({ method: "POST", body: JSON.stringify({ key: kind.key, action: "count", days: d }) });
      setKinds((list) => list.map((k) => (k.key === kind.key ? { ...k, ...c } : k)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not count");
    } finally {
      setBusy("");
    }
  };

  const remove = async (kind: Kind) => {
    const d = kind.defaultDays === null ? null : days[kind.key];
    const when = d === null || d === undefined ? "" : d === 0 ? " (all of them)" : ` older than ${d} days`;
    if (!window.confirm(`Delete ${kind.rows.toLocaleString("en-IN")} rows of "${kind.label}"${when}?\n\nThis can't be undone.`)) return;
    setBusy(`delete:${kind.key}`);
    try {
      const r = await api<{ deleted: number; finished: boolean; overview: Overview }>({ method: "POST", body: JSON.stringify({ key: kind.key, action: "delete", days: d }) });
      setOverview(r.overview);
      toast.success(`${r.deleted.toLocaleString("en-IN")} rows deleted${r.finished ? "" : ". More left: click Delete again."}`);
      await recount(kind, d ?? 0);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete");
    } finally {
      setBusy("");
    }
  };

  const used = overview ? Math.min(100, (overview.bytes / overview.limitBytes) * 100) : 0;
  const barColor = used > 85 ? "bg-rose-500" : used > 65 ? "bg-amber-500" : "bg-emerald-500";

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <Database className="h-6 w-6 text-violet-600" /> Database space
          </h1>
          <p className="text-sm text-gray-500">Free Neon plan: 1 GB. Delete rows that are no longer needed to keep room.</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading || Boolean(busy)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        {overview ? (
          <>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-gray-900">{mb(overview.bytes)}</span>
              <span className="text-sm font-semibold text-gray-500">
                of {mb(overview.limitBytes)} · {used.toFixed(0)}% used
              </span>
            </div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-gray-100">
              <div className={`h-full ${barColor}`} style={{ width: `${used}%` }} />
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Deleted rows free room for new data straight away. The size shown here may only drop a little, because the database keeps the
              freed room for reuse.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {overview.tables.slice(0, 5).map((t) => (
                <div key={t.name} className="rounded-xl bg-gray-50 px-3 py-2">
                  <div className="truncate text-xs font-semibold text-gray-500" title={t.name}>{t.name}</div>
                  <div className="text-sm font-bold text-gray-900">{mb(t.bytes)}</div>
                  <div className="text-[11px] text-gray-500">{t.rows.toLocaleString("en-IN")} rows</div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Reading the database…
          </div>
        )}
      </div>

      <div className="space-y-3">
        {kinds.map((k) => {
          const d = days[k.key];
          const counting = busy === `count:${k.key}`;
          const deleting = busy === `delete:${k.key}`;
          return (
            <div key={k.key} className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="font-bold text-gray-900">{k.label}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{k.detail}</p>
                <div className="mt-1.5 text-sm">
                  {k.rows < 0 ? (
                    <span className="text-rose-600">Could not count</span>
                  ) : (
                    <>
                      <b className="text-gray-900">{k.rows.toLocaleString("en-IN")}</b> rows
                      <span className="text-gray-500"> · about {mb(k.bytes)}</span>
                    </>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {k.defaultDays !== null ? (
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                    Older than
                    <input
                      type="number"
                      min={k.minDays}
                      value={d ?? ""}
                      onChange={(e) => setDays((all) => ({ ...all, [k.key]: Math.max(k.minDays, Number(e.target.value) || 0) }))}
                      onBlur={() => d !== k.days && void recount(k, d)}
                      className="w-16 rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
                    />
                    days
                  </label>
                ) : null}
                <button
                  type="button"
                  onClick={() => void remove(k)}
                  disabled={Boolean(busy) || loading || k.rows <= 0 || (k.defaultDays !== null && d !== k.days)}
                  className="inline-flex min-w-[96px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:bg-gray-300"
                >
                  {deleting || counting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  {deleting ? "Deleting" : counting ? "Counting" : "Delete"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
