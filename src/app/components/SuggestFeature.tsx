import { useState } from 'react';
import { Lightbulb, X } from 'lucide-react';

// "Suggest a feature" bar above the dashboard for Free and Pro users. "Suggest" opens the Rate us
// popup (components/FeedbackPrompt.tsx), whose first screen is the idea. Useful idea = a week of
// Pro Connect, built idea = a month (src/lib/suggestions.ts).

const DISMISS_KEY = 'aacv:suggest-bar-dismissed';
const DISMISS_DAYS = 7;

function readDismissed() {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY) || 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function SuggestFeatureBar({ onOpen }: { onOpen: () => void }) {
  const [hidden, setHidden] = useState(readDismissed);
  if (hidden) return null;
  return (
    <div className="relative border-b border-violet-200 bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 text-white">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2 pr-10 text-xs sm:justify-center sm:px-6 sm:text-sm">
        <Lightbulb className="hidden h-4 w-4 shrink-0 text-amber-200 sm:block" />
        <p className="min-w-0 flex-1 sm:flex-none">
          <span className="font-semibold">Suggest a feature.</span>{' '}
          <span className="text-white/90">If we build it, you get <b className="text-white">Pro Connect free for 1 month</b>.</span>
        </p>
        <button
          type="button"
          onClick={onOpen}
          className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-violet-700 shadow-sm transition hover:bg-violet-50"
        >
          Suggest
        </button>
      </div>
      <button
        type="button"
        aria-label="Hide for a week"
        title="Hide for a week"
        onClick={() => {
          try {
            window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
          } catch {
            // ignore
          }
          setHidden(true);
        }}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/80 hover:bg-white/15 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
