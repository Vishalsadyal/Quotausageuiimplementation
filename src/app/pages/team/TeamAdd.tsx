import { Fragment, useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { CheckCircle2, ChevronDown, ChevronUp, Download, Eye, EyeOff, FileCheck2, FileSpreadsheet, FileUp, KeyRound, Link2, Loader2, Lock, Mail, ShieldCheck, Sparkles, Trash2, UploadCloud, UserCheck, XCircle } from 'lucide-react';
import { Checkbox } from './CandidateTable';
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
type Profile = { name: string; email: string; phone: string; targetRoles: string; city: string; experienceYears: string };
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
  /** Join request sent instead of a password (existing accounts). */
  request?: { url: string; message: string; whatsappUrl: string | null; emailed: boolean; sending?: boolean };
};

const EMPTY: Profile = { name: '', email: '', phone: '', targetRoles: '', city: '', experienceYears: '' };
const emptyLogins = (): Record<Site, SiteLogin> => ({ naukri: { username: '', password: '' }, linkedin: { username: '', password: '' }, indeed: { username: '', password: '' } });
const REQUIRED: Array<keyof Profile> = ['name', 'email', 'phone'];
const COLUMNS: Array<{ key: keyof Profile; label: string; width: string; placeholder?: string }> = [
  { key: 'name', label: 'Name', width: 'w-48', placeholder: 'Full name' },
  { key: 'email', label: 'Email', width: 'w-64', placeholder: 'name@example.com' },
  { key: 'phone', label: 'WhatsApp', width: 'w-40', placeholder: '98765 43210' },
  // Target roles, city and experience are asked in the candidate's own onboarding (values read from a CV or an
  // older CSV are still sent along as a head start, but not asked here).
];
const MAX_FILES = 200;
const MAX_CSV_ROWS = 1000;

// The sample file: header + two example rows. Site columns are optional; leave them empty to add logins later.
const CSV_HEADERS = [
  'name', 'email', 'whatsapp', 'consent',
  'naukri_username', 'naukri_password', 'linkedin_username', 'linkedin_password', 'indeed_username', 'indeed_password',
];
const CSV_EXAMPLES = [
  ['Rahul Sharma', 'rahul.sharma@example.com', '9876543210', 'yes', 'rahul.sharma@example.com', 'NaukriPass123', 'rahul.sharma@example.com', 'LinkedInPass123', 'rahul.sharma@example.com', 'IndeedPass123'],
  ['Priya Verma', 'priya.verma@example.com', '9123456780', 'yes', '9123456780', 'NaukriPass456', '', '', '', ''],
];

