import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { CheckCircle2, ChevronDown, ChevronUp, Download, Eye, EyeOff, FileCheck2, FileSpreadsheet, FileUp, KeyRound, Link2, Loader2, Lock, Mail, ShieldCheck, Sparkles, Trash2, UploadCloud, UserCheck, XCircle } from 'lucide-react';
import { Checkbox } from './CandidateTable';
import { CsvMapper, guessCell, guessMapping, GUESS_FALLBACK, rememberedMapping, type MapField, type Mapping } from './CsvMapper';
import { ApiError, teamApi, useTeam } from './teamApi';
import { TeamUpgrade, isFreePlan } from './TeamUpgrade';

// Team > Add candidates. Three ways in: upload CVs (each is read and fills its row), import a CSV made from the
// sample file (any number of rows, with each site's login), or add a row by hand. The agency checks the rows,
// ticks consent, then adds them. Each added candidate gets a new account; site logins are saved encrypted.

type Site = 'naukri' | 'linkedin' | 'indeed';
const SITES: Array<{ site: Site; label: string }> = [
  { site: 'naukri', label: 'Naukri' },
  { site: 'linkedin', label: 'LinkedIn' },
  { site: 'indeed', label: 'Indeed' },
];
type SiteLogin = { username: string; password: string };
// exists = the email already has an AutoApply CV account; linking = checking that account's password.
type RowStatus = 'reading' | 'ready' | 'adding' | 'added' | 'error' | 'exists' | 'linking';
type Profile = {
  name: string;
  email: string;
  phone: string;
  // Optional onboarding details (Details panel / CSV); the CV fills the rest.
  targetRoles: string;
  city: string;
  experienceYears: string;
  noticePeriod: string;
  currentCtc: string;
  expectedCtc: string;
  workMode: string;
  preferredCities: string;
};
type Row = Profile & {
  key: string;
  file: File | null;
  source: 'cv' | 'csv' | 'manual';
  status: RowStatus;
  message: string;
  consent: boolean;
  logins: Record<Site, SiteLogin>;
  open: boolean;
  // AutoApply CV password of an existing account, typed to link it (only checked, never changed or kept).
  linkPassword: string;
  /** Fields we filled ourselves (shown with an "auto" mark until edited). */
  auto?: string[];
  /** Join request sent instead of a password (existing accounts). */
  request?: { url: string; message: string; whatsappUrl: string | null; emailed: boolean; sending?: boolean };
};

const EMPTY: Profile = { name: '', email: '', phone: '', targetRoles: '', city: '', experienceYears: '', noticePeriod: '', currentCtc: '', expectedCtc: '', workMode: '', preferredCities: '' };
const DETAIL_KEYS = ['targetRoles', 'experienceYears', 'preferredCities', 'noticePeriod', 'currentCtc', 'expectedCtc', 'workMode'] as const;
const DETAIL_LABEL: Record<(typeof DETAIL_KEYS)[number], { label: string; placeholder: string }> = {
  targetRoles: { label: 'Job titles', placeholder: 'Java Developer, Backend Engineer' },
  experienceYears: { label: 'Experience (years)', placeholder: '5' },
  preferredCities: { label: 'Preferred cities', placeholder: 'Hyderabad, Bengaluru' },
  noticePeriod: { label: 'Notice period', placeholder: 'Immediate / 30 days' },
  currentCtc: { label: 'Current CTC (LPA)', placeholder: '8' },
  expectedCtc: { label: 'Expected CTC (LPA)', placeholder: '12' },
  workMode: { label: 'Work mode', placeholder: 'Remote / Hybrid / Onsite / Any' },
};
const detailCount = (r: Profile) => DETAIL_KEYS.filter((k) => r[k].trim()).length;
const emptyLogins = (): Record<Site, SiteLogin> => ({ naukri: { username: '', password: '' }, linkedin: { username: '', password: '' }, indeed: { username: '', password: '' } });
// Every field is required: each one is used when applying (search, screening answers, salary and notice questions).
const REQUIRED: Array<keyof Profile> = ['name', 'email', 'phone', 'targetRoles', 'experienceYears', 'preferredCities', 'noticePeriod', 'currentCtc', 'expectedCtc', 'workMode'];
const COLUMNS: Array<{ key: keyof Profile; label: string; width: string; placeholder?: string }> = [
  { key: 'name', label: 'Name', width: 'w-48', placeholder: 'Full name' },
  { key: 'email', label: 'Email', width: 'w-64', placeholder: 'name@example.com' },
  { key: 'phone', label: 'WhatsApp', width: 'w-40', placeholder: '98765 43210' },
  // Optional: the same columns as the sample CSV. With the CV they complete the candidate's onboarding.
  { key: 'targetRoles', label: 'Job titles', width: 'w-56', placeholder: 'Java Developer' },
  { key: 'experienceYears', label: 'Exp (yrs)', width: 'w-20', placeholder: '5' },
  { key: 'preferredCities', label: 'Preferred cities', width: 'w-44', placeholder: 'Hyderabad, Pune' },
  { key: 'noticePeriod', label: 'Notice period', width: 'w-32', placeholder: 'Immediate' },
  { key: 'currentCtc', label: 'Current CTC (LPA)', width: 'w-24', placeholder: '8' },
  { key: 'expectedCtc', label: 'Expected CTC (LPA)', width: 'w-24', placeholder: '12' },
  { key: 'workMode', label: 'Work mode', width: 'w-32', placeholder: 'Hybrid' },
];
const MAX_FILES = 200;
const MAX_CSV_ROWS = 1000;

