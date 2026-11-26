import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, CheckCircle2, FileText, FolderOpen, Loader2, Play, RotateCcw, UserSearch, XCircle } from 'lucide-react';
import { attachCvTo, canRetry, clearCvUpload, cvCounts, isCvFile, retryFailed, startCvUpload, timeLeft, useCvUpload, type CvItem } from './cvBulk';
import { useTeam } from './teamApi';

// Team > Upload CVs: drop many CVs; each is matched to a candidate in the background (email, phone, then a clear
// name fit) and attached right away. This page shows the mapping: who each CV went to and how, and lets the agency
// pick the person for CVs that could not be placed (or move one to someone else).

type Tab = 'all' | 'todo' | 'check' | 'attached';

export default function TeamCvs() {
  const { data, reload } = useTeam();
  const { items, running, startedAt } = useCvUpload();
  const input = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<Tab>('all');
  // The folder the agency picked, before pressing Start: CVs we can read, and files we will skip.
  const [folder, setFolder] = useState<{ name: string; cvs: File[]; skipped: File[]; big: File[] } | null>(null);
  const c = cvCounts(items);
  const pct = Math.round((c.done / Math.max(1, c.total)) * 100);

  const pickFolder = (files: File[]) => {
    if (!files.length) return;
    const rel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const ok = files.filter(isCvFile);
    setFolder({
      name: rel.split('/')[0] || 'Folder',
      cvs: ok.filter((f) => f.size <= 5 * 1024 * 1024),
      big: ok.filter((f) => f.size > 5 * 1024 * 1024),
      skipped: files.filter((f) => !isCvFile(f) && !/^\.|^desktop\.ini$|^thumbs\.db$|^~\$/i.test(f.name)),
    });
  };
  const start = () => {
    if (!folder?.cvs.length) return;
    startCvUpload(folder.cvs, () => void reload());
    setFolder(null);
  };

  const people = useMemo(
    () => [...data.candidates].sort((a, b) => Number(a.hasResume) - Number(b.hasResume) || a.name.localeCompare(b.name)),
    [data.candidates],
  );
  const shown = items.filter((i) =>
    tab === 'todo' ? i.state === 'unmatched' || i.state === 'error' : tab === 'check' ? i.state === 'attached' && /name|picked/.test(i.matchedBy || '') : tab === 'attached' ? i.state === 'attached' : true,
  );

  const TABS: Array<{ key: Tab; label: string; n: number }> = [
    { key: 'all', label: 'All', n: c.total },
    { key: 'todo', label: 'Need a person / failed', n: c.unmatched + c.error },
    { key: 'check', label: 'Matched by name', n: c.byName },
    { key: 'attached', label: 'Attached', n: c.attached },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">Upload CVs</h1>
          <p className="max-w-2xl text-sm text-gray-600">
            Choose a folder of CVs. Each one is matched to the right candidate by the email or phone in it, or by the file name, and attached
            straight away. It keeps going while you use other pages.
          </p>
        </div>
        {!running && items.length > 0 && (
          <button onClick={clearCvUpload} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            Clear list
          </button>
        )}
      </div>

      {!running && (
        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <div className="rounded-2xl border border-emerald-900/10 bg-white p-5">
            <div className="flex items-center gap-2 text-base font-bold text-gray-900">
              <FolderOpen className="h-5 w-5 text-emerald-700" /> Choose the folder with your CVs
            </div>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-gray-600">
              <li>Put all the CVs in one folder on your computer.</li>
              <li>
                Name each file after the candidate, with the same name as in your candidate list (for example{' '}
                <b className="text-gray-800">Akula Sravan Kumar.pdf</b>). Most CVs are matched by the email or phone inside them; the file name is used when
                a CV has neither.
              </li>
              <li>Choose the folder, check the count, then press Start. You can use other pages while it runs.</li>
            </ol>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-gray-500">Supported:</span>
              {['PDF', 'DOCX', 'DOC', 'RTF'].map((t) => (
                <span key={t} className="rounded-md bg-emerald-50 px-2 py-0.5 font-bold text-emerald-800 ring-1 ring-inset ring-emerald-200">
                  {t}
                </span>
              ))}
              <span className="text-gray-500">· up to 5 MB each · a scanned photo of a CV can&apos;t be read</span>
            </div>
            <p className="mt-3 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-900 ring-1 ring-inset ring-violet-200">
              Each CV file is saved to AutoApply CV&apos;s company storage (Google Drive), one per candidate. Uploading a newer CV replaces the
              old one. We use it to optimize the candidate&apos;s job site profile, for example uploading the latest CV to Naukri.
            </p>
            <button
              onClick={() => input.current?.click()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
            >
              <FolderOpen className="h-4 w-4" /> {folder ? 'Choose a different folder' : 'Choose folder'}
            </button>
            <input
              ref={input}
              type="file"
              multiple
              // Folder picker: the browser asks for a folder and hands over every file in it (and its sub-folders).
              {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                e.target.value = '';
                pickFolder(files);
              }}
            />
          </div>

          <div className={`rounded-2xl border p-5 ${folder ? 'border-emerald-300 bg-emerald-50/60' : 'border-dashed border-gray-300 bg-white/60'}`}>
            {!folder ? (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center text-sm text-gray-500">
                <FolderOpen className="mb-2 h-9 w-9 text-gray-300" />
                No folder chosen yet.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-gray-900">
                  <FolderOpen className="h-4 w-4 text-emerald-700" /> {folder.name}
                </div>
                <div className="text-3xl font-extrabold tabular-nums text-emerald-800">
                  {folder.cvs.length} <span className="text-base font-semibold text-gray-600">CV{folder.cvs.length === 1 ? '' : 's'} ready</span>
                </div>
                {(folder.skipped.length > 0 || folder.big.length > 0) && (
                  <div className="space-y-1 rounded-lg bg-white p-2.5 text-xs text-gray-600">
                    {folder.big.length > 0 && (
                      <div className="text-amber-800">
                        {folder.big.length} over 5 MB, skipped: {folder.big.slice(0, 3).map((f) => f.name).join(', ')}
                        {folder.big.length > 3 ? '…' : ''}
                      </div>
                    )}
                    {folder.skipped.length > 0 && (
                      <div>
                        {folder.skipped.length} other file{folder.skipped.length === 1 ? '' : 's'} skipped (not PDF or Word):{' '}
                        {folder.skipped.slice(0, 3).map((f) => f.name).join(', ')}
                        {folder.skipped.length > 3 ? '…' : ''}
                      </div>
                    )}
                  </div>
                )}
                <button
                  onClick={start}
                  disabled={!folder.cvs.length}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Play className="h-4 w-4" /> Start: match and attach {folder.cvs.length} CV{folder.cvs.length === 1 ? '' : 's'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-center gap-2 font-bold text-gray-900">
              {running ? <Loader2 className="h-4 w-4 animate-spin text-emerald-700" /> : <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
              {running ? `Reading CVs: ${c.done} of ${c.total}` : `Done: ${c.total} CVs`}
            </span>
            {running && <span className="text-xs text-gray-500">{timeLeft(startedAt, c.done, c.total)}</span>}
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 text-xs font-semibold">
            <span className="text-emerald-700">{c.attached} attached</span>
            {c.byName ? <span className="text-sky-700">{c.byName} by name (worth a look)</span> : null}
            {c.unmatched ? <span className="text-amber-700">{c.unmatched} need a person</span> : null}
            {c.error ? <span className="text-rose-700">{c.error} failed</span> : null}
          </div>
          {items.some(canRetry) && (
            <button
              onClick={() => retryFailed()}
              className="mt-3 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry {items.filter(canRetry).length} failed
            </button>
          )}
        </div>
      )}

      {items.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="flex flex-wrap gap-1 border-b border-gray-100 p-2">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === t.key ? 'bg-emerald-700 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                {t.label} <span className="tabular-nums opacity-80">{t.n}</span>
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-[11px] uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">CV file</th>
                  <th className="px-4 py-2.5 font-semibold">Candidate</th>
                  <th className="px-4 py-2.5 font-semibold">Matched by</th>
                  <th className="px-4 py-2.5 font-semibold">Pick / change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shown.map((i) => (
                  <CvRow key={i.key} item={i} people={people} />
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-500">
                      Nothing here.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function CvRow({ item, people }: { item: CvItem; people: Array<{ id: string; name: string; email: string; hasResume: boolean }> }) {
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const suggested = item.suggestions || [];
  const attach = async () => {
    if (!pick) return;
    setBusy(true);
    await attachCvTo(item.key, pick);
    setBusy(false);
    setPick('');
  };
  const how =
    item.matchedBy === 'email'
      ? 'Email in CV'
      : item.matchedBy === 'phone'
        ? 'Phone in CV'
        : item.matchedBy === 'file name'
          ? 'File name'
          : item.matchedBy === 'name in CV'
            ? 'Name in CV'
            : item.matchedBy === 'picked'
              ? 'Picked by you'
              : '';
  return (
    <tr className={item.state === 'unmatched' || item.state === 'error' ? 'bg-amber-50/40' : ''}>
      <td className="max-w-[240px] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-gray-400" />
          <span className="truncate font-medium text-gray-900" title={item.file.name}>
            {item.file.name}
          </span>
        </div>
      </td>
      <td className="px-4 py-2.5">
        {item.state === 'waiting' && <span className="text-xs text-gray-400">Waiting…</span>}
        {item.state === 'working' && (
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading…
          </span>
        )}
        {item.state === 'attached' && (
          <div>
            <Link to={`/team/candidates/${item.candidateId}`} className="font-semibold text-gray-900 hover:text-emerald-700 hover:underline">
              {item.name}
            </Link>
            <div className="text-[11px] text-gray-500">
              {item.onboarded ? 'Onboarding done' : item.missing?.length ? `Still missing: ${item.missing.join(', ')}` : 'CV saved'}
              {item.replaced ? ' · replaced the old CV' : ''}
            </div>
          </div>
        )}
        {item.state === 'unmatched' && (
          <div className="flex items-start gap-1.5 text-xs text-amber-800">
            <UserSearch className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              No match{[...(item.emails || []), ...(item.phones || [])].length ? ` for ${[...(item.emails || []), ...(item.phones || [])].slice(0, 2).join(' / ')}` : ''}. Pick the person.
            </span>
          </div>
        )}
        {item.state === 'error' && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-rose-700">
            <span className="inline-flex items-start gap-1.5">
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {item.message}
            </span>
            {canRetry(item) && (
              <button
                onClick={() => retryFailed(item.key)}
                className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2 py-0.5 font-semibold text-rose-700 hover:bg-rose-50"
              >
                <RotateCcw className="h-3 w-3" /> Retry
              </button>
            )}
          </div>
        )}
      </td>
      <td className="px-4 py-2.5">
        {how && (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              /name/.test(item.matchedBy || '') ? 'bg-sky-50 text-sky-800' : 'bg-emerald-50 text-emerald-800'
            }`}
          >
            {/name/.test(item.matchedBy || '') && <AlertTriangle className="h-3 w-3" />}
            {how}
          </span>
        )}
      </td>
      <td className="px-4 py-2.5">
        {(item.state === 'attached' || item.state === 'unmatched' || item.state === 'error') && (
          <div className="flex items-center gap-2">
            <select
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              aria-label={`Candidate for ${item.file.name}`}
              className="w-52 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs"
            >
              <option value="">{item.state === 'attached' ? 'Move to someone else…' : 'Choose candidate…'}</option>
              {suggested.length > 0 && (
                <optgroup label="Similar name">
                  {suggested.map((s) => (
                    <option key={`s-${s.id}`} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="All candidates (no CV first)">
                {people
                  .filter((p) => p.id !== item.candidateId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.hasResume ? '' : '· no CV'}
                    </option>
                  ))}
              </optgroup>
            </select>
            <button
              onClick={() => void attach()}
              disabled={!pick || busy}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {item.state === 'attached' ? 'Move' : 'Attach'}
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}