const missing = (r: Row) => REQUIRED.filter((k) => !r[k].trim());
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
          patch(row.key, { ...profile, status: 'ready', message: '' });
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
    const header = table[0].map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'));
    const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
    const idx = {
      name: col('name', 'full_name', 'candidate_name'),
      email: col('email', 'email_id'),
      phone: col('whatsapp', 'phone', 'mobile', 'whatsapp_number', 'phone_number'),
      targetRoles: col('target_roles', 'roles', 'target_role', 'job_titles'),
      city: col('city', 'location'),
      experienceYears: col('experience_years', 'experience', 'exp', 'years_of_experience'),
      consent: col('consent', 'agreed'),
    };
    if (idx.name < 0 || idx.email < 0) {
      toast.error(`${file.name} needs at least "name" and "email" columns. Download the sample to see the format.`);
      return;
    }
    const get = (r: string[], i: number) => (i >= 0 ? (r[i] || '').trim() : '');
    const body = table.slice(1, MAX_CSV_ROWS + 1);
    const fresh: Row[] = body.map((r) => {
      const logins = emptyLogins();
      for (const { site } of SITES) {
        logins[site] = { username: get(r, col(`${site}_username`, `${site}_email`, `${site}_user`)), password: get(r, col(`${site}_password`, `${site}_pass`)) };
      }
      const consentCell = get(r, idx.consent).toLowerCase();
      return {
        key: newKey(),
        file: null,
        source: 'csv',
        status: 'ready',
        message: '',
        name: get(r, idx.name),
        email: get(r, idx.email).toLowerCase(),
        phone: get(r, idx.phone),
        targetRoles: get(r, idx.targetRoles).replace(/\s*;\s*/g, ', '),
        city: get(r, idx.city),
        experienceYears: get(r, idx.experienceYears).replace(/[^\d.]/g, ''),
        consent: idx.consent >= 0 ? YES.has(consentCell) : consentAll,
        logins,
        open: false,
        linkPassword: '',
      };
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
    for (const row of valid) {
      patch(row.key, { status: 'adding', message: 'Adding…' });
      const fd = new FormData();
      for (const k of ['name', 'email', 'phone', 'targetRoles', 'city', 'experienceYears'] as const) fd.append(k, row[k].trim());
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
          existing += 1;
          patch(row.key, { status: 'exists', message: '', linkPassword: '', open: false });
        } else {
          patch(row.key, { status: 'error', message: e instanceof Error ? e.message : 'Could not add' });
        }
      }
    }
    setBusy(false);
    await reload();
    // New people are added; people who already have an account wait below for their password.
    if (existing) {
      toast.info(
        `${added ? `${added} added. ` : ''}${existing} already ${existing === 1 ? 'has an account' : 'have accounts'}: enter ${existing === 1 ? 'their password' : 'each password'} below to link ${existing === 1 ? 'it' : 'them'}.`,
      );
      window.setTimeout(() => document.getElementById('existing-accounts')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
    } else if (added) toast.success(`${added} candidate${added === 1 ? '' : 's'} added`);
  };

  // Link every existing-account row that has a password typed in (one after another).
  const [linkingAll, setLinkingAll] = useState(false);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          {!embedded && <h1 className="text-2xl font-extrabold text-gray-900">Add candidates</h1>}
          <p className="text-gray-600 text-sm max-w-2xl">
            Upload CVs (PDF or DOCX, up to 5 MB each) or a spreadsheet. Check the rows, then add them. Room left in your plan:{' '}
            <span className="font-semibold tabular-nums">{slotsLeft}</span> of {data.team.candidateLimit}.
          </p>
        </div>
        <button
          onClick={downloadSample}
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-emerald-700/30 bg-white px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 md:self-auto"
        >
          <Download className="w-4 h-4" /> Download sample CSV
        </button>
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
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void readFiles(Array.from(e.dataTransfer.files));
            }}
            className="rounded-2xl border-2 border-dashed border-emerald-700/30 bg-white px-6 py-8 text-center space-y-3"
          >
            <UploadCloud className="w-10 h-10 mx-auto text-emerald-700" />
            <div className="font-semibold text-gray-900">Drop CVs here, or choose files</div>
            <div className="text-sm text-gray-500">Up to {MAX_FILES} CVs at once. We read name, email, phone, roles, city and experience.</div>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={() => fileInput.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <FileUp className="w-4 h-4" /> Choose CVs
              </button>
              <button onClick={addEmptyRow} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                Add one without a CV
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-900/10 bg-white px-6 py-6 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-gray-900">
              <FileSpreadsheet className="w-5 h-5 text-emerald-700" /> Import a spreadsheet
            </div>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-600">
              <li>Download the sample CSV.</li>
              <li>Fill one row per candidate in Excel or Google Sheets. Naukri, LinkedIn and Indeed logins are optional.</li>
              <li>Save as CSV and import it here.</li>
            </ol>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => csvInput.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#13201B] px-4 py-2 text-sm font-semibold text-white hover:bg-black"
              >
                <FileSpreadsheet className="w-4 h-4" /> Import CSV
              </button>
              <button onClick={downloadSample} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                <Download className="w-4 h-4" /> Sample
              </button>
            </div>
          </div>
          <input
            id="team-cv-files"
            ref={fileInput}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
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
        </div>
      )}

      {rows.length > 0 && (
        <div className="space-y-4">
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
              onClick={() => void addAll()}
              disabled={busy || !valid.length}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Add {valid.length} candidate{valid.length === 1 ? '' : 's'}
            </button>
          </div>

          {rows.some((r) => r.status === 'exists') && (
            <div id="existing-accounts" className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-sky-900">
                <span className="font-bold">
                  {rows.filter((r) => r.status === 'exists').length} {rows.filter((r) => r.status === 'exists').length === 1 ? 'person already has' : 'people already have'} an AutoApply CV account.
                </span>{' '}
                Everyone else was added. Type each one's AutoApply CV password in their row below to link them to your team (it's only checked, never changed), or skip them.
              </div>
              <button
                onClick={() => void linkAll()}
                disabled={linkingAll || !rows.some((r) => r.status === 'exists' && r.linkPassword)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {linkingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                Link {rows.filter((r) => r.status === 'exists' && r.linkPassword).length || ''} with passwords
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
                      {c.label} <span className="text-rose-400">*</span>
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
                            <input
                              id={`${r.key}-${c.key}`}
                              aria-label={`${c.label} for ${r.name || r.file?.name || 'new candidate'}`}
                              value={r[c.key]}
                              placeholder={c.placeholder}
                              disabled={locked}
                              onChange={(e) => patch(r.key, { [c.key]: e.target.value } as Partial<Row>)}
                              className={`${c.width} rounded-lg border bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 transition focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100 disabled:bg-gray-50 disabled:text-gray-500 ${
                                REQUIRED.includes(c.key) && !r[c.key].trim() && r.status !== 'reading' ? 'border-amber-300 bg-amber-50/40' : 'border-gray-200'
                              }`}
                            />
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
                            <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 ring-1 ring-amber-200">Missing {gaps.join(', ')}{r.message ? `. ${r.message}` : ''}</span>
                          ) : half.length ? (
                            <span className="inline-flex rounded-xl bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-amber-200">{half.join(', ')} login needs both email and password</span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-700">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {r.message || 'Ready to add'}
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
                      {(r.status === 'exists' || r.status === 'linking') && (
                        <tr className="border-b border-gray-100">
                          <td />
                          <td colSpan={COLUMNS.length + 4} className="px-2 pb-5 pt-1">
                            <div className="sticky left-2 w-[calc(100vw-3rem)] max-w-3xl overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-[0_8px_24px_-12px_rgba(14,116,144,0.35)] lg:w-[calc(100vw-22rem)]">
                              <div className="flex items-start gap-4 bg-gradient-to-r from-sky-50 to-white p-4 sm:p-5">
                                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-600 text-white shadow-sm">
                                  <UserCheck className="h-5 w-5" />
                                </span>
                                <div className="min-w-0 space-y-1">
                                  <div className="text-[15px] font-bold text-gray-900">{r.name || 'This person'} already has an AutoApply CV account</div>
                                  <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-sky-800 ring-1 ring-sky-200">
                                    <Mail className="h-3 w-3 shrink-0" />
                                    <span className="truncate">{r.email}</span>
                                  </div>
                                  <p className="pt-1 text-sm text-gray-600">Link their account to your team. Enter their AutoApply CV password once to confirm.</p>
                                </div>
                              </div>

                              <div className="space-y-3 border-t border-sky-100 p-4 sm:p-5">
                                <label htmlFor={`${r.key}-link-password`} className="text-xs font-semibold text-gray-700">
                                  {r.name ? `${r.name.split(' ')[0]}'s` : 'Their'} AutoApply CV password
                                </label>
                                <div className="flex flex-col gap-2 sm:flex-row">
                                  <div className="relative flex-1 sm:max-w-sm">
                                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                                    <input
                                      id={`${r.key}-link-password`}
                                      type={showLinkPw ? 'text' : 'password'}
                                      autoComplete="off"
                                      value={r.linkPassword}
                                      disabled={r.status === 'linking'}
                                      placeholder="Enter password"
                                      onChange={(e) => patch(r.key, { linkPassword: e.target.value, message: '' })}
                                      onKeyDown={(e) => e.key === 'Enter' && void linkRow(r)}
                                      className={`w-full rounded-xl border bg-white py-2.5 pl-9 pr-10 text-sm focus:outline-none focus:ring-4 disabled:bg-gray-50 ${
                                        r.message && r.status === 'exists'
                                          ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                                          : 'border-gray-300 focus:border-sky-500 focus:ring-sky-100'
                                      }`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowLinkPw((v) => !v)}
                                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:text-gray-700"
                                      aria-label={showLinkPw ? 'Hide password' : 'Show password'}
                                    >
                                      {showLinkPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                  </div>
                                  <button
                                    onClick={() => void linkRow(r)}
                                    disabled={r.status === 'linking' || !r.linkPassword}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50"
                                  >
                                    {r.status === 'linking' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                                    {r.status === 'linking' ? 'Checking…' : 'Link account'}
                                  </button>
                                  <button
                                    onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                                    disabled={r.status === 'linking'}
                                    className="rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                                  >
                                    Skip
                                  </button>
                                </div>
                                {r.message && r.status === 'exists' ? (
                                  <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200">
                                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {r.message}
                                  </div>
                                ) : null}
                                <ul className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 text-xs text-gray-600">
                                  <li className="inline-flex items-center gap-1.5">
                                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Password is only checked, never changed or saved
                                  </li>
                                  <li className="inline-flex items-center gap-1.5">
                                    <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" /> Resume and settings stay as they are
                                  </li>
                                  <li className="inline-flex items-center gap-1.5">
                                    <Sparkles className="h-3.5 w-3.5 text-emerald-600" /> Gets Pro while in your team
                                  </li>
                                </ul>

                                {/* No password? Ask them to allow it from their own account. */}
                                <div className="flex items-center gap-3 pt-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                                  <span className="h-px flex-1 bg-gray-200" /> or, without their password <span className="h-px flex-1 bg-gray-200" />
                                </div>
                                {r.request && !r.request.sending ? (
                                  <div className="space-y-2 rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
                                    <div className="flex items-start gap-2 text-sm font-semibold text-emerald-900">
                                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                      {r.request.emailed ? `Join request emailed to ${r.email}.` : 'Join request ready.'} They log in to their own account and tap Allow; they then show up in your candidates.
                                    </div>
                                    <div className="flex flex-wrap gap-2 pl-6">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          void navigator.clipboard.writeText(r.request!.url).then(
                                            () => toast.success('Link copied'),
                                            () => toast.error('Could not copy'),
                                          );
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 ring-1 ring-gray-200 hover:bg-gray-50"
                                      >
                                        <Link2 className="h-3.5 w-3.5" /> Copy link
                                      </button>
                                      {r.request.whatsappUrl && (
                                        <a
                                          href={r.request.whatsappUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-95"
                                        >
                                          Send on WhatsApp
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-white"
                                      >
                                        Done
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                    <p className="text-sm text-gray-600">Email {r.name ? r.name.split(' ')[0] : 'them'} a join request. They allow it from their own account, no password shared.</p>
                                    <button
                                      type="button"
                                      onClick={() => void requestRow(r)}
                                      disabled={r.request?.sending || r.status === 'linking'}
                                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-white px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                                    >
                                      {r.request?.sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Send join request
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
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
