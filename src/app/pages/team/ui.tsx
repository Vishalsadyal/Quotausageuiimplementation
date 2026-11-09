import { useState, type ComponentType } from 'react';

// Shared visual pieces for the team dashboard: avatar, progress ring, stat card, 7-day chart.

// Soft avatar tones (decoration only; the name is always printed next to it).
const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800',
  'bg-sky-100 text-sky-800',
  'bg-amber-100 text-amber-800',
  'bg-violet-100 text-violet-800',
  'bg-rose-100 text-rose-800',
  'bg-teal-100 text-teal-800',
];

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const tone = AVATAR_TONES[h % AVATAR_TONES.length];
  const dims = size === 'lg' ? 'h-14 w-14 text-lg' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';
  return (
    <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center rounded-full font-bold ${dims} ${tone}`}>
      {initials(name)}
    </span>
  );
}

/** Ring showing done / target (clamped at 100%). */
export function ProgressRing({ value, target, size = 132 }: { value: number; target: number; size?: number }) {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(1, value / target) : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${value} of ${target} applications today`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#6EE7B7"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray 600ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-3xl font-extrabold tabular-nums text-white">{Math.round(pct * 100)}%</div>
          <div className="text-[11px] uppercase tracking-wider text-emerald-200/80">of target</div>
        </div>
      </div>
    </div>
  );
}

export function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  tone = 'emerald',
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
  tone?: 'emerald' | 'sky' | 'violet' | 'amber';
}) {
  const toneClass = {
    emerald: 'bg-emerald-50 text-emerald-700',
    sky: 'bg-sky-50 text-sky-700',
    violet: 'bg-violet-50 text-violet-700',
    amber: 'bg-amber-50 text-amber-700',
  }[tone];
  return (
    <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</span>
        <span className={`grid h-9 w-9 place-items-center rounded-xl ${toneClass}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <div className="mt-2 text-3xl font-extrabold tabular-nums text-gray-900">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-gray-500">{sub}</div>}
    </div>
  );
}

const DAY_FMT = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' });
const DATE_FMT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

/**
 * Applications per day, last 7 days: one series (no legend, the title names it), bars with 4px rounded tops on a
 * shared baseline, light grid, dashed daily-target line, hover / focus tooltip per bar.
 */
export function WeekChart({ daily, target }: { daily: Array<{ date: string; count: number }>; target: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 220;
  const pad = { top: 16, right: 12, bottom: 34, left: 36 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const maxRaw = Math.max(1, target, ...daily.map((d) => d.count));
  // Nice round top for the axis.
  const step = Math.pow(10, Math.floor(Math.log10(maxRaw)));
  const top = Math.ceil(maxRaw / step) * step;
  const y = (v: number) => pad.top + innerH - (v / top) * innerH;
  const slot = innerW / daily.length;
  const barW = Math.min(44, slot * 0.56);
  const ticks = [0, top / 2, top];
  const barPath = (x: number, h: number) => {
    const r = Math.min(4, h / 2, barW / 2);
    const yTop = pad.top + innerH - h;
    const yBase = pad.top + innerH;
    if (h <= 0) return '';
    return `M${x},${yBase} L${x},${yTop + r} Q${x},${yTop} ${x + r},${yTop} L${x + barW - r},${yTop} Q${x + barW},${yTop} ${x + barW},${yTop + r} L${x + barW},${yBase} Z`;
  };
  const total = daily.reduce((n, d) => n + d.count, 0);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Applications per day, last 7 days: ${total} in total`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#CBD5E1' : '#EEF2F0'} strokeWidth={1} />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" className="fill-gray-400" fontSize="11">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {target > 0 && (
          <g>
            <line x1={pad.left} x2={W - pad.right} y1={y(target)} y2={y(target)} stroke="#B26A00" strokeWidth={1.5} strokeDasharray="5 5" />
            <text x={W - pad.right} y={y(target) - 6} textAnchor="end" className="fill-amber-700" fontSize="11" fontWeight={600}>
              Daily target {target}
            </text>
          </g>
        )}
        {daily.map((d, i) => {
          const x = pad.left + i * slot + (slot - barW) / 2;
          const h = (d.count / top) * innerH;
          const isToday = i === daily.length - 1;
          return (
            <g key={d.date}>
              <path d={barPath(x, h)} fill={isToday ? '#047857' : '#34D399'} opacity={hover === null || hover === i ? 1 : 0.55} />
              <text x={x + barW / 2} y={H - 12} textAnchor="middle" fontSize="11" className={isToday ? 'fill-gray-900' : 'fill-gray-500'} fontWeight={isToday ? 700 : 400}>
                {isToday ? 'Today' : DAY_FMT.format(new Date(d.date))}
              </text>
              {/* Hit area larger than the bar */}
              <rect
                x={pad.left + i * slot}
                y={pad.top}
                width={slot}
                height={innerH + 4}
                fill="transparent"
                tabIndex={0}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${DATE_FMT.format(new Date(d.date))}: ${d.count} applications`}
                style={{ outline: 'none', cursor: 'default' }}
              />
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-lg bg-gray-900 px-2.5 py-1.5 text-xs text-white shadow-lg"
          style={{
            left: `${((pad.left + hover * slot + slot / 2) / W) * 100}%`,
            top: `${(y(daily[hover].count) / H) * 100}%`,
            marginTop: -6,
          }}
        >
          <div className="font-semibold tabular-nums">{daily[hover].count} applications</div>
          <div className="text-gray-300">{DATE_FMT.format(new Date(daily[hover].date))}</div>
        </div>
      )}
    </div>
  );
}

/** Page buttons: Previous · Page X of Y · Next. */
export function Pager({ page, totalPages, onPage, loading = false }: { page: number; totalPages: number; onPage: (p: number) => void; loading?: boolean }) {
  return (
    <nav className="flex items-center justify-between gap-3 pt-1" aria-label="Pages">
      <button
        onClick={() => onPage(Math.max(1, page - 1))}
        disabled={page <= 1 || loading}
        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
      >
        Previous
      </button>
      <span className="text-sm tabular-nums text-gray-600">
        Page <b className="text-gray-900">{page}</b> of {totalPages}
      </span>
      <button
        onClick={() => onPage(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages || loading}
        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
      >
        Next
      </button>
    </nav>
  );
}