// The sample file: header + two example rows. Site columns are optional; leave them empty to add logins later.
const CSV_HEADERS = [
  'name', 'email', 'whatsapp', 'consent',
  'job_titles', 'experience_years', 'preferred_cities', 'notice_period', 'current_ctc', 'expected_ctc', 'work_mode',
  'naukri_username', 'naukri_password', 'linkedin_username', 'linkedin_password', 'indeed_username', 'indeed_password',
];
const CSV_EXAMPLES = [
  ['Rahul Sharma', 'rahul.sharma@example.com', '9876543210', 'yes', 'Sales Executive; Business Development', '3', 'Pune; Mumbai', '30 days', '4.5', '6', 'Hybrid', 'rahul.sharma@example.com', 'NaukriPass123', 'rahul.sharma@example.com', 'LinkedInPass123', 'rahul.sharma@example.com', 'IndeedPass123'],
  ['Priya Verma', 'priya.verma@example.com', '9123456780', 'yes', '', '', '', 'Immediate', '', '', '', '9123456780', 'NaukriPass456', '', '', '', ''],
];

const missing = (r: Row) => REQUIRED.filter((k) => !r[k].trim());

// Auto-fill: safe defaults for empty fields, marked "auto" so the agency can check them. Never made-up salaries or
// experience: those answers go to employers, so CTC gets honest words and experience / job titles stay for a person.
const AUTO_DEFAULTS: Partial<Record<keyof Profile, (r: Profile) => string>> = {
  noticePeriod: () => 'Immediate',
  workMode: () => 'Any',
  preferredCities: (r) => r.city.trim() || 'India',
  expectedCtc: () => 'Negotiable',
  currentCtc: () => 'Not disclosed',
};
function withDefaults<T extends Profile & { auto?: string[] }>(r: T): T {
  const auto = new Set(r.auto || []);
  const next = { ...r };
  for (const [k, make] of Object.entries(AUTO_DEFAULTS) as Array<[keyof Profile, (r: Profile) => string]>) {
    if (!String(next[k] || '').trim()) {
      (next as Profile)[k] = make(next);
      auto.add(k);
    }
  }
  return { ...next, auto: [...auto] };
}

// Our fields for "Match your columns" (CsvMapper).
const MAP_FIELDS: MapField[] = [
  { key: 'name', label: 'Name', required: true, hint: 'e.g. Rahul Sharma' },
  { key: 'email', label: 'Email', required: true, hint: 'e.g. rahul@gmail.com' },
  { key: 'phone', label: 'WhatsApp', required: true, hint: 'e.g. 9876543210' },
  { key: 'targetRoles', label: 'Job titles', required: true, hint: 'e.g. Java Developer' },
  { key: 'experienceYears', label: 'Experience (years)', required: true, hint: 'e.g. 5' },
  { key: 'preferredCities', label: 'Preferred cities', required: true, hint: 'e.g. Hyderabad' },
  { key: 'noticePeriod', label: 'Notice period', required: true, hint: 'e.g. Immediate' },
  { key: 'currentCtc', label: 'Current CTC (LPA)', required: true, hint: 'e.g. 8' },
  { key: 'expectedCtc', label: 'Expected CTC (LPA)', required: true, hint: 'e.g. 12' },
  { key: 'workMode', label: 'Work mode', required: true, hint: 'e.g. Hybrid' },
  { key: 'consent', label: 'Consent (yes/no)', hint: 'e.g. yes' },
  { key: 'naukri_username', label: 'Naukri email / username' },
  { key: 'naukri_password', label: 'Naukri password', secret: true },
  { key: 'linkedin_username', label: 'LinkedIn email / username' },
  { key: 'linkedin_password', label: 'LinkedIn password', secret: true },
  { key: 'indeed_username', label: 'Indeed email / username' },
  { key: 'indeed_password', label: 'Indeed password', secret: true },
];
const loginCount = (r: Row) => SITES.filter(({ site }) => r.logins[site].username.trim() && r.logins[site].password).length;
// A site half filled (username without password or the other way round) is not saved; flag it.
const halfLogins = (r: Row) => SITES.filter(({ site }) => Boolean(r.logins[site].username.trim()) !== Boolean(r.logins[site].password)).map((s) => s.label);
let seq = 0;
const newKey = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

