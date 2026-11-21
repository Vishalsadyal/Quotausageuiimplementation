import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Copy, Loader2, Sparkles, X } from 'lucide-react';
import { fmtDate, teamApi } from './teamApi';

// Team > Candidate > Naukri profile: the AI writes headline / summary / key skills from the CV; the agency edits and
// saves it; the extension fills it on naukri.com (Optimize profile) and the person clicks Save on Naukri.

type Profile = { headline: string; summary: string; keySkills: string[]; desiredRole: string; preferredLocations: string[]; noticePeriod: string };
const EMPTY: Profile = { headline: '', summary: '', keySkills: [], desiredRole: '', preferredLocations: [], noticePeriod: '' };

export function NaukriProfileCard({ candidateId, hasResume }: { candidateId: string; hasResume: boolean }) {
  const [draft, setDraft] = useState<Profile | null>(null);
  const [form, setForm] = useState<Profile>(EMPTY);
  const [optimizedAt, setOptimizedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState<'' | 'generate' | 'save'>('');
  const [skillInput, setSkillInput] = useState('');
  const url = `/api/team/candidates/${encodeURIComponent(candidateId)}/naukri-profile`;

  const load = useCallback(async () => {
    try {
      const r = await teamApi<{ draft: Profile | null; optimizedAt: string | null }>(url);
      setDraft(r.draft);
      setForm(r.draft || EMPTY);
      setOptimizedAt(r.optimizedAt);
    } catch {
      // the card still lets them generate
    }
  }, [url]);
  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    setBusy('generate');
    try {
      const r = await teamApi<{ draft: Profile }>(url, { method: 'POST', body: JSON.stringify({ action: 'generate' }) });
      setDraft(r.draft);
      setForm(r.draft);
      toast.success('Naukri profile written from the CV. Check it, then save.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not write the profile');
    } finally {
      setBusy('');
    }
  };
  const save = async () => {
    setBusy('save');
    try {
      const r = await teamApi<{ draft: Profile }>(url, { method: 'POST', body: JSON.stringify({ action: 'save', profile: form }) });
      setDraft(r.draft);
      setForm(r.draft);
      toast.success('Saved. Open the candidate on Naukri and click "Optimize profile" in the extension.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy('');
    }
  };
  const addSkill = () => {
    const parts = skillInput.split(',').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    setForm((f) => ({ ...f, keySkills: Array.from(new Set([...f.keySkills, ...parts])).slice(0, 20) }));
    setSkillInput('');
  };
  const changed = JSON.stringify(form) !== JSON.stringify(draft || EMPTY);
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast.success('Copied'), () => toast.error('Could not copy'));

  return (
    <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <img src="/brand/naukri.png" alt="" width={36} height={36} className="h-9 w-9 rounded-lg object-contain" />
          <div>
            <h2 className="text-base font-bold text-gray-900">Naukri profile</h2>
            <p className="text-xs text-gray-500">Headline, summary and key skills recruiters search on, written from the CV.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {optimizedAt ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" /> Filled on Naukri {fmtDate(optimizedAt)}
            </span>
          ) : (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">Not on Naukri yet</span>
          )}
          <button
            onClick={() => void generate()}
            disabled={busy !== '' || !hasResume}
            title={hasResume ? 'Write it with AI from the CV' : 'Upload the CV first'}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50"
          >
            {busy === 'generate' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {draft ? 'Rewrite from CV' : 'Write with AI'}
          </button>
        </div>
      </div>

      {!hasResume && !draft ? <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">Upload the candidate's CV first; the profile is written from it.</p> : null}

      {(draft || changed) && (
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold text-gray-700">
              Resume headline <span className="font-normal text-gray-400">{form.headline.length}/250</span>
            </span>
            <div className="flex gap-2">
              <textarea id="nk-headline" rows={2} maxLength={250} value={form.headline} onChange={(e) => setForm((f) => ({ ...f, headline: e.target.value }))} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-100" />
              <button type="button" onClick={() => copy(form.headline)} className="self-start rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Copy headline">
                <Copy className="h-4 w-4" />
              </button>
            </div>
          </label>
          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-semibold text-gray-700">
              Profile summary <span className="font-normal text-gray-400">{form.summary.length}/1000</span>
            </span>
            <div className="flex gap-2">
              <textarea id="nk-summary" rows={6} maxLength={1000} value={form.summary} onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-100" />
              <button type="button" onClick={() => copy(form.summary)} className="self-start rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Copy summary">
                <Copy className="h-4 w-4" />
              </button>
            </div>
          </label>
          <div>
            <span className="mb-1 block text-xs font-semibold text-gray-700">Key skills ({form.keySkills.length}/20)</span>
            <div className="flex flex-wrap gap-1.5">
              {form.keySkills.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800 ring-1 ring-violet-200">
                  {s}
                  <button type="button" onClick={() => setForm((f) => ({ ...f, keySkills: f.keySkills.filter((x) => x !== s) }))} aria-label={`Remove ${s}`} className="text-violet-400 hover:text-violet-700">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                id="nk-skill"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                onBlur={addSkill}
                placeholder="Add skill…"
                className="min-w-[120px] flex-1 rounded-full border border-dashed border-gray-300 px-3 py-1 text-xs focus:border-violet-400 focus:outline-none"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-700">Desired role</span>
              <input id="nk-role" value={form.desiredRole} onChange={(e) => setForm((f) => ({ ...f, desiredRole: e.target.value }))} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-700">Preferred locations</span>
              <input
                id="nk-locations"
                value={form.preferredLocations.join(', ')}
                onChange={(e) => setForm((f) => ({ ...f, preferredLocations: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }))}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-700">Notice period</span>
              <input id="nk-notice" value={form.noticePeriod} onChange={(e) => setForm((f) => ({ ...f, noticePeriod: e.target.value }))} placeholder="e.g. Immediate" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-3 py-2.5">
            <p className="text-xs text-gray-600">
              Next: <b>Login → Naukri</b> for this candidate, open their Naukri profile and click <b>Optimize profile</b> in the AutoApply CV panel. Check it and press Save on Naukri.
            </p>
            <button
              onClick={() => void save()}
              disabled={busy !== '' || !changed}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy === 'save' && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {changed ? 'Save changes' : 'Saved'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
