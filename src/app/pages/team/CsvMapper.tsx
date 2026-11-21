import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, FileSpreadsheet, X } from 'lucide-react';

// "Match your columns": any spreadsheet can be imported. Each of our fields gets the agency's column that fits best
// (guessed from the header names), which they can change; a field can also get one value for every row (used where
// the column is missing or a cell is empty). The choice is remembered for files with the same headers.

export type MapField = { key: string; label: string; required?: boolean; secret?: boolean; hint?: string };
export type Mapping = Record<string, { col: number; fill: string; guess?: boolean }>;

// "Guess the missing ones": look through the row's other cells for a value that fits the field.
const ROLE = /\b(engineer|developer|analyst|consultant|manager|tester|administrator|admin|architect|lead|specialist|designer|scientist|devops|sre|qa|programmer|executive|accountant|recruiter|master)\b/i;
const CITY = /\b(hyderabad|bengaluru|bangalore|chennai|mumbai|pune|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|kochi|coimbatore|visakhapatnam|vizag|vijayawada|jaipur|indore|nagpur|lucknow|chandigarh|mohali|bhubaneswar|remote)\b/i;
export function guessCell(row: string[], key: string, skip: Set<number>): string {
  const cells = row.map((c, i) => ({ c: (c || '').trim(), i })).filter((x) => x.c && !skip.has(x.i) && !/@/.test(x.c));
  const find = (re: RegExp) => cells.find((x) => re.test(x.c))?.c || '';
  if (key === 'targetRoles') {
    const c = cells.find((x) => ROLE.test(x.c) && x.c.length <= 70 && !/\d{4}/.test(x.c));
    return c ? c.c.replace(/\s+/g, ' ') : '';
  }
  if (key === 'experienceYears') {
    const c = find(/\d+(?:\.\d+)?\s*\+?\s*(?:years?|yrs?)|fresher/i);
    return /fresher/i.test(c) ? '0' : (c.match(/\d+(?:\.\d+)?/) || [''])[0];
  }
  if (key === 'preferredCities') {
    const m = find(CITY).match(CITY);
    return m ? m[0].replace(/^\w/, (x) => x.toUpperCase()) : '';
  }
  if (key === 'noticePeriod') {
    const c = find(/immediate|\b\d+\s*(?:days?|months?)\b|serving notice/i);
    return /immediate/i.test(c) ? 'Immediate' : (c.match(/\d+\s*(?:days?|months?)/i) || [''])[0];
  }
  if (key === 'workMode') {
    const m = find(/\b(remote|hybrid|on-?site|wfh|work from home)\b/i).match(/remote|hybrid|on-?site|wfh|work from home/i);
    return m ? (/wfh|home/i.test(m[0]) ? 'Remote' : m[0].replace(/^on-?site$/i, 'Onsite').replace(/^\w/, (x) => x.toUpperCase())) : '';
  }
  if (key === 'currentCtc' || key === 'expectedCtc') {
    const c = find(/\b\d+(?:\.\d+)?\s*(?:lpa|lakhs?|lacs?)\b/i);
    return key === 'currentCtc' ? (c.match(/\d+(?:\.\d+)?/) || [''])[0] : '';
  }
  return '';
}
// When nothing in the row fits: the same safe defaults the page uses (never made-up salaries or experience).
export const GUESS_FALLBACK: Record<string, string> = { noticePeriod: 'Immediate', workMode: 'Any', preferredCities: 'India', expectedCtc: 'Negotiable', currentCtc: 'Not disclosed' };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Words that point to each field (first match wins; exact names score highest).
const GUESS: Record<string, string[]> = {
  name: ['candidate name', 'full name', 'name', 'candidate'],
  email: ['email id', 'email address', 'mail id', 'email', 'mail'],
  phone: ['whatsapp number', 'whatsapp', 'mobile number', 'mobile', 'phone number', 'phone', 'contact number', 'contact', 'cell'],
  targetRoles: ['job titles', 'job title', 'target roles', 'target role', 'designation', 'role', 'position', 'profile', 'technology'],
  experienceYears: ['experience years', 'total experience', 'years of experience', 'experience', 'exp', 'yoe'],
  preferredCities: ['preferred cities', 'preferred locations', 'preferred location', 'location preference', 'locations', 'location', 'city'],
  noticePeriod: ['notice period', 'notice', 'joining', 'availability', 'np'],
  currentCtc: ['current ctc', 'current salary', 'present ctc', 'ctc', 'cctc'],
  expectedCtc: ['expected ctc', 'expected salary', 'ectc', 'expected'],
  workMode: ['work mode', 'work type', 'mode', 'remote', 'wfh'],
  consent: ['consent', 'agreed', 'permission'],
  naukri_username: ['naukri username', 'naukri email', 'naukri id', 'naukri user', 'naukri login'],
  naukri_password: ['naukri password', 'naukri pass', 'naukri pwd'],
  linkedin_username: ['linkedin username', 'linkedin email', 'linkedin id', 'linkedin user', 'linkedin login'],
  linkedin_password: ['linkedin password', 'linkedin pass', 'linkedin pwd'],
  indeed_username: ['indeed username', 'indeed email', 'indeed id', 'indeed user', 'indeed login'],
  indeed_password: ['indeed password', 'indeed pass', 'indeed pwd'],
};

