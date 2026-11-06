import { RefreshCw } from "lucide-react";

// One loading look for every dashboard page: a spinner line, a short reason, and grey placeholder shapes
// where the content will appear. With `error` it shows the error and a "Try again" button instead.
// Shown in place of a page's content until its data has loaded, so nothing shows zeros or defaults by
// mistake (and nothing half-loaded can be saved over the real values).
export function LoadingPanel({
  what,
  detail,
  error,
  onRetry,
  shape = "chips",
}: {
  /** "your saved preferences", "analytics"... used as "Loading {what}…" */
  what: string;
  detail?: string;
  error?: string;
  onRetry?: () => void;
  /** Placeholder layout: chips (filters, tags), rows (lists, tables), cards (stat tiles). */
  shape?: "chips" | "rows" | "cards";
}) {
  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3" role="alert">
        <div className="text-xs text-red-800">
          <div className="font-bold">Couldn't load {what}</div>
          <div className="mt-0.5">{error}</div>
        </div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-xs" role="status" aria-live="polite">
      <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
        <RefreshCw className="h-4 w-4 animate-spin text-purple-600" />
        Loading {what}…
      </div>
      {detail ? <p className="mt-1 text-xs text-gray-500">{detail}</p> : null}
      <div className="mt-4 animate-pulse" aria-hidden="true">
        {shape === "cards" ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-gray-100" />
            ))}
          </div>
        ) : shape === "rows" ? (
          <div className="space-y-2.5">
            {[100, 92, 96, 88, 94].map((w, i) => (
              <div key={i} className="h-9 rounded-lg bg-gray-100" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[88, 72, 64, 96, 80, 70].map((w, i) => (
                <div key={i} className="h-7 rounded-full bg-gray-100" style={{ width: w }} />
              ))}
            </div>
            <div className="h-3 w-32 rounded bg-gray-100" />
            <div className="flex flex-wrap gap-1.5">
              {[120, 96, 110, 84, 130, 90, 104].map((w, i) => (
                <div key={i} className="h-6 rounded-full bg-gray-100" style={{ width: w }} />
              ))}
            </div>
            <div className="h-8 w-40 rounded-full bg-gray-100" />
          </div>
        )}
      </div>
    </div>
  );
}
