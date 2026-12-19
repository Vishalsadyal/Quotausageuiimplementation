import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2, Mail, MessageCircle, Pencil, Send, X } from "lucide-react";
import { Link } from "react-router";
import { toast } from "sonner";
import { CHROME_STORE_URL } from "src/lib/extension-store";
import { fillMyDetails, isStockMessage, recruiterTemplate, type AboutMe } from "src/lib/hr-message";
import { ResumeButton, type HrResume } from "./HrResume";
import { jobsSectionPath } from "../pages/dashboard/jobsSections";

// HR Contacts "Message all": one click sends a WhatsApp or an email to every contact in view. The extension does
// the sending from the user's own WhatsApp Web and Gmail (background.js, "HR Contacts: message many recruiters"),
// one at a time; this component starts it and shows its progress.

export type BulkContact = {
  id: string; // delivery id: the extension sends it back once the message went out
  kind: "phone" | "email";
  value: string;
  name: string;
  company: string;
  jobTitle: string;
  postUrl?: string; // the recruiter's LinkedIn post, for {post_link}
};

type ItemStatus = "waiting" | "sending" | "sent" | "already" | "invalid" | "limit" | "unsure";
type Queue = {
  userId: string;
  status: "running" | "paused" | "stopped" | "done";
  reason: string;
  nextAt: number; // when the next message goes out
  items: Array<BulkContact & { status: ItemStatus; checked?: boolean }>; // checked: looked up in WhatsApp before it is sent again
};
type Counts = { phone: number; email: number };
type Reply = { ok: boolean; error?: string; queue?: Queue | null; sentToday?: Counts; left?: Counts };
type Templates = { wa: string; subject: string; email: string };
type Mode = "both" | "phone" | "email";

const STATUS: Record<ItemStatus, { label: string; tone: string }> = {
  waiting: { label: "Waiting", tone: "text-gray-500" },
  sending: { label: "Sending…", tone: "text-sky-700" },
  sent: { label: "Sent", tone: "text-emerald-700" },
  already: { label: "Skipped: already messaged", tone: "text-gray-500" },
  invalid: { label: "Not sent: not on WhatsApp", tone: "text-red-600" },
  limit: { label: "Not sent: daily limit reached", tone: "text-amber-700" },
  unsure: { label: "Not confirmed: did it go out?", tone: "text-amber-700" },
};

/** Only an email has to be asked about. A WhatsApp chat is looked at before anything is sent to it again. */
const asks = (i: { status: ItemStatus; kind: string }) => i.status === "unsure" && i.kind === "email";
const SAVED_KEY = "cp:hrBulkMessage";
/** After saving on Auto Apply > Messages: drop the copy kept by "Message all", or it would win over the new text. */
export function forgetHrBulkMessage(userId: string) {
  try {
    window.localStorage.removeItem(`${SAVED_KEY}:${userId}`);
  } catch {
    // storage blocked: nothing was kept either
  }
}
// Phones and tablets can't run the extension: there each contact is messaged with its own WhatsApp / Email button.
const onPhone = () => typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