export function guessMapping(headers: string[], fields: MapField[]): Mapping {
  const h = headers.map(norm);
  const used = new Set<number>();
  const out: Mapping = {};
  // A lone "password" column belongs to the first login field only if no site-specific one exists.
  for (const f of fields) {
    const words = GUESS[f.key] || [norm(f.label)];
    let best = -1;
    let bestScore = 0;
    h.forEach((col, i) => {
      if (used.has(i) || !col) return;
      for (const [rank, w] of words.entries()) {
        const score = col === w ? 100 - rank : col.includes(w) ? 50 - rank : 0;
        // Site logins must mention the site; plain "email" must not be a site login column.
        if (f.key.includes('_') && !col.includes(f.key.split('_')[0])) continue;
        if (!f.key.includes('_') && /naukri|linkedin|indeed/.test(col) && f.key !== 'consent') continue;
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
    });
    if (best >= 0) used.add(best);
    out[f.key] = { col: best, fill: '' };
  }
  // Generic "password" column with only Naukri mapped as username: it is usually that site's password.
  const pw = h.findIndex((c, i) => !used.has(i) && /^(password|pass|pwd)$/.test(c));
  if (pw >= 0 && out.naukri_password?.col === -1 && out.naukri_username) out.naukri_password = { col: pw, fill: '' };
  return out;
}

const signature = (headers: string[]) => 'cpCsvMap:' + headers.map(norm).join('|');
export function rememberedMapping(headers: string[]): Mapping | null {
  try {
    const v = localStorage.getItem(signature(headers));
    return v ? (JSON.parse(v) as Mapping) : null;
  } catch {
    return null;
  }
}
function remember(headers: string[], m: Mapping) {
  try {
    // Fill values may be personal (e.g. one password for all); only the column choices are kept.
    localStorage.setItem(signature(headers), JSON.stringify(Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { col: v.col, fill: '' }]))));
  } catch {
    // not remembered
  }
}

