import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Building2, Calculator, Crown, ImagePlus, Loader2, Palette, Trash2 } from 'lucide-react';
import TeamPlanner from './TeamPlanner';
import { fmtDate, teamApi, useTeam } from './teamApi';
import { initials } from './ui';
import { TeamUpgrade, isFreePlan, planName } from './TeamUpgrade';

// Team > Settings: the team's profile (name, contact, default daily limit) and white label branding shown on its
// candidates' dashboards (name, colour, logo). The plan itself is changed by AutoApply CV (Admin).

const PRESET_COLORS = ['#0E6B57', '#2563EB', '#7C3AED', '#DB2777', '#EA580C', '#0F172A'];

const LOGO_SIZE = 256; // px, square
const LOGO_MAX_BYTES = 150 * 1024; // what the server accepts
const LOGO_INPUT_MAX_BYTES = 10 * 1024 * 1024;

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Any image the browser can show (PNG, JPG, WebP, GIF, SVG...) -> a 256x256 centre-cropped square, as small as
 * possible: WebP, else PNG, else JPEG with falling quality until it is under 150 KB. Drawing on a canvas also
 * turns an SVG into plain pixels (no scripts reach the server).
 */
async function shrinkLogo(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('This file is not an image the browser can read.'));
      el.src = url;
    });
    const w = img.naturalWidth || LOGO_SIZE;
    const h = img.naturalHeight || LOGO_SIZE;
    const side = Math.min(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = LOGO_SIZE;
    canvas.height = LOGO_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not resize the image in this browser.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, LOGO_SIZE, LOGO_SIZE);

    const attempts: Array<[string, number | undefined]> = [
      ['image/webp', 0.9],
      ['image/webp', 0.75],
      ['image/png', undefined],
      ['image/jpeg', 0.9],
      ['image/jpeg', 0.75],
      ['image/jpeg', 0.6],
    ];
    for (const [type, quality] of attempts) {
      const blob = await canvasBlob(canvas, type, quality);
      // Some browsers can't make WebP and silently give PNG: only accept the type asked for.
      if (blob && blob.type === type && blob.size <= LOGO_MAX_BYTES) {
        const ext = type === 'image/webp' ? 'webp' : type === 'image/png' ? 'png' : 'jpg';
        return new File([blob], `logo.${ext}`, { type });
      }
    }
    throw new Error('Could not make this image small enough. Try a simpler logo.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
const DEFAULT_COLOR = '#0E6B57';

function Card({ icon: Icon, title, sub, children }: { icon: typeof Building2; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-start gap-3 border-b border-gray-100 px-5 py-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <div>
          <h2 className="text-base font-bold text-gray-900">{title}</h2>
          <p className="text-sm text-gray-500">{sub}</p>
        </div>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label htmlFor={id} className="block space-y-1">
      <span className="text-xs font-semibold text-gray-700">{label}</span>
      {children}
      {hint && <span className="block text-xs text-gray-500">{hint}</span>}
    </label>
  );
}

const inputClass =
  'w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-4 focus:ring-emerald-600/10';

export default function TeamSettings() {
  const { data, reload } = useTeam();
  // Fields can be missing until the server has the Team settings columns (migration 20261109180000).
  const t = {
    ...data.team,
    name: data.team.name ?? '',
    contactEmail: data.team.contactEmail ?? '',
    contactPhone: data.team.contactPhone ?? '',
    website: data.team.website ?? '',
    whiteLabel: data.team.whiteLabel ?? true,
    brandName: data.team.brandName ?? '',
    brandColor: data.team.brandColor ?? '',
    logoUrl: data.team.logoUrl ?? null,
  };
  const [profile, setProfile] = useState({ name: t.name, contactEmail: t.contactEmail, contactPhone: t.contactPhone, website: t.website, dailyApplyCap: String(t.dailyApplyCap) });
  const [brand, setBrand] = useState({ whiteLabel: t.whiteLabel, brandName: t.brandName, brandColor: t.brandColor || DEFAULT_COLOR });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingBrand, setSavingBrand] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Tabs. Staff (managers, recruiters) only get the planner; profile, brand and plan are the owner's.
  const isOwner = (data.viewer?.role ?? 'owner') === 'owner';
  const tabs = (
    [
      { key: 'profile', label: 'Team profile', hint: 'Name, contact, daily limit', icon: Building2, owner: true },
      { key: 'branding', label: 'White label', hint: 'Your name, colour and logo', icon: Palette, owner: true },
      { key: 'plan', label: 'Plan & billing', hint: 'Upgrade, renew, seats', icon: Crown, owner: true },
      { key: 'planner', label: 'Daily planner', hint: 'Laptop and daily target', icon: Calculator, owner: false },
    ] as const
  ).filter((item) => isOwner || !item.owner);
  type TabKey = (typeof tabs)[number]['key'];
  const TAB_KEY = 'cpTeamSettingsTab';
  const pickTab = (): TabKey => {
    const fromHash = typeof window !== 'undefined' ? window.location.hash.replace('#', '') : '';
    let saved = '';
    try {
      saved = sessionStorage.getItem(TAB_KEY) || '';
    } catch {
      // storage blocked
    }
    const valid = (k: string) => tabs.some((item) => item.key === k);
    return (valid(fromHash) ? fromHash : valid(saved) ? saved : tabs[0].key) as TabKey;
  };
  const [tab, setTab] = useState<TabKey>(pickTab);
  const chooseTab = (next: TabKey) => {
    setTab(next);
    try {
      sessionStorage.setItem(TAB_KEY, next);
    } catch {
      // storage blocked
    }
    window.history.replaceState(null, '', `#${next}`);
  };
  // Links like /team/settings#plan (sidebar Upgrade, banners) switch the tab.
  useEffect(() => {
    const onHash = () => setTab(pickTab());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner]);

  useEffect(() => {
    setProfile({ name: t.name, contactEmail: t.contactEmail, contactPhone: t.contactPhone, website: t.website, dailyApplyCap: String(t.dailyApplyCap) });
    setBrand({ whiteLabel: t.whiteLabel, brandName: t.brandName, brandColor: t.brandColor || DEFAULT_COLOR });
  }, [t.name, t.contactEmail, t.contactPhone, t.website, t.dailyApplyCap, t.whiteLabel, t.brandName, t.brandColor]);

  const profileDirty =
    profile.name !== t.name ||
    profile.contactEmail !== t.contactEmail ||
    profile.contactPhone !== t.contactPhone ||
    profile.website !== t.website ||
    profile.dailyApplyCap !== String(t.dailyApplyCap);
  const brandDirty = brand.whiteLabel !== t.whiteLabel || brand.brandName !== t.brandName || brand.brandColor !== (t.brandColor || DEFAULT_COLOR);

  const save = async (body: Record<string, unknown>, done: string, set: (v: boolean) => void) => {
    set(true);
    try {
      await teamApi('/api/team', { method: 'PATCH', body: JSON.stringify(body) });
      await reload();
      toast.success(done);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      set(false);
    }
  };

  const saveProfile = () => {
    const cap = Number(profile.dailyApplyCap);
    if (!profile.name.trim()) return toast.error('Enter the team name');
    if (!Number.isInteger(cap) || cap < 1 || cap > 50) return toast.error('Daily applications must be between 1 and 50');
    void save(
      { name: profile.name.trim(), contactEmail: profile.contactEmail.trim(), contactPhone: profile.contactPhone.trim(), website: profile.website.trim(), dailyApplyCap: cap },
      'Team profile saved',
      setSavingProfile,
    );
  };

  const saveBrand = () =>
    void save(
      { whiteLabel: brand.whiteLabel, brandName: brand.brandName.trim(), brandColor: brand.brandColor === DEFAULT_COLOR ? '' : brand.brandColor },
      'White label saved',
      setSavingBrand,
    );

  const uploadLogo = async (file: File) => {
    if (file.size > LOGO_INPUT_MAX_BYTES) {
      toast.error('That image is over 10 MB. Choose a smaller file.');
      return;
    }
    setLogoBusy(true);
    try {
      // Resized and compressed here, so any normal logo works.
      const small = await shrinkLogo(file);
      const fd = new FormData();
      fd.append('logo', small);
      await teamApi('/api/team/logo', { method: 'POST', body: fd });
      await reload();
      toast.success('Logo saved');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save the logo');
    } finally {
      setLogoBusy(false);
    }
  };

  const removeLogo = () => void save({ removeLogo: true }, 'Logo removed', setLogoBusy);

  const shownName = (brand.brandName || '').trim() || profile.name || t.name;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-900">Settings</h1>
        <p className="text-sm text-gray-600">{isOwner ? 'Your team profile, brand, plan and daily planning.' : 'Plan your day and see what your laptop can handle.'}</p>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto rounded-2xl border border-gray-200/80 bg-white p-1.5 lg:w-56 lg:shrink-0 lg:flex-col">
          {tabs.map((item) => (
            <button
              key={item.key}
              onClick={() => chooseTab(item.key)}
              aria-current={tab === item.key ? 'page' : undefined}
              className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                tab === item.key ? 'bg-emerald-50 text-emerald-800' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              <item.icon className={`h-4 w-4 ${tab === item.key ? 'text-emerald-700' : 'text-gray-400'}`} />
              <span className="flex flex-col">
                {item.label}
                <span className="hidden text-[11px] font-normal text-gray-500 lg:block">{item.hint}</span>
              </span>
            </button>
          ))}
        </nav>

        <div className="min-w-0 flex-1">
          {tab === 'profile' && (
            <Card icon={Building2} title="Team profile" sub="Your agency's details and the default daily limit for new candidates.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="set-name" label="Team / agency name">
                <input id="set-name" className={inputClass} value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} />
              </Field>
              <Field id="set-cap" label="Applications per candidate per day" hint="Used when a candidate has no limit of their own (1–50).">
                <input id="set-cap" type="number" min={1} max={50} className={inputClass} value={profile.dailyApplyCap} onChange={(e) => setProfile((p) => ({ ...p, dailyApplyCap: e.target.value }))} />
              </Field>
              <Field id="set-email" label="Contact email">
                <input id="set-email" type="email" placeholder="hello@agency.com" className={inputClass} value={profile.contactEmail} onChange={(e) => setProfile((p) => ({ ...p, contactEmail: e.target.value }))} />
              </Field>
              <Field id="set-phone" label="Contact phone / WhatsApp">
                <input id="set-phone" placeholder="98765 43210" className={inputClass} value={profile.contactPhone} onChange={(e) => setProfile((p) => ({ ...p, contactPhone: e.target.value }))} />
              </Field>
              <div className="sm:col-span-2">
                <Field id="set-web" label="Website">
                  <input id="set-web" placeholder="https://agency.com" className={inputClass} value={profile.website} onChange={(e) => setProfile((p) => ({ ...p, website: e.target.value }))} />
                </Field>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                onClick={saveProfile}
                disabled={!profileDirty || savingProfile}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />} Save profile
              </button>
            </div>
          </Card>
          )}
          {tab === 'branding' && (
            <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
              <Card icon={Palette} title="White label" sub="Show your brand instead of AutoApply CV on your candidates' dashboards.">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 rounded-xl bg-gray-50 px-4 py-3">
                <div>
                  <div className="text-sm font-semibold text-gray-900">Use my brand</div>
                  <div className="text-xs text-gray-500">Off: candidates see AutoApply CV, still with “Team Pro” from your team.</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={brand.whiteLabel}
                  aria-label="Use my brand"
                  onClick={() => setBrand((b) => ({ ...b, whiteLabel: !b.whiteLabel }))}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${brand.whiteLabel ? 'bg-emerald-600' : 'bg-gray-300'}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${brand.whiteLabel ? 'left-[22px]' : 'left-0.5'}`} />
                </button>
              </div>

              <fieldset disabled={!brand.whiteLabel} className="space-y-5 disabled:opacity-50">
                <Field id="set-brand" label="Name shown to candidates" hint={`Empty = your team name (${profile.name || t.name}).`}>
                  <input id="set-brand" maxLength={60} placeholder={profile.name || t.name} className={inputClass} value={brand.brandName} onChange={(e) => setBrand((b) => ({ ...b, brandName: e.target.value }))} />
                </Field>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-gray-700">Brand colour</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setBrand((b) => ({ ...b, brandColor: c }))}
                        aria-label={`Colour ${c}`}
                        className={`h-8 w-8 rounded-full ring-offset-2 transition ${brand.brandColor.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-gray-900' : 'hover:scale-110'}`}
                        style={{ background: c }}
                      />
                    ))}
                    <label className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-2 py-1 text-xs text-gray-600">
                      <input
                        id="set-color"
                        type="color"
                        value={brand.brandColor}
                        onChange={(e) => setBrand((b) => ({ ...b, brandColor: e.target.value }))}
                        className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="font-mono uppercase">{brand.brandColor}</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-gray-700">Logo</span>
                  <div className="flex flex-wrap items-center gap-4">
                    {t.logoUrl ? (
                      <img src={t.logoUrl} alt="Team logo" className="h-14 w-14 rounded-2xl border border-gray-200 object-cover" />
                    ) : (
                      <span className="grid h-14 w-14 place-items-center rounded-2xl text-lg font-extrabold text-white" style={{ background: brand.brandColor }}>
                        {initials(shownName)}
                      </span>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        disabled={logoBusy}
                        className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        {logoBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {t.logoUrl ? 'Change logo' : 'Upload logo'}
                      </button>
                      {t.logoUrl && (
                        <button
                          type="button"
                          onClick={removeLogo}
                          disabled={logoBusy}
                          className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" /> Remove
                        </button>
                      )}
                    </div>
                    <input
                      id="set-logo"
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadLogo(f);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>
              </fieldset>

              <div className="flex justify-end">
                <button
                  onClick={saveBrand}
                  disabled={!brandDirty || savingBrand}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
                >
                  {savingBrand && <Loader2 className="h-4 w-4 animate-spin" />} Save white label
                </button>
              </div>
            </div>
          </Card>
              <div>
                {/* Live preview of a candidate's dashboard corner */}
          <section className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <h2 className="text-base font-bold text-gray-900">What candidates see</h2>
            <p className="mb-4 text-sm text-gray-500">Preview of a candidate's dashboard.</p>
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-[#FAFBFC]">
              <div className="flex items-center gap-2.5 border-b border-gray-100 bg-white px-4 py-3">
                {brand.whiteLabel ? (
                  t.logoUrl ? (
                    <img src={t.logoUrl} alt="" className="h-8 w-8 rounded-xl object-cover" />
                  ) : (
                    <span className="grid h-8 w-8 place-items-center rounded-xl text-xs font-extrabold text-white" style={{ background: brand.brandColor }}>
                      {initials(shownName)}
                    </span>
                  )
                ) : (
                  <img src="/logos/android-chrome-192x192.png" alt="" className="h-8 w-8 rounded-xl" />
                )}
                <div className="min-w-0">
                  <div className={`truncate text-sm font-bold ${brand.whiteLabel ? 'text-gray-900' : 'text-gradient'}`}>{brand.whiteLabel ? shownName : 'AutoApply CV'}</div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Dashboard</div>
                </div>
              </div>
              <div className="space-y-2 p-4">
                {['Overview', 'Auto Apply', 'ATS Resume'].map((item, i) => (
                  <div key={item} className={`rounded-lg px-3 py-2 text-xs font-medium ${i === 1 ? 'text-white' : 'text-gray-600'}`} style={i === 1 ? { background: brand.whiteLabel ? brand.brandColor : '#7C3AED' } : undefined}>
                    {item}
                  </div>
                ))}
                <div className="mt-3 rounded-lg border border-gray-200 bg-white p-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Plan</span>
                    <span className="rounded-md border border-emerald-300 bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">Team Pro</span>
                  </div>
                  <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-center text-[10px] font-semibold text-emerald-800">
                    Plan provided by {brand.whiteLabel ? shownName : profile.name || t.name}
                  </div>
                </div>
              </div>
            </div>
            <p className="mt-3 text-xs text-gray-500">The highlighted menu item shows your colour here only; the candidate's menu keeps its usual colours.</p>
          </section>
              </div>
            </div>
          )}
          {tab === 'plan' && (
            <section className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="mb-3 flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-600" />
              <h2 className="text-base font-bold text-gray-900">Your plan</h2>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Plan</dt>
                <dd className="font-semibold text-gray-900">{planName(t)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Candidates</dt>
                <dd className="font-semibold tabular-nums text-gray-900">
                  {data.totals.candidates} of {t.candidateLimit}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Status</dt>
                <dd className={`font-semibold ${t.active ? 'text-emerald-700' : 'text-rose-700'}`}>{t.active ? 'Active' : t.status === 'paused' ? 'Paused' : 'Ended'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">Plan until</dt>
                <dd className="font-semibold text-gray-900">{t.planExpiresAt ? fmtDate(t.planExpiresAt) : 'Free, no end date'}</dd>
              </div>
            </dl>
            <div id="plan" className="mt-4 space-y-2 border-t border-gray-100 pt-4">
              <p className="text-xs text-gray-600">
                {isFreePlan(t)
                  ? 'Free plan: 3 candidates, each with their own 3 free applications a day. Upgrade for more candidates and Team Pro (unlimited applications) for every candidate.'
                  : 'Each payment adds 30 days. Switching size keeps your candidates.'}
              </p>
              <TeamUpgrade />
              <p className="text-[11px] text-gray-400">Over 300 candidates? Write to partners@autoapplycv.in.</p>
            </div>
          </section>
          )}
          {tab === 'planner' && <TeamPlanner embedded />}
        </div>
      </div>
    </div>
  );
}
