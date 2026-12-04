import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { Eye, FileText, Loader2, X } from "lucide-react";
import { isRoleTitle, resumeUrl } from "src/lib/resume-version";

// Which resume goes with a message to a recruiter. Asked once before the first message, then remembered:
// "auto" = the version matching each recruiter's job, "role:<title>" = always that one, "general", "none".

export type ResumeLinkInfo = { url: string; enabled: boolean } | null;
type Choice = "" | "auto" | "general" | "none" | `role:${string}`;

export function useHrResume(userId: string, link: ResumeLinkInfo | undefined, allRoles: string[]) {
  const key = `cp:hrResume:${userId}`;
  const [choice, setChoice] = useState<Choice>("");
  const [base, setBase] = useState("");
  // What to do once a resume is chosen (the send the user pressed); null = the dialog is closed.
  const [then, setThen] = useState<{ run: () => void } | null>(null);
  const roles = allRoles.filter(isRoleTitle).slice(0, 6);

  useEffect(() => {
    if (!userId) return;
    try {
      setChoice((window.localStorage.getItem(key) as Choice) || "");
    } catch {
      // storage blocked: asked again on the next visit
    }
  }, [key, userId]);
  useEffect(() => {
    if (link) setBase(link.enabled ? link.url : "");
  }, [link]);

  // A link switched off in Settings (or never made) has to be chosen again, unless no resume is wanted.
  const ready = choice === "none" || (choice !== "" && Boolean(base));
  /** Runs `send` now, or asks for the resume first. */
  const ensure = useCallback((send: () => void) => (ready ? send() : setThen({ run: send })), [ready]);

  /** The link for one recruiter, "" when no resume is sent. */
  const urlFor = useCallback(
    (deliveryId: string, matchedRoles: string[]) => {
      if (!base || choice === "none" || choice === "") return "";
      const role = choice === "auto" ? matchedRoles.find(isRoleTitle) || null : choice.startsWith("role:") ? choice.slice(5) : null;
      return resumeUrl(base, role, deliveryId);
    },
    [base, choice]
  );

  const save = (next: Choice) => {
    setChoice(next);
    try {
      window.localStorage.setItem(key, next);
    } catch {
      // only remembered on this visit
    }
  };
  const label = choice === "auto" ? "Best match" : choice === "general" ? "General" : choice === "none" ? "Not sent" : choice.startsWith("role:") ? choice.slice(5) : "Choose";
  /** On or off for everyone who has the link. Off: choosing a resume again switches it back on. */
  const switchLink = async (enabled: boolean) => {
    const body = await fetch("/api/user/resume-link", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) })
      .then((res) => res.json())
      .catch(() => null);
    if (body?.success) setBase(enabled ? body.data.resumeLink.url : "");
    return body?.success ? "" : body?.message || "Could not save, try again";
  };
  return { switchLink, choice, save, base, setBase, roles, ensure, urlFor, then, close: () => setThen(null), open: () => setThen({ run: () => {} }), label: ready ? label : "Choose" };
}
export type HrResume = ReturnType<typeof useHrResume>;

/** Small button that shows and changes the resume being sent. */
export function ResumeButton({ resume }: { resume: HrResume }) {
  return (
    <button type="button" onClick={resume.open} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">
      <FileText className="h-3.5 w-3.5 text-emerald-600" /> Resume: <span className="max-w-[9rem] truncate font-bold text-gray-900">{resume.label}</span>
    </button>
  );
}

export function ResumeDialog({ resume, suggested }: { resume: HrResume; suggested?: string }) {
  const open = Boolean(resume.then);
  const [pick, setPick] = useState<Choice>("auto");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  // The link is made when the dialog opens, so every version can be previewed.
  const { base, setBase, choice, roles } = resume;
  useEffect(() => {
    if (!open) return;
    setPick(choice || (suggested && roles.includes(suggested) ? `role:${suggested}` : "auto"));
    if (base) return;
    setBusy(true);
    setProblem("");
    fetch("/api/user/resume-link", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: true }) })
      .then((res) => res.json())
      .then((body) => {
        if (body?.success) setBase(body.data.resumeLink.url);
        else {
          setProblem(body?.message || "Could not prepare your resume. Try again.");
          setPick("none");
        }
      })
      .catch(() => setProblem("Could not prepare your resume. Check your connection and try again."))
      .finally(() => setBusy(false));
    // Only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  if (!open) return null;

  const options: Array<{ id: Choice; title: string; note?: string; role?: string | null }> = [
    { id: "auto", title: "Best match for each recruiter", note: roles.length ? `A recruiter hiring for ${roles[0]} gets your ${roles[0]} version.` : "Your resume, led by the role they are hiring for." },
    ...roles.map((r) => ({ id: `role:${r}` as Choice, title: r, role: r })),
    { id: "general", title: "General resume", role: null },
    { id: "none", title: "Send no resume" },
  ];
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/30 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Choose the resume to send">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 px-5 pt-4">
          <div>
            <h2 className="text-base font-bold text-gray-900">Which resume should they get?</h2>
            <p className="mt-0.5 text-xs text-gray-600">Recruiters get a link that opens it as a PDF. You can change this any time.</p>
          </div>
          <button type="button" onClick={resume.close} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        {problem && (
          <p className="mx-5 mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {problem} <Link to="/dashboard/resume" className="font-bold underline">Open ATS Resume</Link>
          </p>
        )}
        <div className="mt-3 space-y-1.5 overflow-y-auto px-5" role="radiogroup" aria-label="Resume version">
          {options.map((o) => {
            const off = o.id !== "none" && !base;
            return (
              <div key={o.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 ${pick === o.id ? "border-emerald-500 bg-emerald-50" : "border-gray-200"} ${off ? "opacity-50" : ""}`}>
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                  <input type="radio" name="hr-resume" checked={pick === o.id} disabled={off} onChange={() => setPick(o.id)} className="accent-emerald-600" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-gray-900">{o.title}</span>
                    {o.note && <span className="block text-[11px] text-gray-600">{o.note}</span>}
                  </span>
                </label>
                {o.role !== undefined && base && (
                  <a href={new URL(resumeUrl(base, o.role)).pathname} target="_blank" rel="noopener" className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-700 hover:underline">
                    <Eye className="h-3.5 w-3.5" /> Preview
                  </a>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex justify-end gap-2 px-5 py-4">
          <button
            type="button"
            disabled={busy || (pick !== "none" && !base)}
            onClick={() => {
              const next = resume.then;
              resume.save(pick);
              resume.close();
              // After this render, so the send uses the resume just chosen.
              window.setTimeout(() => next?.run(), 50);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} {busy ? "Preparing your PDF…" : "Use this resume"}
          </button>
        </div>
      </div>
    </div>
  );
}