/** Talks to the AutoApply CV extension through the page (dashboard-bridge.js). null = no answer (not installed). */
export function ask(type: string, payload: Record<string, unknown> = {}, timeoutMs = 3000) {
  return new Promise<Record<string, unknown> | null>((resolve) => {
    const requestId = `hrq_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const finish = (reply: Record<string, unknown> | null) => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(reply);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source === window && event.data?.type === `${type}_ACK` && event.data.requestId === requestId) finish(event.data);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    window.addEventListener("message", onMessage);
    window.postMessage({ type, requestId, ...payload }, window.location.origin);
  });
}

/** The resume link goes where {resume_link} is, else on its own line at the end. */
export function withResume(text: string, url: string) {
  if (text.includes("{resume_link}")) return url ? text.replace(/\{resume_link\}/g, url) : text.split("\n").filter((line) => !line.includes("{resume_link}")).join("\n");
  return url ? `${text.trimEnd()}\n\nMy resume: ${url}` : text;
}

/** Fills {name}, {job_title}, {company}, {post_link} (the same words the Messages page uses). */
export function fillTemplate(template: string, c: BulkContact) {
  if (template.includes("{post_link}")) template = fillMyDetails(template, undefined, undefined, c.postUrl || "");
  const generic = !c.name || /^(recruiter|hiring manager)$/i.test(c.name);
  const name = generic ? (/dear \{name\}/i.test(template) ? "Hiring Manager" : "there") : c.name.split(" ")[0];
  return (c.jobTitle ? template : template.replace(/^• Role: \{job_title\}\n/m, ""))
    .replace(/ at \{company\}/g, () => (c.company ? ` at ${c.company}` : ""))
    .replace(/\{company\}/g, () => c.company || "your company")
    .replace(/\{job_title\} (role|position|opening|job)/g, (_, word: string) => `${c.jobTitle || "open"} ${word}`)
    .replace(/\{job_title\}/g, () => c.jobTitle || "your opening")
    .replace(/\{name\}/g, () => name)
    .replace(/\{(phone|email)\}/g, () => c.value);
}

/** The user's own message: the last one used in "Message all", else from Auto Apply > Messages, else `standard`. */
export async function loadHrTemplates(userId: string, standard: string): Promise<Templates> {
  let saved: Partial<Templates> = {};
  try {
    saved = JSON.parse(window.localStorage.getItem(`${SAVED_KEY}:${userId}`) || "{}") || {};
  } catch {
    // storage blocked or broken: use the defaults
  }
  const own = ((await ask("CP_WEB_GET_OUTREACH"))?.settings || {}) as { wa?: { messageTemplate?: string }; email?: { subjectTemplate?: string; messageTemplate?: string } };
  const written = (t?: string) => (t && !isStockMessage(t) ? t : "");
  return {
    wa: written(saved.wa) || written(own.wa?.messageTemplate) || standard,
    subject: saved.subject || own.email?.subjectTemplate || "Application for the {job_title} role",
    email: written(saved.email) || written(own.email?.messageTemplate) || standard,
  };
}

/**
 * Sends ONE email from the user's own Gmail through the extension (the same sender as "Message all").
 * Returns "" when it was handed over, else why not ("no-extension" when the extension didn't answer).
 */
export async function sendOneEmailViaExtension(userId: string, item: BulkContact & { subject: string; text: string }) {
  const reply = (await ask("CP_WEB_HR_QUEUE", { action: "start", userId, items: [item] }, 20000)) as Reply | null;
  if (!reply) return "no-extension";
  if (!reply.ok) return reply.error || "The extension could not send it.";
  window.dispatchEvent(new Event("cp-hr-queue-changed")); // "Message all" shows the progress
  return "";
}

/** Gmail's own compose window with everything filled in: used when the extension isn't there. */
export function gmailComposeUrl(to: string, subject: string, body: string) {
  if (onPhone()) return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function HrBulkSend({
  contacts,
  userId,
  myName,
  about,
  onSent,
  resume,
  resumeFor,
}: {
  resume: HrResume;
  resumeFor: (deliveryId: string) => string; // "" = no resume
  contacts: BulkContact[]; // in view and not messaged yet
  userId: string;
  myName: string;
  about?: AboutMe;
  onSent: (ids: string[]) => void;
}) {
  const [state, setState] = useState<Reply | null>(null); // null: the extension has not answered
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [startedHere, setStartedHere] = useState(false);
  const [text, setText] = useState<Templates | null>(null);
  const [use, setUse] = useState({ phone: true, email: true });
  const [mode, setMode] = useState<Mode>("both"); // WhatsApp only, email only, or both
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => menuRef.current?.contains(e.target as Node) || setMenuOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);
  const onSentRef = useRef(onSent);
  onSentRef.current = onSent;

  const queue = state?.queue?.userId === userId ? state.queue : null;
  const sending = Boolean(queue?.items.some((i) => i.status === "sending"));
  const running = queue?.status === "running" || sending;

  const act = useCallback(
    async (action: string, payload: Record<string, unknown> = {}) => {
      // Starting can wait for a charge or a tab that is opening.
      const reply = (await ask("CP_WEB_HR_QUEUE", { action, userId, ...payload }, action === "status" ? 3000 : 20000)) as Reply | null;
      if (reply && "queue" in reply) {
        setState(reply);
        const mine = reply.queue?.userId === userId ? reply.queue.items : [];
        onSentRef.current(mine.filter((i) => i.status === "sent" || i.status === "already").map((i) => i.id));
      }
      return reply;
    },
    [userId]
  );

  useEffect(() => {
    void act("status");
    // A single contact's Email button started a send: show its progress here.
    const refresh = () => void act("status");
    window.addEventListener("cp-hr-queue-changed", refresh);
    return () => window.removeEventListener("cp-hr-queue-changed", refresh);
  }, [act]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => void act("status"), 2000);
    return () => window.clearInterval(timer);
  }, [running, act]);

  const plan = useMemo(() => {
    const listed = new Set(queue?.items.filter((i) => asks(i) || i.status === "invalid").map((i) => i.id));
    const free = contacts.filter((c) => !listed.has(c.id));
    return { phone: free.filter((c) => c.kind === "phone"), email: free.filter((c) => c.kind === "email") };
  }, [contacts, queue]);
  // Version 3.15.0 reports what was left of 20 instead.
  const sentToday = state?.sentToday?.phone ?? (state?.left ? 20 - state.left.phone : 0);
  const chosen = [...(use.phone ? plan.phone : []), ...(use.email ? plan.email : [])];

  const standard = recruiterTemplate(myName, about);

  const openDialog = async (pick: Mode) => {
    setMenuOpen(false);
    setMode(pick);
    setUse({ phone: pick !== "email", email: pick !== "phone" });
    setBusy(true);
    const reply = await act("status");
    if (!reply || !("queue" in reply)) {
      setBusy(false);
      toast.error("One-click sending needs the AutoApply CV extension, version 3.15 or newer.", {
        action: { label: "Get it", onClick: () => window.open(CHROME_STORE_URL, "_blank", "noopener") },
      });
      return;
    }
    if (!text) setText(await loadHrTemplates(userId, standard));
    setBusy(false);
    setOpen(true);
  };

  const start = async () => {
    if (!text) return;
    setBusy(true);
    try {
      // The standard message isn't saved, so it keeps up with the user's details.
      window.localStorage.setItem(`${SAVED_KEY}:${userId}`, JSON.stringify({ wa: text.wa === standard ? "" : text.wa, subject: text.subject, email: text.email === standard ? "" : text.email }));
    } catch {
      // only a convenience
    }
    // {my_details}: the user's details now; {resume_link}: the resume version for this recruiter (withResume).
    const items = chosen.map((c) => ({
      ...c,
      text: withResume(fillMyDetails(fillTemplate(c.kind === "phone" ? text.wa : text.email, c), about?.details || []), resumeFor(c.id)),
      subject: fillTemplate(text.subject, c),
    }));
    const reply = await act("start", { items });
    setBusy(false);
    if (!reply?.ok) {
      toast.error(reply?.error || "The extension did not answer. Refresh this page and try again.");
      return;
    }
    setStartedHere(true);
    setOpen(false);
  };

  const showProgress = queue && (running || queue.status === "paused" || startedHere || queue.items.some(asks));
  const nextIn = queue?.status === "running" && !sending ? Math.ceil((queue.nextAt - Date.now()) / 1000) : 0;
  const count = (...s: ItemStatus[]) => queue?.items.filter((i) => s.includes(i.status)).length || 0;
  const canSend = plan.phone.length + plan.email.length > 0;
  const field = "w-full rounded-xl border border-gray-200 px-3 py-2 text-sm disabled:bg-gray-50 disabled:text-gray-400";
  const small = "rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50";

  if (onPhone()) {
    return (
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
        <ResumeButton resume={resume} />
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          Tap <b>WhatsApp</b> or <b>Email</b> on a contact to message them from your phone. &quot;Message all&quot; (one click for everyone) works on a computer with Chrome.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col items-start gap-1 sm:items-end">
        <div className="flex flex-wrap items-center gap-2">
        <ResumeButton resume={resume} />
        <Link
          to={jobsSectionPath("linkedin", "messages")}
          title="Change the WhatsApp and email messages sent to recruiters"
          className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
        >
          <Pencil className="h-3.5 w-3.5 text-emerald-600" /> Edit messages
        </Link>
        <div ref={menuRef} className="relative inline-flex">
          <button
            type="button"
            onClick={() => resume.ensure(() => void openDialog("both"))}
            disabled={busy || running || !canSend}
            className="inline-flex items-center gap-1.5 rounded-l-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy && !open ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Message all ({plan.phone.length} WhatsApp · {plan.email.length} email)
          </button>
          <button
            type="button"
            aria-label="Send WhatsApp only or email only"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            disabled={busy || running || !canSend}
            className="rounded-r-xl border-l border-emerald-500 bg-emerald-600 px-2 text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 top-full z-40 mt-1 w-60 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg">
              {([
                ["both", <Send key="i" className="h-4 w-4 text-emerald-600" />, "WhatsApp + email", plan.phone.length + plan.email.length],
                ["phone", <MessageCircle key="i" className="h-4 w-4 text-emerald-600" />, "WhatsApp only", plan.phone.length],
                ["email", <Mail key="i" className="h-4 w-4 text-sky-600" />, "Email only", plan.email.length],
              ] as const).map(([pick, icon, label, n]) => (
                <button
                  key={pick}
                  type="button"
                  role="menuitem"
                  disabled={!n}
                  onClick={() => resume.ensure(() => void openDialog(pick))}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-800 hover:bg-gray-50 disabled:text-gray-400"
                >
                  {icon}
                  <span className="flex-1">{label}</span>
                  <span className="text-xs font-semibold text-gray-500">{n}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        </div>
        <span className="text-[11px] text-amber-700">⚠ Keep it to about 20 WhatsApp messages a day{sentToday > 0 ? ` (${sentToday} sent today)` : ""}, to protect your number.</span>
      </div>

      {showProgress && (
        <div className="w-full rounded-2xl border border-gray-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-gray-900">
              {running ? "Sending messages" : queue.status === "paused" ? "Paused" : queue.status === "stopped" ? "Stopped" : "Finished"}
              <span className="ml-2 text-xs font-medium text-gray-500">
                {count("sent")} sent · {count("already")} skipped · {count("invalid", "limit", "unsure")} not sent · {count("waiting", "sending")} waiting
                {nextIn > 0 && count("waiting") > 0 ? ` · next in ${nextIn} s` : ""}
              </span>
            </div>
            <div className="flex gap-2">
              {queue.status === "running" && <button type="button" className={small} onClick={() => void act("pause")}>Pause</button>}
              {(queue.status === "paused" || queue.status === "stopped") && count("waiting") > 0 && <button type="button" className={small} onClick={() => void act("resume")}>Resume</button>}
              {(queue.status === "running" || queue.status === "paused") && <button type="button" className={small} onClick={() => void act("stop")}>Stop</button>}
            </div>
          </div>
          {queue.reason && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{queue.reason}</p>}
          <ul className="mt-2 max-h-56 divide-y divide-gray-100 overflow-y-auto text-xs">
            {queue.items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <span className="min-w-0 truncate text-gray-800">
                  {i.kind === "phone" ? `+${i.value}` : i.value}
                  {i.company || i.name ? <span className="text-gray-500"> · {i.company || i.name}</span> : null}
                </span>
                <span className={`inline-flex items-center gap-2 font-semibold ${STATUS[i.status].tone}`}>
                  {i.status === "waiting" && i.checked ? "Checking delivery" : i.status === "unsure" && !asks(i) ? "Not confirmed: checked again next time" : STATUS[i.status].label}
                  {asks(i) && (
                    <>
                      <button type="button" className={small} onClick={() => void act("resolve", { id: i.id, sent: true })}>Yes, sent</button>
                      <button type="button" className={small} onClick={() => void act("resolve", { id: i.id, sent: false })}>No, send again</button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {open && text && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Message all contacts">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
              <div className="text-sm font-bold text-gray-900">{mode === "phone" ? "WhatsApp" : mode === "email" ? "Email" : "Message"} {chosen.length} recruiters</div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 overflow-y-auto p-4">
              {/* "WhatsApp only" / "Email only" show just that message; "WhatsApp + email" can still untick one. */}
              {mode !== "email" && (
                <>
                  <label className="flex items-center gap-2 text-xs font-bold text-gray-800">
                    {mode === "both" && <input type="checkbox" checked={use.phone} onChange={(e) => setUse({ ...use, phone: e.target.checked })} />} WhatsApp ({plan.phone.length})
                  </label>
                  <textarea rows={12} className={field} aria-label="WhatsApp message" disabled={!use.phone} value={text.wa} onChange={(e) => setText({ ...text, wa: e.target.value })} />
                </>
              )}
              {mode !== "phone" && (
                <>
                  <label className="flex items-center gap-2 text-xs font-bold text-gray-800">
                    {mode === "both" && <input type="checkbox" checked={use.email} onChange={(e) => setUse({ ...use, email: e.target.checked })} />} Email ({plan.email.length})
                  </label>
                  <input className={field} aria-label="Email subject" disabled={!use.email} value={text.subject} onChange={(e) => setText({ ...text, subject: e.target.value })} />
                  <textarea rows={12} className={field} aria-label="Email message" disabled={!use.email} value={text.email} onChange={(e) => setText({ ...text, email: e.target.value })} />
                </>
              )}
              {((use.phone && text.wa !== standard) || (use.email && text.email !== standard)) && (
                <button type="button" onClick={() => setText({ ...text, wa: use.phone ? standard : text.wa, email: use.email ? standard : text.email })} className="text-xs font-bold text-emerald-700 underline">
                  Use the message with my details (experience, CTC, notice period…)
                </button>
              )}
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                {resume.choice === "none" ? "No resume is sent." : <>Each message ends with a link to your resume: <b>{resume.label}</b>.</>}{" "}
                <button type="button" onClick={resume.open} className="text-xs font-bold underline">Change</button>
              </p>
              <p className="text-[11px] text-gray-500">
                {"{name}, {job_title} and {company}"} are filled in for each recruiter. Sent from your own {mode === "phone" ? "WhatsApp Web, so sign in to it" : mode === "email" ? "Gmail, so sign in to it" : "WhatsApp Web and Gmail, so sign in to both"} and keep Chrome open: a tab opens for each
                message, a few every minute.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-100 px-4 py-3">
              <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void start()}
                disabled={busy || !chosen.length || (use.phone && !text.wa.trim()) || (use.email && (!text.subject.trim() || !text.email.trim()))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Start sending
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
