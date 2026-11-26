import type { LucideIcon } from 'lucide-react';
import { BarChart3, CheckCircle2, ClipboardCheck, Linkedin, MessageCircle, Mic, Puzzle, Search, Send, Sparkles, Trophy } from 'lucide-react';

export type GuideTheme =
  | 'checklist'
  | 'chrome'
  | 'linkedin'
  | 'outreach'
  | 'naukri'
  | 'indeed'
  | 'compare'
  | 'whatsapp'
  | 'interview'
  | 'resume';

const THEMES: Record<GuideTheme, { bg: string; accent: string; icon: LucideIcon; chip: string; lines: [string, string] }> = {
  checklist: { bg: 'linear-gradient(135deg,#4c1d95,#7c3aed 55%,#a855f7)', accent: '#c8ff62', icon: ClipboardCheck, chip: '7-point check', lines: ['Real submissions', 'Quality controls'] },
  chrome: { bg: 'linear-gradient(135deg,#0f172a,#1e3a8a 55%,#2563eb)', accent: '#fbbc04', icon: Puzzle, chip: 'Chrome extension', lines: ['Install in 1 click', 'Works in your browser'] },
  linkedin: { bg: 'linear-gradient(135deg,#063970,#0a66c2 60%,#38bdf8)', accent: '#ffffff', icon: Linkedin, chip: 'LinkedIn', lines: ['Easy Apply filled', 'Applied: 47 today'] },
  outreach: { bg: 'linear-gradient(135deg,#17142e,#3b2a8f 55%,#6047f5)', accent: '#c8ff62', icon: Send, chip: 'Apply vs outreach', lines: ['Auto apply', 'HR outreach'] },
  naukri: { bg: 'linear-gradient(135deg,#0b2a6b,#275df5 60%,#5b8cff)', accent: '#ffb020', icon: Search, chip: 'Naukri', lines: ['Chatbot answered', 'Applied: 32 today'] },
  indeed: { bg: 'linear-gradient(135deg,#071a52,#2557a7 60%,#4f7fd1)', accent: '#ffffff', icon: CheckCircle2, chip: 'Indeed India', lines: ['Easily Apply', 'Form filled'] },
  compare: { bg: 'linear-gradient(135deg,#111827,#4338ca 55%,#7c3aed)', accent: '#c8ff62', icon: BarChart3, chip: 'LinkedIn · Naukri · Indeed', lines: ['Compare platforms', 'Pick what works'] },
  whatsapp: { bg: 'linear-gradient(135deg,#064e3b,#15803d 55%,#25d366)', accent: '#ffffff', icon: MessageCircle, chip: 'HR WhatsApp', lines: ['Hi, I saw your post…', 'Recruiter replied'] },
  interview: { bg: 'linear-gradient(135deg,#3b0764,#9333ea 55%,#ec4899)', accent: '#fde68a', icon: Mic, chip: 'Interview AI', lines: ['Live suggestion', 'Answer with STAR'] },
  resume: { bg: 'linear-gradient(135deg,#78350f,#d97706 55%,#fbbf24)', accent: '#ffffff', icon: Trophy, chip: 'ATS resume', lines: ['Keywords matched', 'ATS score 92'] },
};

/** Pick a banner theme from the guide link or title. */
export function guideThemeFor(text: string): GuideTheme {
  const t = text.toLowerCase();
  if (t.includes('linkedin-vs') || t.includes(' vs naukri')) return 'compare';
  if (t.includes('hr-outreach') || t.includes('vs hr')) return 'outreach';
  if (t.includes('checklist') || t.includes('actually-works')) return 'checklist';
  if (t.includes('chrome')) return 'chrome';
  if (t.includes('whatsapp')) return 'whatsapp';
  if (t.includes('interview')) return 'interview';
  if (t.includes('naukri')) return 'naukri';
  if (t.includes('indeed')) return 'indeed';
  if (t.includes('resume') || t.includes('ats')) return 'resume';
  return 'linkedin';
}

/** Illustrated placeholder banner for a guide card: gradient, grid, icon tile and a small mock UI card. */
export function GuideBanner({ theme, label, className = '' }: { theme: GuideTheme; label?: string; className?: string }) {
  const t = THEMES[theme];
  const Icon = t.icon;
  return (
    <div
      className={`relative rounded-xl overflow-hidden ${className || "h-36"}`}
      style={{ background: t.bg }}
      aria-hidden="true"
    >
      {/* grid + glow */}
      <div className="absolute inset-0 opacity-[0.18] bg-[linear-gradient(rgba(255,255,255,.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.35)_1px,transparent_1px)] bg-[size:22px_22px]" />
      <div className="absolute -top-10 -right-8 w-36 h-36 rounded-full bg-white/20 blur-2xl" />
      <div className="absolute -bottom-12 -left-6 w-32 h-32 rounded-full blur-2xl" style={{ background: t.accent, opacity: 0.18 }} />

      {/* icon tile */}
      <div className="absolute left-4 top-4 w-11 h-11 rounded-xl bg-white/15 border border-white/25 backdrop-blur flex items-center justify-center shadow-lg">
        <Icon className="w-5.5 h-5.5" style={{ color: t.accent }} />
      </div>

      {/* mock UI card */}
      <div className="absolute right-4 top-5 w-[52%] max-w-[190px] rounded-lg bg-white/95 shadow-[0_10px_24px_rgba(0,0,0,.25)] p-2.5 rotate-[-3deg] transition-transform duration-300 group-hover:rotate-0 group-hover:-translate-y-0.5">
        <div className="flex items-center gap-1.5 mb-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#ff5f57]" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#febc2e]" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#28c840]" />
          <Sparkles className="w-3 h-3 ml-auto text-[#6047f5]" />
        </div>
        {t.lines.map((line, i) => (
          <div key={line} className="flex items-center gap-1.5 mt-1">
            <CheckCircle2 className={`w-3 h-3 shrink-0 ${i === 0 ? 'text-[#16a34a]' : 'text-[#6047f5]'}`} />
            <span className="text-[10px] font-semibold text-[#17152b] truncate">{line}</span>
          </div>
        ))}
        <div className="mt-2 h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <div className="h-full w-3/4 rounded-full bg-[linear-gradient(90deg,#6047f5,#a855f7)]" />
        </div>
      </div>

      {/* labels */}
      <div className="absolute left-4 bottom-3.5 flex items-center gap-2">
        {label && (
          <span className="text-[11px] font-bold uppercase tracking-wider text-white bg-black/20 border border-white/20 px-2.5 py-1 rounded-full">
            {label}
          </span>
        )}
        <span className="text-[11px] font-semibold text-white/90 hidden sm:inline">{t.chip}</span>
      </div>
    </div>
  );
}