function downloadSample() {
  const text = [CSV_HEADERS, ...CSV_EXAMPLES].map((r) => r.map(csvCell).join(',')).join('\r\n');
  // BOM so Excel opens it as UTF-8.
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'autoapplycv-candidates-sample.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Minimal CSV parser: quoted fields, escaped quotes, commas / semicolons / tabs, CRLF. */
function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const delim = [',', ';', '\t'].reduce((best, d) => (firstLine.split(d).length > firstLine.split(best).length ? d : best), ',');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const YES = new Set(['yes', 'y', 'true', '1', 'agreed', 'haan', 'ha']);

/** embedded: shown in the Add candidates pop-up on Team > Candidates (no page title). */
export default function TeamAdd({ embedded = false }: { embedded?: boolean }) {
  const { data, reload } = useTeam();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [consentAll, setConsentAll] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [showLinkPw, setShowLinkPw] = useState(false);
  // "Add N candidates" progress: bar with time left (average time per candidate so far x remaining).
  const [progress, setProgress] = useState<{ done: number; total: number; added: number; existing: number; errors: number; startedAt: number; existingLeft?: number } | null>(null);
  // Shown when "Add N candidates" finishes; the added rows are cleared so the page is back to its start.
  const [summary, setSummary] = useState<{ added: number; existing: number; errors: number; seconds: number } | null>(null);
  const navigate = useNavigate();
  const [showUpload, setShowUpload] = useState(false);
  // A CSV picked on Team > Candidates ("Upload CVs") arrives here and is imported (column matching first).
  useEffect(() => {
    let pending: { name: string; text: string } | null = null;
    try {
      const raw = sessionStorage.getItem('cpPendingCsv');
      if (raw) {
        sessionStorage.removeItem('cpPendingCsv');
        pending = JSON.parse(raw);
      }
    } catch {
      pending = null;
    }
    if (pending?.text) void importCsv(new File([pending.text], pending.name || 'candidates.csv', { type: 'text/csv' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [mapper, setMapper] = useState<{ fileName: string; table: string[][]; initial: Mapping; resolve: (m: Mapping | null) => void } | null>(null);
  // Fill every empty field we safely can, on all rows that are not added yet.
  const autoFillAll = () => {
    let n = 0;
    setRows((prev) =>
      prev.map((r) => {
        if (r.status !== 'ready' && r.status !== 'error') return r;
        const next = withDefaults(r);
        n += (next.auto?.length || 0) - (r.auto?.length || 0);
        return next;
      }),
    );
    setTimeout(() => toast.success(n ? `Filled ${n} empty field${n === 1 ? '' : 's'}. They're marked "auto"; check them.` : 'Nothing left to auto-fill. Job titles and experience need a person.'), 0);
  };
  const fileInput = useRef<HTMLInputElement>(null);
  const csvInput = useRef<HTMLInputElement>(null);
  const slotsLeft = Math.max(0, data.team.candidateLimit - data.totals.candidates);

  const patch = (key: string, change: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const patchLogin = (key: string, site: Site, change: Partial<SiteLogin>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, logins: { ...r.logins, [site]: { ...r.logins[site], ...change } } } : r)));

  const readFiles = async (files: File[]) => {
    const cvs = files.filter((f) => !/\.csv$/i.test(f.name));
    const csvs = files.filter((f) => /\.csv$/i.test(f.name));
    for (const csv of csvs) await importCsv(csv);
    if (!cvs.length) return;
    const picked = cvs.slice(0, MAX_FILES);
    const fresh: Row[] = picked.map((file) => ({
      key: newKey(), file, source: 'cv', status: 'reading', message: 'Reading CV…', ...EMPTY, consent: consentAll, logins: emptyLogins(), open: false, linkPassword: '',
    }));
    setRows((prev) => [...prev, ...fresh]);
    // Two at a time: fast enough for 150 CVs without flooding the server.
    let next = 0;
    const worker = async () => {
      while (next < fresh.length) {
        const row = fresh[next++];
        try {
          const fd = new FormData();
          fd.append('resume', row.file!);
          const { profile } = await teamApi<{ profile: Profile }>('/api/team/candidates/parse-resume', { method: 'POST', body: fd });
          setRows((prev) => prev.map((r) => (r.key === row.key ? withDefaults({ ...r, ...profile, status: 'ready', message: '' }) : r)));
        } catch (e) {
          patch(row.key, { status: 'ready', message: e instanceof Error ? `${e.message} Fill the details in by hand.` : 'Could not read this CV.' });
        }
      }
    };
    await Promise.all([worker(), worker()]);
  };

  const importCsv = async (file: File) => {
    let table: string[][];
    try {
      table = parseCsv(await file.text());
    } catch {
      toast.error(`Could not read ${file.name}. Save it as CSV (comma separated) and try again.`);
      return;
    }
    if (table.length < 2) {
      toast.error(`${file.name} has no candidate rows. Use the sample file as a template.`);
      return;
    }
    // Let the agency match their columns to ours (guessed; remembered for the same headers).
    const headers = table[0].map((h) => h.trim());
    const initial = rememberedMapping(headers) || guessMapping(headers, MAP_FIELDS);
    const mapping = await new Promise<Mapping | null>((resolve) => setMapper({ fileName: file.name, table, initial, resolve }));
    setMapper(null);
    if (!mapping) return;
    const mappedCols = new Set(Object.values(mapping).map((v) => v.col).filter((c) => c >= 0));
    // Values we filled (same-for-everyone or guessed) are marked "auto" on the row so the agency checks them.
    let guessedKeys: string[] = [];
    const value = (r: string[], key: string) => {
      const m = mapping[key];
      if (!m) return '';
      const cellValue = m.col >= 0 ? (r[m.col] || '').trim() : '';
      if (cellValue) return cellValue;
      if (m.fill.trim()) return m.fill.trim();
      if (m.guess) {
        const g = guessCell(r, key, mappedCols) || GUESS_FALLBACK[key] || '';
        if (g) guessedKeys.push(key);
        return g;
      }
      return '';
    };
    const body = table.slice(1, MAX_CSV_ROWS + 1).filter((r) => r.some((c) => c.trim()));
    const fresh: Row[] = body.map((r) => {
      const logins = emptyLogins();
      for (const { site } of SITES) logins[site] = { username: value(r, `${site}_username`), password: value(r, `${site}_password`) };
      const consentCell = value(r, 'consent').toLowerCase();
      guessedKeys = [];
      const row: Row = {
        key: newKey(),
        file: null,
        source: 'csv' as const,
        status: 'ready' as RowStatus,
        message: '',
        name: value(r, 'name').replace(/\s+/g, ' '),
        email: value(r, 'email').toLowerCase(),
        phone: value(r, 'phone'),
        targetRoles: value(r, 'targetRoles').replace(/\s*;\s*/g, ', '),
        city: '',
        experienceYears: (value(r, 'experienceYears').match(/\d+(?:\.\d+)?/) || [/fresher/i.test(value(r, 'experienceYears')) ? '0' : ''])[0],
        noticePeriod: value(r, 'noticePeriod'),
        currentCtc: value(r, 'currentCtc'),
        expectedCtc: value(r, 'expectedCtc'),
        workMode: value(r, 'workMode'),
        preferredCities: value(r, 'preferredCities').replace(/\s*;\s*/g, ', '),
        consent: mapping.consent && (mapping.consent.col >= 0 || mapping.consent.fill) ? YES.has(consentCell) : consentAll,
        logins,
        open: false,
        linkPassword: '',
      };
      return withDefaults({ ...row, auto: [...guessedKeys] });
    });
    setRows((prev) => [...prev, ...fresh]);
    toast.success(`${fresh.length} row${fresh.length === 1 ? '' : 's'} imported from ${file.name}${table.length - 1 > MAX_CSV_ROWS ? ` (first ${MAX_CSV_ROWS})` : ''}`);
  };

  const addEmptyRow = () =>
    setRows((prev) => [...prev, { key: newKey(), file: null, source: 'manual', status: 'ready', message: '', ...EMPTY, consent: consentAll, logins: emptyLogins(), open: true, linkPassword: '' }]);

  const toggleConsentAll = (value: boolean) => {
    setConsentAll(value);
    setRows((prev) => prev.map((r) => (r.status === 'added' ? r : { ...r, consent: value })));
  };

  const pending = rows.filter((r) => r.status === 'ready' || r.status === 'error');
  const valid = pending.filter((r) => !missing(r).length);

  const addAll = async () => {
    if (!valid.length) return;
    if (valid.length > slotsLeft) {
      toast.error(`Your plan has room for ${slotsLeft} more candidate${slotsLeft === 1 ? '' : 's'}. Remove some rows or contact us to raise the limit.`);
      return;
    }
    setBusy(true);
    let added = 0;
    let existing = 0;
    let errors = 0;
    const existingRows: typeof valid = [];
    const startedAt = Date.now();
    setProgress({ done: 0, total: valid.length, added: 0, existing: 0, errors: 0, startedAt });
    const sheetRows = valid.filter((r) => !r.file);
    for (let i = 0; i < sheetRows.length; i += 100) {
      const batch = sheetRows.slice(i, i + 100);
      batch.forEach((r) => patch(r.key, { status: 'adding', message: 'Adding…' }));
      try {
        const { results } = await teamApi<{ results: Array<{ key: string; ok: boolean; code?: string; message?: string; loginsFailed?: string[] }> }>('/api/team/candidates/bulk-add', {
          method: 'POST',
          body: JSON.stringify({
            candidates: batch.map((r) => ({
              key: r.key,
              name: r.name.trim(),
              email: r.email.trim(),
              phone: r.phone.trim(),
              targetRoles: r.targetRoles.trim(),
              experienceYears: r.experienceYears.trim(),
              preferredCities: r.preferredCities.trim(),
              noticePeriod: r.noticePeriod.trim(),
              currentCtc: r.currentCtc.trim(),
              expectedCtc: r.expectedCtc.trim(),
              workMode: r.workMode.trim(),
              city: r.city.trim(),
              consent: r.consent,
              logins: r.logins,
            })),
          }),
        });
        for (const res of results) {
          if (res.ok) {
            added += 1;
            const failed = (res.loginsFailed || []).map((s) => SITES.find((x) => x.site === s)?.label || s);
            patch(res.key, { status: 'added', logins: emptyLogins(), message: failed.length ? `Added. ${failed.join(', ')} login not saved: add it on the candidate page.` : 'Added' });
          } else if (res.code === 'EMAIL_EXISTS') {
            const row = batch.find((r) => r.key === res.key);
            if (row) existingRows.push(row);
          } else {
            errors += 1;
            patch(res.key, { status: 'error', message: res.message || 'Could not add' });
          }
        }
      } catch (e) {
        errors += batch.length;
        batch.forEach((r) => patch(r.key, { status: 'error', message: e instanceof Error ? e.message : 'Could not add' }));
      }
      const waiting = batch.filter((r) => existingRows.includes(r)).length;
      setProgress((p) => (p ? { ...p, done: p.done + batch.length - waiting, added, existing, errors } : p));
    }
    for (const row of valid.filter((r) => r.file)) {
      patch(row.key, { status: 'adding', message: 'Adding…' });
      const fd = new FormData();
      for (const k of ['name', 'email', 'phone', 'targetRoles', 'city', 'experienceYears', 'noticePeriod', 'currentCtc', 'expectedCtc', 'workMode', 'preferredCities'] as const) fd.append(k, row[k].trim());
      fd.append('consent', row.consent ? 'true' : 'false');
      if (row.file) fd.append('resume', row.file);
      try {
        const { candidate } = await teamApi<{ candidate: { id: string } }>('/api/team/candidates', { method: 'POST', body: fd });
        added += 1;
        const failed = await saveRowLogins(candidate.id, row);
        patch(row.key, {
          status: 'added',
          // Passwords are cleared from the page once saved.
          logins: emptyLogins(),
          message: failed.length ? `Added. ${failed.join(', ')} login not saved: add it on the candidate page.` : 'Added',
        });
      } catch (e) {
        // The email already has an account: offer to link it with that account's password (not changed).
        if (e instanceof ApiError && e.code === 'EMAIL_EXISTS') {
          existingRows.push(row);
        } else {
          errors += 1;
          patch(row.key, { status: 'error', message: e instanceof Error ? e.message : 'Could not add' });
        }
      }
      if (!existingRows.includes(row)) setProgress((p) => (p ? { ...p, done: p.done + 1, added, existing, errors } : p));
    }
    // People who already have an account join the team straight away (no extra step, no email), 10 per request
    // so the bar keeps moving.
    existingRows.forEach((r) => patch(r.key, { status: 'adding', message: 'Adding existing account…' }));
    for (let i = 0; i < existingRows.length; i += 10) {
      const chunk = existingRows.slice(i, i + 10);
      const left = existingRows.length - i;
      setProgress((p) => (p ? { ...p, existingLeft: left } : p));
      try {
        const { results } = await teamApi<{ results: Array<{ email: string; ok: boolean; candidateId?: string; message?: string }> }>('/api/team/candidates/add-existing', {
          method: 'POST',
          body: JSON.stringify({
            emails: chunk.map((r) => r.email.trim()),
            confirmed: true,
            details: Object.fromEntries(
              chunk.map((r) => [
                r.email.trim().toLowerCase(),
                {
                  targetRoles: r.targetRoles.trim(),
                  experienceYears: r.experienceYears.trim(),
                  city: r.city.trim(),
                  preferredCities: r.preferredCities.trim(),
                  noticePeriod: r.noticePeriod.trim(),
                  currentCtc: r.currentCtc.trim(),
                  expectedCtc: r.expectedCtc.trim(),
                  workMode: r.workMode.trim(),
                },
              ]),
            ),
          }),
        });
        for (const r of chunk) {
          const res = results.find((x) => x.email === r.email.trim().toLowerCase());
          if (res?.ok && res.candidateId) {
            added += 1;
            existing += 1;
            const failed = await saveRowLogins(res.candidateId, r);
            patch(r.key, { status: 'added', logins: emptyLogins(), message: failed.length ? `Added. ${failed.join(', ')} login not saved.` : 'Added (existing account)' });
          } else {
            errors += 1;
            patch(r.key, { status: 'error', message: res?.message || 'Could not add' });
          }
        }
      } catch (e) {
        errors += chunk.length;
        chunk.forEach((r) => patch(r.key, { status: 'error', message: e instanceof Error ? e.message : 'Could not add' }));
      }
      setProgress((p) => (p ? { ...p, done: p.done + chunk.length, added, existing, errors } : p));
    }
    setBusy(false);
    setProgress(null);
    // Back to the start: added rows go away; rows with a problem stay so they can be fixed.
    setRows((prev) => prev.filter((r) => r.status !== 'added'));
    setSummary({ added, existing, errors, seconds: Math.round((Date.now() - startedAt) / 1000) });
    void reload();
  };

  // Link every existing-account row that has a password typed in (one after another).
  const [linkingAll, setLinkingAll] = useState(false);
  const [confirmExisting, setConfirmExisting] = useState(false);
  // Existing accounts straight into the team: the agency confirms they asked for it; each person is emailed with a
  // one-click Leave link (server: addExistingDirect). Their job site logins from the sheet are saved too.
  const addExistingNow = async () => {
    const todo = rows.filter((r) => r.status === 'exists');
    if (!todo.length || !confirmExisting) return;
    setLinkingAll(true);
    try {
      const { results } = await teamApi<{ results: Array<{ email: string; ok: boolean; candidateId?: string; message?: string }> }>('/api/team/candidates/add-existing', {
        method: 'POST',
        body: JSON.stringify({ emails: todo.map((r) => r.email.trim()), confirmed: true }),
      });
      let n = 0;
      for (const r of todo) {
        const res = results.find((x) => x.email === r.email.trim().toLowerCase());
        if (res?.ok && res.candidateId) {
          n += 1;
          const failed = await saveRowLogins(res.candidateId, r);
          patch(r.key, { status: 'added', logins: emptyLogins(), message: failed.length ? `Added. ${failed.join(', ')} login not saved.` : 'Added (existing account)' });
        } else patch(r.key, { status: 'error', message: res?.message || 'Could not add' });
      }
      await reload();
      toast.success(`${n} existing account${n === 1 ? '' : 's'} added to your team.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not add them');
    } finally {
      setLinkingAll(false);
    }
  };
  // Join request to every existing-account row that hasn't had one yet (one after another).
  const requestAll = async () => {
    const todo = rows.filter((r) => r.status === 'exists' && !r.request);
    if (!todo.length) return;
    setLinkingAll(true);
    for (const r of todo) await requestRow(r);
    setLinkingAll(false);
  };
  const linkAll = async () => {
    const ready = rows.filter((r) => r.status === 'exists' && r.linkPassword);
    if (!ready.length) return;
    setLinkingAll(true);
    for (const r of ready) await linkRow(r);
    setLinkingAll(false);
  };

  // Site logins, one call per site; a failure here keeps the candidate (only that login is missing).
  const saveRowLogins = async (candidateId: string, row: Row) => {
    const failed: string[] = [];
    for (const { site, label } of SITES) {
      const l = row.logins[site];
      if (!l.username.trim() || !l.password) continue;
      try {
        await teamApi(`/api/team/candidates/${candidateId}/logins`, {
          method: 'POST',
          body: JSON.stringify({ action: 'save', site, username: l.username.trim(), password: l.password }),
        });
      } catch {
        failed.push(label);
      }
    }
    return failed;
  };

  // Existing account, no password: email (and WhatsApp) a join request; they accept from their own account.
  const requestRow = async (row: Row) => {
    patch(row.key, { request: { url: '', message: '', whatsappUrl: null, emailed: false, sending: true } });
    try {
      const r = await teamApi<{ url: string; message: string; whatsappUrl: string | null; emailed: boolean }>('/api/team/candidates/request', {
        method: 'POST',
        body: JSON.stringify({ email: row.email.trim(), name: row.name.trim(), phone: row.phone.trim() }),
      });
      patch(row.key, { request: { ...r, sending: false } });
      toast.success(r.emailed ? `Join request emailed to ${row.email}` : 'Join request ready: copy the link or send it on WhatsApp');
    } catch (e) {
      patch(row.key, { request: undefined });
      toast.error(e instanceof Error ? e.message : 'Could not send the request');
    }
  };

  const linkRow = async (row: Row) => {
    if (!row.linkPassword) {
      patch(row.key, { message: "Enter the candidate's AutoApply CV password." });
      return;
    }
    patch(row.key, { status: 'linking', message: 'Checking the password…' });
    try {
      const { candidate } = await teamApi<{ candidate: { id: string } }>('/api/team/candidates/link', {
        method: 'POST',
        body: JSON.stringify({
          email: row.email.trim(),
          password: row.linkPassword,
          targetRoles: row.targetRoles.trim(),
          city: row.city.trim(),
          experienceYears: row.experienceYears.trim(),
          consent: row.consent,
        }),
      });
      const failed = await saveRowLogins(candidate.id, row);
      patch(row.key, {
        status: 'added',
        linkPassword: '',
        logins: emptyLogins(),
        message: failed.length ? `Linked. ${failed.join(', ')} login not saved: add it on the candidate page.` : 'Linked, password not changed',
      });
      await reload();
      toast.success(`${row.name || row.email} linked to your team`);
    } catch (e) {
      patch(row.key, { status: 'exists', linkPassword: '', message: e instanceof Error ? e.message : 'Could not link' });
    }
  };

  // One drop zone, CSV only. The file goes to the column matcher.
  const uploadCards = (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        setShowUpload(false);
        const files = Array.from(e.dataTransfer.files);
        const csv = files.find((f) => /\.csv$/i.test(f.name) || f.type === 'text/csv');
        if (csv) void importCsv(csv);
        else if (files.length) toast.error('Drop a CSV file (save your sheet as CSV first).');
      }}
      className="rounded-2xl border-2 border-dashed border-emerald-700/30 bg-white px-6 py-8 text-center space-y-4"
    >
      <UploadCloud className="w-10 h-10 mx-auto text-emerald-700" />
      <div>
        <div className="font-semibold text-gray-900">Drop a CSV file here, or choose one</div>
        <div className="mt-1 text-sm text-gray-500">One row per candidate, from Excel or Google Sheets. Naukri, LinkedIn and Indeed logins are optional.</div>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          onClick={() => {
            setShowUpload(false);
            csvInput.current?.click();
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          <FileSpreadsheet className="w-4 h-4" /> Choose CSV
        </button>
        <button
          onClick={() => {
            setShowUpload(false);
            addEmptyRow();
          }}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          Add one without a CV
        </button>
      </div>
      <button onClick={downloadSample} className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline">
        <Download className="w-3.5 h-3.5" /> Download the sample CSV
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {summary && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={() => setSummary(null)}>
          <div role="dialog" aria-modal="true" aria-label="Candidates added" className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <span className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${summary.added ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
              {summary.added ? <CheckCircle2 className="h-8 w-8" /> : <XCircle className="h-8 w-8" />}
            </span>
            <h2 className="mt-3 text-xl font-extrabold text-gray-900">
              {summary.added ? `${summary.added} candidate${summary.added === 1 ? '' : 's'} added` : 'No candidates added'}
            </h2>
            <div className="mt-3 space-y-1 text-sm text-gray-600">
              {summary.existing ? <div>{summary.existing} of them already had an account and joined your team.</div> : null}
              {summary.errors ? <div className="font-semibold text-rose-700">{summary.errors} row{summary.errors === 1 ? '' : 's'} had a problem and {summary.errors === 1 ? 'is' : 'are'} still on the page to fix.</div> : null}
              <div className="text-xs text-gray-400">Took {summary.seconds < 60 ? `${summary.seconds} sec` : `${Math.round(summary.seconds / 60)} min`}</div>
            </div>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              {summary.added > 0 && !embedded && (
                <button onClick={() => navigate('/team/candidates')} className="flex-1 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800">
                  View candidates
                </button>
              )}
              <button onClick={() => setSummary(null)} className="flex-1 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                {summary.errors ? 'Fix the rest' : 'Add more'}
              </button>
            </div>
          </div>
        </div>
      )}
      {mapper && (
        <CsvMapper
          fileName={mapper.fileName}
          table={mapper.table}
          fields={MAP_FIELDS}
          initial={mapper.initial}
          onApply={(m) => mapper.resolve(m)}
          onCancel={() => mapper.resolve(null)}
        />
      )}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          {!embedded && <h1 className="text-2xl font-extrabold text-gray-900">Add candidates</h1>}
          <p className="text-gray-600 text-sm max-w-2xl">
            Upload CVs (PDF or DOCX, up to 5 MB each) or a spreadsheet. Check the rows, then add them. Room left in your plan:{' '}
            <span className="font-semibold tabular-nums">{slotsLeft}</span> of {data.team.candidateLimit}.
          </p>
        </div>
      </div>

      {!data.team.active ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          Your team plan is not active, so you can't add candidates. Renew it below.
        </div>
      ) : slotsLeft === 0 ? (
        <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="text-sm font-semibold text-amber-900">
            {isFreePlan(data.team)
              ? 'The free agency plan has room for 3 candidates. Upgrade to add more.'
              : `Your plan is full (${data.team.candidateLimit} candidates). Switch to a bigger plan to add more.`}
          </div>
          <TeamUpgrade />
        </div>
      ) : (
        <>
          {rows.length === 0 ? (
            uploadCards
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-3">
              <span className="text-sm text-gray-600">
                <b className="text-gray-900">{rows.length}</b> row{rows.length === 1 ? '' : 's'} below. Check them, then add.
              </span>
              <button
                onClick={() => setShowUpload(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-700/30 bg-white px-3.5 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
              >
                <UploadCloud className="h-4 w-4" /> Add more (CVs or spreadsheet)
              </button>
            </div>
          )}
          {showUpload && rows.length > 0 && (
            <div className="dashboard-compact fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 backdrop-blur-sm p-3 sm:p-8" onClick={() => setShowUpload(false)}>
              <div role="dialog" aria-modal="true" aria-label="Add more candidates" className="w-full max-w-2xl rounded-2xl bg-[#F5F7F4] p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-gray-900">Add more candidates</h2>
                  <button onClick={() => setShowUpload(false)} aria-label="Close" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-200">
                    <XCircle className="h-5 w-5" />
                  </button>
                </div>
                {uploadCards}
              </div>
            </div>
          )}
          <input
            id="team-cv-files"
            ref={fileInput}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.rtf,application/pdf,application/msword,application/rtf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => {
              void readFiles(Array.from(e.target.files || []));
              e.target.value = '';
            }}
          />
          <input
            id="team-csv-file"
            ref={csvInput}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importCsv(f);
              e.target.value = '';
            }}
          />
        </>
      )}

      {progress && (
        <div className="sticky top-16 z-20 rounded-2xl border border-emerald-200 bg-white px-4 py-3 shadow-lg shadow-emerald-900/5">
          {(() => {
            const pct = Math.round((progress.done / Math.max(1, progress.total)) * 100);
            const finished = progress.done >= progress.total;
            const elapsed = Date.now() - progress.startedAt;
            const perItem = progress.done ? elapsed / progress.done : 0;
            const leftMs = perItem * (progress.total - progress.done);
            const left = !progress.done ? 'working out time left…' : leftMs < 60000 ? `about ${Math.max(1, Math.round(leftMs / 1000))} sec left` : `about ${Math.round(leftMs / 60000)} min left`;
            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="inline-flex items-center gap-2 font-bold text-gray-900">
                    {finished ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />}
                    {finished ? `Done: ${progress.total} processed` : progress.existingLeft ? `Adding existing accounts now: ${progress.existingLeft} left (${progress.done + 1} of ${progress.total})` : `Adding ${progress.done + 1} of ${progress.total}`}
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-gray-600">{finished ? `took ${Math.max(1, Math.round(elapsed / 1000))} sec` : left}</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] font-semibold tabular-nums">
                  <span className="text-emerald-700">{progress.added} added</span>
                  {progress.existing ? <span className="text-sky-700">{progress.existing} already have an account</span> : null}
                  {progress.errors ? <span className="text-rose-700">{progress.errors} with problems</span> : null}
                  <span className="text-gray-500">{pct}%</span>
                </div>
              </>
            );
          })()}
        </div>
      )}
      {rows.length > 0 && (
        <div className="space-y-4">
          {pending.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-start gap-2 text-sm text-gray-700 max-w-xl">
              <input
                id="team-consent-all"
                type="checkbox"
                checked={consentAll}
                onChange={(e) => toggleConsentAll(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-emerald-700"
              />
              <span>These candidates have agreed that my agency applies for jobs on their behalf.</span>
            </label>
            <button
              onClick={autoFillAll}
              disabled={busy}
              title="Fill empty notice period, work mode, cities and CTC with safe defaults (marked auto)"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-violet-300 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" /> Auto-fill empty fields
            </button>
            <button
              onClick={() => void addAll()}
              disabled={busy || !valid.length}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? (progress?.existingLeft ? 'Adding existing accounts…' : 'Adding…') : `Add ${valid.length} candidate${valid.length === 1 ? '' : 's'}`}
            </button>
          </div>
          )}


          <div className="overflow-x-auto rounded-2xl border border-gray-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <table className="text-sm min-w-full">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70 text-left text-[11px] uppercase tracking-wider text-gray-500">
                  <th className="pl-4 pr-2 py-3 font-semibold">Candidate</th>
                  {COLUMNS.map((c) => (
                    <th key={c.key} className="px-2 py-3 font-semibold">
                      {c.label}
                      {REQUIRED.includes(c.key) ? <span className="text-rose-400"> *</span> : null}
                    </th>
                  ))}
                  <th className="px-2 py-3 font-semibold">Job logins</th>
                  <th className="px-2 py-3 text-center font-semibold">Consent</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-2 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const locked = r.status === 'added' || r.status === 'adding' || r.status === 'reading' || r.status === 'linking' || r.status === 'exists';
                  const gaps = missing(r);
                  const half = halfLogins(r);
                  const n = loginCount(r);
                  return (
                    <Fragment key={r.key}>
                      <tr className={`align-middle transition-colors ${r.open ? '' : 'border-b border-gray-100 last:border-0'} ${r.status === 'added' ? 'bg-emerald-50/40' : 'hover:bg-gray-50/60'}`}>
                        <td className="pl-4 pr-2 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${r.status === 'added' ? 'bg-emerald-100 text-emerald-800' : 'bg-violet-100 text-violet-800'}`}>
                              {(r.name || r.email || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
                            </span>
                            <span
                              title={r.file?.name}
                              className="inline-flex max-w-[120px] items-center gap-1 truncate rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-600"
                            >
                              {r.source === 'cv' ? 'CV' : r.source === 'csv' ? 'Sheet' : 'Typed'}
                            </span>
                          </div>
                        </td>
                        {COLUMNS.map((c) => (
                          <td key={c.key} className="px-2 py-3">
                            {r.status === 'added' ? (
                              <span className={`block ${c.width} truncate text-sm ${c.key === 'name' ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>{r[c.key] || '-'}</span>
                            ) : (
                            <div className="relative">
                            <input
                              id={`${r.key}-${c.key}`}
                              title={r.auto?.includes(c.key) ? 'Filled by AutoApply CV. Check it and change it if needed.' : undefined}
                              aria-label={`${c.label} for ${r.name || r.file?.name || 'new candidate'}`}
                              value={r[c.key]}
                              placeholder={c.placeholder}
                              disabled={locked}
                              onChange={(e) => patch(r.key, { [c.key]: e.target.value, auto: (r.auto || []).filter((k) => k !== c.key) } as Partial<Row>)}
                              className={`${c.width} rounded-lg border bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 transition focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100 disabled:bg-gray-50 disabled:text-gray-500 ${
                                REQUIRED.includes(c.key) && !r[c.key].trim() && r.status !== 'reading'
                                  ? 'border-amber-300 bg-amber-50/40'
                                  : r.auto?.includes(c.key)
                                    ? 'border-violet-300 bg-violet-50/50 text-violet-900'
                                    : 'border-gray-200'
                              }`}
                            />
                            {r.auto?.includes(c.key) ? (
                              <span className="pointer-events-none absolute -top-2 right-1.5 rounded bg-violet-600 px-1 text-[9px] font-bold uppercase leading-4 text-white">auto</span>
                            ) : null}
                            </div>
                            )}
                          </td>
                        ))}
                        <td className="px-2 py-3">
                          <button
                            onClick={() => patch(r.key, { open: !r.open })}
                            disabled={r.status === 'added'}
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                              half.length ? 'border-amber-400 text-amber-800' : n ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-gray-300 text-gray-600'
                            }`}
                          >
                            <KeyRound className="h-3.5 w-3.5" /> {n ? `${n} of 3` : 'Add'}
                            {r.open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </button>
                        </td>
                        <td className="px-2 py-3 text-center">
                          {locked ? (
                            r.consent ? <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" aria-label="Consent given" /> : <span className="text-xs text-gray-400">No</span>
                          ) : (
                            <Checkbox label={`Consent for ${r.name || 'this candidate'}`} checked={r.consent} onChange={(on) => patch(r.key, { consent: on })} />
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs w-56">
                          {r.status === 'exists' ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-800 ring-1 ring-sky-200">
                              <UserCheck className="h-3.5 w-3.5" /> Existing account
                            </span>
                          ) : r.status === 'reading' || r.status === 'adding' || r.status === 'linking' ? (
                            <span className="inline-flex items-center gap-1 text-gray-600">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" /> {r.message}
                            </span>
                          ) : r.status === 'added' ? (
                            <span className={`inline-flex items-start gap-1.5 rounded-full px-2.5 py-1 font-semibold ring-1 ${r.message === 'Added' || r.message.startsWith('Linked, ') ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}`}>
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" /> {r.message}
                            </span>
                          ) : r.status === 'error' ? (
                            <span className="inline-flex items-start gap-1.5 rounded-xl bg-rose-50 px-2.5 py-1 text-rose-800 ring-1 ring-rose-200">
                              <XCircle className="w-3.5 h-3.5 shrink-0 mt-px" /> {r.message}
                            </span>
                          ) : gaps.length ? (
                            <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 ring-1 ring-amber-200">Missing {gaps.map((k) => COLUMNS.find((c) => c.key === k)?.label.toLowerCase() || k).join(', ')}{r.message ? `. ${r.message}` : ''}</span>
                          ) : half.length ? (
                            <span className="inline-flex rounded-xl bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-amber-200">{half.join(', ')} login needs both email and password</span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-700">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {r.message || 'Ready'}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          {r.status !== 'added' && r.status !== 'adding' && r.status !== 'linking' && (
                            <button
                              onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                              className="rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                              aria-label="Remove row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                      {r.open && r.status !== 'added' && (
                        <tr className="border-b border-gray-100 bg-emerald-50/40">
                          <td />
                          <td colSpan={COLUMNS.length + 4} className="px-2 pb-4 pt-1">
                            {/* Pinned to the visible part of the table, so all three sites show however far the table is scrolled. */}
                            <div className="sticky left-2 w-[calc(100vw-3rem)] max-w-5xl lg:w-[calc(100vw-22rem)]">
                            <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-xs">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
                                  <KeyRound className="h-4 w-4" />
                                </span>
                                <div>
                                  <div className="text-sm font-bold text-gray-900">Job site logins for {r.name || 'this candidate'}</div>
                                  <div className="text-[11px] text-gray-500">Optional. Each site has its own password, stored encrypted. The extension logs in with them.</div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setShowPw((v) => !v)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                              >
                                {showPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {showPw ? 'Hide' : 'Show'} passwords
                              </button>
                            </div>
                            <div className="grid gap-3 md:grid-cols-3">
                              {SITES.map(({ site, label }) => {
                                const l = r.logins[site];
                                const done = Boolean(l.username.trim() && l.password);
                                const halfDone = Boolean(l.username.trim()) !== Boolean(l.password);
                                return (
                                  <div
                                    key={site}
                                    className={`space-y-2 rounded-xl border p-3 transition ${done ? 'border-emerald-300 bg-emerald-50/40' : halfDone ? 'border-amber-300 bg-amber-50/30' : 'border-gray-200 bg-gray-50/40'}`}
                                  >
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        <img src={`/brand/${site}.png`} alt="" width={24} height={24} className="h-6 w-6 rounded-md object-contain" />
                                        <span className="text-sm font-bold text-gray-900">{label}</span>
                                      </div>
                                      {done ? (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                          <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                                        </span>
                                      ) : halfDone ? (
                                        <span className="text-[11px] font-semibold text-amber-700">Needs both</span>
                                      ) : (
                                        <span className="text-[11px] text-gray-400">Not added</span>
                                      )}
                                    </div>
                                    <div className="relative">
                                      <Mail className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                                      <input
                                        id={`${r.key}-${site}-user`}
                                        aria-label={`${label} email or username`}
                                        value={l.username}
                                        disabled={locked}
                                        autoComplete="off"
                                        placeholder="Email or username"
                                        onChange={(e) => patchLogin(r.key, site, { username: e.target.value })}
                                        className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-8 pr-2.5 text-sm placeholder:text-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100 disabled:bg-gray-50"
                                      />
                                    </div>
                                    <div className="relative">
                                      <Lock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                                      <input
                                        id={`${r.key}-${site}-password`}
                                        aria-label={`${label} password`}
                                        type={showPw ? 'text' : 'password'}
                                        value={l.password}
                                        disabled={locked}
                                        autoComplete="new-password"
                                        placeholder="Password"
                                        onChange={(e) => patchLogin(r.key, site, { password: e.target.value })}
                                        className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-8 pr-2.5 text-sm placeholder:text-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100 disabled:bg-gray-50"
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                            </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.some((r) => r.status === 'added') && (
            <Link to="/team/candidates" className="inline-block text-sm font-semibold text-emerald-800 hover:underline">
              See all candidates
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