export function CsvMapper({
  fileName,
  table,
  fields,
  initial,
  onApply,
  onCancel,
}: {
  fileName: string;
  table: string[][];
  fields: MapField[];
  initial: Mapping;
  onApply: (m: Mapping) => void;
  onCancel: () => void;
}) {
  const headers = table[0];
  const body = table.slice(1);
  const [m, setM] = useState<Mapping>(initial);
  const sample = (col: number) => {
    if (col < 0) return '';
    const row = body.find((r) => (r[col] || '').trim());
    return (row?.[col] || '').trim();
  };
  const mappedCols = useMemo(() => new Set(Object.values(m).map((v) => v.col).filter((c) => c >= 0)), [m]);
  const filled = (key: string) => {
    const x = m[key];
    if (!x) return 0;
    return body.filter((r) => (x.col >= 0 && (r[x.col] || '').trim()) || x.fill.trim() || (x.guess && (guessCell(r, key, mappedCols) || GUESS_FALLBACK[key]))).length;
  };
  const guessable = fields.filter((f) => f.required && !['name', 'email', 'phone'].includes(f.key) && filled(f.key) < body.length);
  const guessAll = () =>
    setM((cur) => {
      const next = { ...cur };
      for (const f of guessable) next[f.key] = { ...(next[f.key] || { col: -1, fill: '' }), guess: true };
      return next;
    });
  const problems = useMemo(() => fields.filter((f) => f.required && filled(f.key) < body.length).map((f) => f.label), [m, fields, body.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (key: string, patch: Partial<{ col: number; fill: string }>) => setM((cur) => ({ ...cur, [key]: { ...(cur[key] || { col: -1, fill: '' }), ...patch } }));

  return createPortal(
    <div className="dashboard-compact fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 backdrop-blur-sm p-3 sm:p-6" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Match your columns" className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-gray-900">Match your columns</h2>
              <p className="text-xs text-gray-500">
                {fileName}: {body.length} row{body.length === 1 ? '' : 's'}, {headers.length} columns. We guessed each match; change any of them. Use <b>Same for everyone</b> to fill a field your file doesn't have.
              </p>
            </div>
          </div>
          <button onClick={onCancel} aria-label="Close" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[62vh] overflow-y-auto px-5 py-3">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-gray-500">
              <tr>
                <th className="py-2 pr-2">Our field</th>
                <th className="py-2 pr-2">Your column</th>
                <th className="py-2 pr-2">Example from your file</th>
                <th className="py-2 pr-2">Same for everyone</th>
                <th className="py-2 text-right">Filled</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((f) => {
                const x = m[f.key] || { col: -1, fill: '' };
                const n = filled(f.key);
                const ok = n === body.length;
                return (
                  <tr key={f.key} className="border-t border-gray-100 align-middle">
                    <td className="py-2 pr-2">
                      <div className="font-semibold text-gray-900">
                        {f.label}
                        {f.required ? <span className="text-rose-400"> *</span> : null}
                      </div>
                      {f.hint ? <div className="text-[11px] text-gray-500">{f.hint}</div> : null}
                    </td>
                    <td className="py-2 pr-2">
                      <select
                        id={`map-${f.key}`}
                        aria-label={`Column for ${f.label}`}
                        value={x.col}
                        onChange={(e) => set(f.key, { col: Number(e.target.value) })}
                        className={`w-44 rounded-lg border px-2 py-1.5 text-sm ${x.col >= 0 ? 'border-emerald-300 bg-emerald-50/40' : 'border-gray-300'}`}
                      >
                        <option value={-1}>Not in my file</option>
                        {headers.map((hd, i) => (
                          <option key={i} value={i}>
                            {hd || `Column ${i + 1}`}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="max-w-[180px] truncate py-2 pr-2 text-xs text-gray-600" title={f.secret ? '' : sample(x.col)}>
                      {x.col < 0 ? <span className="text-gray-400">-</span> : f.secret && sample(x.col) ? '••••••' : sample(x.col) || <span className="text-gray-400">(empty)</span>}
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        id={`fill-${f.key}`}
                        aria-label={`Same value for everyone: ${f.label}`}
                        type={f.secret ? 'password' : 'text'}
                        value={x.fill}
                        onChange={(e) => set(f.key, { fill: e.target.value })}
                        placeholder={x.col >= 0 ? 'only where empty' : 'e.g. ' + (f.hint?.replace(/^e\.g\.\s*/i, '') || '')}
                        className="w-40 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                      />
                    </td>
                    <td className={`py-2 text-right text-xs font-semibold tabular-nums ${ok ? 'text-emerald-700' : f.required ? 'text-amber-700' : 'text-gray-400'}`}>
                      {x.guess ? <span className="mr-1 rounded bg-violet-600 px-1 text-[9px] font-bold uppercase text-white">guess</span> : null}
                      {ok ? <CheckCircle2 className="ml-auto inline h-4 w-4" /> : `${n}/${body.length}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-3 border-t border-gray-100 px-5 py-3">
          {/* Row 1: what is still missing, and the one-click fix */}
          <div
            className={`flex flex-col gap-2 rounded-xl px-3 py-2 sm:flex-row sm:items-center sm:justify-between ${
              problems.length ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-emerald-50 ring-1 ring-emerald-200'
            }`}
          >
            <p className={`text-xs leading-relaxed ${problems.length ? 'text-amber-900' : 'text-emerald-900'}`}>
              {problems.length ? (
                <>
                  <b>Some rows will miss:</b> {problems.join(', ')}.
                </>
              ) : (
                <b>Every required field is filled for every row.</b>
              )}
            </p>
            {guessable.some((f) => !m[f.key]?.guess) && (
              <button
                type="button"
                onClick={guessAll}
                title="Looks in each row's other columns; else uses safe defaults. Marked auto on the page so you can check them."
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-violet-700"
              >
                ✨ Guess the missing ones
              </button>
            )}
          </div>
          {/* Row 2: actions (never squeezed) */}
          <div className="flex items-center justify-end gap-2">
            <button onClick={onCancel} className="whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100">
              Cancel
            </button>
            <button
              onClick={() => {
                remember(headers, m);
                onApply(m);
              }}
              disabled={!m.name || m.name.col < 0 || !m.email || m.email.col < 0}
              title={!m.name || m.name.col < 0 || !m.email || m.email.col < 0 ? 'Pick the Name and Email columns' : ''}
              className="whitespace-nowrap rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
            >
              Import {body.length} row{body.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
