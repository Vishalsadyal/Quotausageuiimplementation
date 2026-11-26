import { useState } from 'react';
import { Activity, BookOpen, ShieldCheck } from 'lucide-react';

/** Real extension screenshots (from store-screenshots/, converted to webp in public/marketing/screens). */
export const EXTENSION_SCREENS = [
  {
    key: 'copilot',
    src: '/marketing/screens/ext-live-copilot.webp',
    title: 'Live copilot on LinkedIn',
    text: 'Applied and skipped counts, progress and a live activity log while it applies for you.',
    alt: 'AutoApply CV extension applying to LinkedIn Easy Apply jobs with a live activity log',
    icon: Activity,
  },
  {
    key: 'answers',
    src: '/marketing/screens/ext-answer-bank.webp',
    title: 'Screening answer bank',
    text: 'Experience, notice period, salary and work authorization saved once and filled on every form.',
    alt: 'AutoApply CV screening answer bank with saved answers synced to the extension',
    icon: BookOpen,
  },
  {
    key: 'safety',
    src: '/marketing/screens/ext-safety-guardrails.webp',
    title: 'Safety guardrails',
    text: 'Duplicate prevention, human-paced delays and start, pause or stop at any time.',
    alt: 'AutoApply CV safety guardrails panel with duplicate prevention and human pacing',
    icon: ShieldCheck,
  },
] as const;

type Props = {
  /** "dark" for use on the dark purple sections. */
  tone?: 'light' | 'dark';
  className?: string;
};

/** Tabbed showcase of the three extension screenshots. */
export function ExtensionScreens({ tone = 'light', className = '' }: Props) {
  const [active, setActive] = useState(0);
  const screen = EXTENSION_SCREENS[active];
  const dark = tone === 'dark';

  return (
    <div className={`grid lg:grid-cols-[1fr_1.7fr] gap-6 lg:gap-10 items-center ${className}`}>
      <div className="flex lg:flex-col gap-3 overflow-x-auto lg:overflow-visible pb-1" role="tablist" aria-label="Extension screenshots">
        {EXTENSION_SCREENS.map((item, index) => {
          const Icon = item.icon;
          const selected = index === active;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActive(index)}
              className={`shrink-0 w-[240px] lg:w-full text-left rounded-2xl border p-4 transition-all duration-200 ${
                selected
                  ? dark
                    ? 'bg-white/10 border-[#8d7aff] shadow-[0_12px_30px_rgba(96,71,245,.25)]'
                    : 'bg-white border-[#8d7aff] shadow-[0_12px_30px_rgba(96,71,245,.14)]'
                  : dark
                    ? 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                    : 'bg-white/60 border-[#e6e3ee] hover:bg-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    selected ? 'bg-[#6047f5] text-white' : dark ? 'bg-white/10 text-[#c9c2ff]' : 'bg-[#eeeaff] text-[#6047f5]'
                  }`}
                >
                  <Icon className="w-4.5 h-4.5" />
                </span>
                <span className={`font-bold ${dark ? 'text-white' : 'text-[#17152b]'}`}>{item.title}</span>
              </span>
              <span className={`block mt-2 text-sm leading-relaxed ${dark ? 'text-[#bdb8d4]' : 'text-gray-600'}`}>{item.text}</span>
            </button>
          );
        })}
      </div>

      <div
        className={`relative rounded-[22px] p-2 sm:p-3 ${
          dark ? 'bg-white/[0.06] border border-white/10' : 'bg-white border border-[#e6e3ee] shadow-[0_24px_60px_rgba(35,27,66,.12)]'
        }`}
      >
        <img
          key={screen.key}
          src={screen.src}
          alt={screen.alt}
          width={1280}
          height={800}
          loading="lazy"
          decoding="async"
          className="w-full h-auto rounded-[16px] animate-[fadeIn_.35s_ease]"
        />
      </div>
    </div>
  );
}
