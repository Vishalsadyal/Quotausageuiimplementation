import { useState } from "react";
import { AlertCircle, Check, Copy, ExternalLink, RefreshCw, RotateCcw, X } from "lucide-react";
import { storeForUserAgent } from "src/lib/extension-store";

// Shown instead of the bare "Extension did not acknowledge settings sync" error: the dashboard sent the
// settings to the extension and got no answer. Most of the time this tab was opened before the extension
// was installed / updated / reloaded (the extension 3.13.0+ fixes that by itself), or the extension is
// off, in another Chrome profile, or not allowed on this site.

export const EXTENSION_NO_REPLY_TEXT = "did not acknowledge";

/** Is this error the "extension did not answer" one? */
export function isExtensionNoReply(error: string | null | undefined) {
  return String(error || "").includes(EXTENSION_NO_REPLY_TEXT);
}

export function ExtensionSyncHelp({ onRetry, onDismiss }: { onRetry?: () => void; onDismiss?: () => void }) {
  const store = storeForUserAgent(typeof navigator === "undefined" ? "" : navigator.userAgent);
  const extensionsPage = store.browser === "edge" ? "edge://extensions" : "chrome://extensions";
  const [copied, setCopied] = useState(false);

  const copyExtensionsPage = async () => {
    try {
      await navigator.clipboard.writeText(extensionsPage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const steps = [
    {
      title: "Refresh this page",
      text: "Fixes it most of the time: this tab was open from before the extension was installed or updated.",
      action: (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-violet-700"
        >
          <RefreshCw className="h-3 w-3" /> Refresh page
        </button>
      ),
    },
    {
      title: "Check the extension is on",
      text: `Open ${extensionsPage} (paste it in the address bar), find AutoApply CV and make sure it is switched on. Just updated it? Click its reload ↻ button, then refresh this page.`,
      action: (
        <button
          type="button"
          onClick={() => void copyExtensionsPage()}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />} {copied ? "Copied" : `Copy ${extensionsPage}`}
        </button>
      ),
    },
    {
      title: "Allow it on this site",
      text: `On the same page click Details under AutoApply CV, then Site access: choose "On all sites".`,
    },
    {
      title: "Use the same browser",
      text: `The extension must be in this ${store.browserName} window's profile, not another profile, browser or an Incognito window.`,
      action: (
        <a
          href={store.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
        >
          Not installed? Add to {store.browserName} <ExternalLink className="h-3 w-3" />
        </a>
      ),
    },
  ];

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-left" role="alert">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <div className="text-sm font-bold text-amber-900">Your settings didn't reach the extension</div>
            <p className="text-xs text-amber-800">The extension didn't answer. Try these in order:</p>
          </div>
        </div>
        {onDismiss ? (
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className="rounded p-0.5 text-amber-500 hover:text-amber-700">
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <ol className="mt-2.5 space-y-2">
        {steps.map((step, i) => (
          <li key={step.title} className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-amber-700 ring-1 ring-amber-200">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-gray-900">{step.title}</div>
              <p className="text-[11px] leading-snug text-gray-600">{step.text}</p>
              {step.action ? <div className="mt-1">{step.action}</div> : null}
            </div>
          </li>
        ))}
      </ol>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Try again
        </button>
      ) : null}
    </div>
  );
}
