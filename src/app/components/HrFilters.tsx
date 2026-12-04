import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { Ban, Briefcase, Check, ChevronDown, Clock, GraduationCap, Laptop, Mail, MapPin, MessageCircle, Search, Sparkles } from "lucide-react";
import { EMPTY_JOB_FILTER, EXP_BUCKETS, JOB_TYPES, WORK_MODES, type JobFilterState } from "./HrJobDetails";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { OTHER_ROLES, type HrPoolFacets } from "src/lib/hr-job-filters";

// The top of HR Contacts: how many recruiters are hiring for this user, the search, and every filter.

const num = (n: number | undefined) => (n || 0).toLocaleString("en-IN");
const ICON = "h-3.5 w-3.5 shrink-0";

type Option = { value: string; label: string; count?: number };

/** Arrow keys move between the options of an open menu. */
function moveFocus(e: KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("input, [role='option']"));
  const at = items.indexOf(document.activeElement as HTMLElement);
  items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
}

/** A filter pill with its own menu. One choice, or several with `multiple` (then it stays open). */
function FilterMenu({ icon, label, name, any, options, selected, onPick, multiple = false, tone = "emerald", custom }: {
  icon: ReactNode;
  label: string;
  /** On the pill when nothing is chosen. */
  name: string;
  /** The menu's first choice: no filter. */
  any: string;
  options: Option[];
  selected: string[];
  onPick: (value: string) => void;
  multiple?: boolean;
  tone?: "emerald" | "rose";
  /** Offer what was typed when it isn't in the list. */
  custom?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const on = selected.length > 0;
  const colors = tone === "rose" ? "border-rose-300 bg-rose-50 text-rose-700" : "border-emerald-500 bg-emerald-50 text-emerald-800";
  const typed = find.trim().toLowerCase();
  const list = options.filter((o) => o.label.toLowerCase().includes(typed));
  const pick = (value: string) => {
    onPick(value);
    setFind("");
    if (!multiple) setOpen(false);
  };
  const chosenLabel = selected.length > 1 ? `${selected.length} titles hidden` : options.find((o) => o.value === selected[0])?.label || selected[0];
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setFind(""); }}>
      <PopoverTrigger
        aria-label={`${label}: ${on ? chosenLabel : any}`}
        className={`inline-flex h-8 max-w-[12rem] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
          on ? colors : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50 data-[state=open]:border-emerald-400"
        }`}
      >
        {icon}
        <span className="truncate">{on ? (tone === "rose" && selected.length === 1 ? `No ${chosenLabel}` : chosenLabel) : name}</span>
        <ChevronDown className={`${ICON} opacity-60`} />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} onKeyDown={moveFocus} className="w-64 rounded-2xl border-gray-200 bg-white p-1.5 text-gray-800 shadow-xl">
        {(options.length > 8 || custom) && (
          <div className="relative mb-1">
            <Search className={`${ICON} pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400`} />
            <input
              value={find}
              onChange={(e) => setFind(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !typed) return;
                e.preventDefault();
                if (list.length) pick(list[0].value);
                else if (custom) pick(find.trim());
              }}
              maxLength={60}
              placeholder={custom ? "Find or type a word" : `Find a ${label.toLowerCase()}`}
              aria-label={`Find a ${label.toLowerCase()}`}
              className="h-8 w-full rounded-xl bg-gray-100 pl-8.5 pr-3 text-xs outline-none placeholder:text-gray-500 focus:bg-white focus:ring-2 focus:ring-emerald-300"
            />
          </div>
        )}
        <div role="listbox" aria-label={label} aria-multiselectable={multiple || undefined} className="max-h-64 overflow-y-auto overscroll-contain">
          {[...(typed ? [] : [{ value: "", label: any }]), ...list].map((o) => {
            const chosen = o.value ? selected.includes(o.value) : !on;
            return (
              <button
                key={o.value || "any"}
                type="button"
                role="option"
                aria-selected={chosen}
                onClick={() => pick(o.value)}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs outline-none transition-colors hover:bg-gray-100 focus-visible:bg-gray-100 ${
                  chosen ? (tone === "rose" && o.value ? "font-bold text-rose-700" : "font-bold text-emerald-800") : "font-medium text-gray-700"
                }`}
              >
                <Check className={`${ICON} ${chosen ? "" : "invisible"}`} />
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.count !== undefined && <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-gray-600">{num(o.count)}</span>}
              </button>
            );
          })}
          {typed && !list.length && (
            custom ? (
              <button type="button" role="option" aria-selected={false} onClick={() => pick(find.trim())} className="w-full rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50">
                Hide titles with &quot;{find.trim()}&quot;
              </button>
            ) : (
              <p className="px-3 py-3 text-xs text-gray-500">Nothing found.</p>
            )
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function HrFilters({
  roles,
  facets,
  shown,
  role,
  onRole,
  job,
  onJob,
  search = "",
  onSearch,
  exclude = "",
  onExclude,
}: {
  roles: string[];
  facets: HrPoolFacets; // counts over every matching contact in the pool, not only the loaded ones
  shown: number;
  role: string;
  onRole: (role: string) => void;
  job: JobFilterState;
  onJob: (next: JobFilterState) => void;
  search?: string;
  onSearch?: (search: string) => void;
  exclude?: string; // comma-separated
  onExclude?: (exclude: string) => void;
}) {
  const active = Boolean(search.trim() || exclude.trim() || role || job.modes.length || job.types.length || job.exp || job.location);
  const hidden = exclude.split(",").map((t) => t.trim()).filter(Boolean);
  // Roles with no contacts in the pool are left out (the selected one always stays).
  const roleOptions: Option[] = roles.filter((r) => (facets.roles[r] || 0) > 0 || r === role).map((r) => ({ value: r, label: r, count: facets.roles[r] || 0 }));
  if (facets.otherRoles > 0) roleOptions.push({ value: OTHER_ROLES, label: "Other roles", count: facets.otherRoles });
  const titles = facets.titles || [];
  const titleOptions: Option[] = [
    ...hidden.filter((h) => !titles.some(([t]) => t === h)).map((h) => ({ value: h, label: h })),
    ...titles.map(([t, n]) => ({ value: t, label: t, count: n })),
  ];
  return (
    <section aria-label="Find recruiters" className="space-y-2.5 rounded-2xl border border-emerald-200/70 bg-gradient-to-b from-emerald-50/80 to-white px-3.5 py-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs font-medium text-gray-600">
        <p className="text-sm font-bold text-gray-900">
          <span className="text-lg font-extrabold tracking-tight">{num(facets.total)}</span> recruiter{facets.total === 1 ? "" : "s"} hiring for {roles.length ? "your roles" : "you"}
        </p>
        {facets.onWhatsApp > 0 && <span className="inline-flex items-center gap-1"><MessageCircle className={`${ICON} self-center text-emerald-600`} /> {num(facets.onWhatsApp)} on WhatsApp</span>}
        {facets.emails > 0 && <span className="inline-flex items-center gap-1"><Mail className={`${ICON} self-center text-sky-600`} /> {num(facets.emails)} by email</span>}
        {facets.newThisWeek > 0 && <span className="inline-flex items-center gap-1"><Sparkles className={`${ICON} self-center text-amber-500`} /> {num(facets.newThisWeek)} new this week</span>}
        {active && (
          <span className="ml-auto" aria-live="polite">
            <b className="text-gray-900">{num(shown)}</b> on this page match
            <button
              type="button"
              onClick={() => {
                onRole("");
                onJob(EMPTY_JOB_FILTER);
                onSearch?.("");
                onExclude?.("");
              }}
              className="ml-2 text-xs font-bold text-emerald-700 hover:underline"
            >
              Clear
            </button>
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onSearch && (
          <div className="relative min-w-[11rem] flex-1">
            <Search className={`${ICON} pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400`} />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              maxLength={80}
              placeholder="Search company, recruiter or skill"
              aria-label="Search contacts"
              className="h-8 w-full rounded-full border border-gray-200 bg-white pl-8.5 pr-3 text-xs text-gray-900 outline-none transition placeholder:text-gray-500 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        )}
        {roles.length > 0 ? (
          <FilterMenu icon={<Briefcase className={ICON} />} label="Role" name="Role" any="All roles" options={roleOptions} selected={role ? [role] : []} onPick={onRole} />
        ) : (
          <Link to="/dashboard/jobs/linkedin/preferences" className="inline-flex h-8 items-center rounded-full border border-dashed border-emerald-400 px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-50">
            + Add your roles
          </Link>
        )}
        <FilterMenu icon={<MapPin className={ICON} />} label="Location" name="Location" any="Any location" options={facets.locations.map(([place, n]) => ({ value: place, label: place, count: n }))} selected={job.location ? [job.location] : []} onPick={(v) => onJob({ ...job, location: v })} />
        <FilterMenu icon={<GraduationCap className={ICON} />} label="Experience" name="Experience" any="Any experience" options={EXP_BUCKETS.map((b) => ({ value: b.key, label: b.label, count: facets.exp[b.key] || 0 }))} selected={job.exp ? [job.exp] : []} onPick={(v) => onJob({ ...job, exp: v })} />
        <FilterMenu icon={<Laptop className={ICON} />} label="Work mode" name="Work mode" any="Any work mode" options={WORK_MODES.map((m) => ({ value: m.key, label: m.label, count: facets.modes[m.key] || 0 }))} selected={job.modes} onPick={(v) => onJob({ ...job, modes: v ? [v] : [] })} />
        <FilterMenu icon={<Clock className={ICON} />} label="Job type" name="Job type" any="Any job type" options={JOB_TYPES.map((t) => ({ value: t.key, label: t.label, count: facets.types[t.key] || 0 }))} selected={job.types} onPick={(v) => onJob({ ...job, types: v ? [v] : [] })} />
        {onExclude && (
          <FilterMenu
            icon={<Ban className={ICON} />}
            label="Job title"
            name="Hide titles"
            any="Hide nothing"
            tone="rose"
            multiple
            custom
            options={titleOptions}
            selected={hidden}
            onPick={(v) => onExclude(!v ? "" : (hidden.includes(v) ? hidden.filter((h) => h !== v) : [...hidden, v.replace(/,/g, " ")]).join(", ").slice(0, 300))}
          />
        )}
      </div>
    </section>
  );
}
