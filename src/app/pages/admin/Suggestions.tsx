import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, Gift, Lightbulb, Loader2, MessageCircle, RefreshCw, X } from "lucide-react";

// Admin > Suggestions: ideas from the dashboard "Suggest a feature" bar (src/lib/suggestions.ts).
// "Useful" gives 7 days of Pro Connect, "Built" tops it up to 1 month (one reward per person per
// 90 days). Each idea is a ticket: marking it posts the reward message there (My Tickets + bell),
// and the reply box below answers in the same ticket. "Send on WhatsApp" also tells them there.

type Status = "new" | "useful" | "built" | "ignored";
type Item = {
  id: string;
  title: string;
  details: string;
  page: string;
  status: Status;
  rewardDays: number;
  rewardStatus: string | null;
  rewardExpiresAt: string | null;
  adminNote: string;
  reviewedAt: string | null;
  createdAt: string;
  message: string;
  whatsappUrl: string | null;
  user: { id: string; name: string; email: string; phone: string | null; plan: "free" | "pro" | "coach" | "connect" };
  feedback: { id: string; ticketStatus: string | null; messages: Array<{ id: string; author: string; body: string; createdAt: string }> } | null;
};
type Pagination = { page: number; limit: number; total: number; totalPages: number };

const TABS: Array<{ id: Status; title: string; hint: string }> = [
  { id: "new", title: "New", hint: "Not reviewed yet, oldest first" },
  { id: "useful", title: "Useful", hint: "Got 7 days of Pro Connect" },
  { id: "built", title: "Built", hint: "Got 1 month of Pro Connect" },
  { id: "ignored", title: "Not planned", hint: "No reward" },
];

const REWARD_NOTE: Record<string, string> = {
  applied: "Reward given",
  not_needed: "Already on Pro Connect or higher: no reward needed",
  cooldown: "No reward: already rewarded in the last 90 days",
};

const PAGE_SIZE = 25;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "include", headers: { "Content-Type": "application/json" }, ...init });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(body?.message || "Request failed");
  return body.data as T;
}

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function Suggestions() {
  const [status, setStatus] = useState<Status>("new");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Item[]>([]);
  const [counts, setCounts] = useState<Record<Status, number>>({ new: 0, useful: 0, built: 0, ignored: 0 });
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  // Just-marked items stay visible here (with their WhatsApp button) until the next refresh.
  const [justMarked, setJustMarked] = useState<Item[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});

  const sendReply = async (item: Item) => {
    const body = (replies[item.id] || "").trim();
    if (!item.feedback || !body) return;
    setBusy(item.id);
    try {
      const data = await api<{ message: { id: string; author: string; body: string; createdAt: string } }>(
        `/api/admin/feedback/${encodeURIComponent(item.feedback.id)}/messages`,
        { method: "POST", body: JSON.stringify({ body }) },
      );
      const add = (i: Item) =>
        i.id === item.id && i.feedback ? { ...i, feedback: { ...i.feedback, messages: [...i.feedback.messages, data.message] } } : i;
      setItems((list) => list.map(add));
      setJustMarked((list) => list.map(add));
      setReplies((r) => ({ ...r, [item.id]: "" }));
      toast.success("Reply sent: they'll see it in My Tickets");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send reply");
    } finally {
      setBusy(null);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status, page: String(page), limit: String(PAGE_SIZE) });
      const data = await api<{ items: Item[]; counts: Record<Status, number>; pagination: Pagination }>(`/api/admin/suggestions?${params}`);
      setItems(data.items);
      setCounts(data.counts);
      setPagination(data.pagination);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load suggestions");
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const mark = async (item: Item, next: Status) => {
    setBusy(item.id);
    try {
      const data = await api<{ item: Item | null }>("/api/admin/suggestions", { method: "PATCH", body: JSON.stringify({ id: item.id, status: next }) });
      const updated = data.item;
      if (updated) {
        const note = updated.rewardStatus ? REWARD_NOTE[updated.rewardStatus] : "";
        toast.success(`Marked "${TABS.find((t) => t.id === next)?.title}"${note ? `. ${note}` : ""}`);
        setItems((list) => list.filter((i) => i.id !== item.id));
        if (updated.message) setJustMarked((list) => [updated, ...list.filter((i) => i.id !== updated.id)]);
        setCounts((c) => ({ ...c, [item.status]: Math.max(0, c[item.status] - 1), [next]: c[next] + 1 }));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update");
    } finally {
      setBusy(null);
    }
  };

  const active = TABS.find((t) => t.id === status);

  const card = (item: Item, done = false) => (
    <li key={item.id} className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-gray-900">{item.title}</div>
          {item.details ? <p className="mt-1 whitespace-pre-line text-sm text-gray-600">{item.details}</p> : null}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
            <span className="font-medium text-gray-700">{item.user.name || "Unnamed"}</span>
            <span>{item.user.email}</span>
            <span className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-semibold uppercase">{item.user.plan}</span>
            <span>· {fmt(item.createdAt)}</span>
            {item.page ? <span>· from {item.page}</span> : null}
          </div>
          {item.rewardStatus ? (
            <div className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${item.rewardStatus === "applied" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
              <Gift className="h-3.5 w-3.5" />
              {item.rewardStatus === "applied"
                ? `${item.rewardDays} days of Pro Connect${item.rewardExpiresAt ? `, till ${fmt(item.rewardExpiresAt)}` : ""}`
                : REWARD_NOTE[item.rewardStatus] || item.rewardStatus}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!done && item.status !== "useful" && item.status !== "built" ? (
            <button type="button" disabled={busy === item.id} onClick={() => void mark(item, "useful")} className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60">
              <Check className="h-3.5 w-3.5" /> Useful (+7 days)
            </button>
          ) : null}
          {!done && item.status !== "built" ? (
            <button type="button" disabled={busy === item.id} onClick={() => void mark(item, "built")} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
              <Gift className="h-3.5 w-3.5" /> Built (1 month)
            </button>
          ) : null}
          {!done && item.status !== "ignored" && item.status !== "built" ? (
            <button type="button" disabled={busy === item.id} onClick={() => void mark(item, "ignored")} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-60">
              <X className="h-3.5 w-3.5" /> Not planned
            </button>
          ) : null}
          {busy === item.id ? <Loader2 className="h-4 w-4 animate-spin text-gray-400" /> : null}
          {item.whatsappUrl ? (
            <a href={item.whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
              <MessageCircle className="h-3.5 w-3.5" /> Send on WhatsApp
            </a>
          ) : item.message && !item.user.phone ? (
            <span className="text-xs text-gray-400">No phone number</span>
          ) : null}
        </div>
      </div>
      {item.feedback ? (
        <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-700">Ticket conversation</span>
            <span className={`rounded-full px-2 py-0.5 font-semibold ${item.feedback.ticketStatus === "open" ? "bg-amber-100 text-amber-800" : "bg-gray-200 text-gray-600"}`}>
              {item.feedback.ticketStatus === "open" ? "Open" : "Closed"}
            </span>
          </div>
          {item.feedback.messages.length ? (
            <ul className="mb-2 space-y-1.5">
              {item.feedback.messages.map((m) => (
                <li key={m.id} className={`max-w-[90%] whitespace-pre-line rounded-lg px-2.5 py-1.5 text-xs ${m.author === "admin" ? "ml-auto bg-violet-600 text-white" : "bg-white text-gray-700 border border-gray-200"}`}>
                  {m.body}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-2 text-xs text-gray-400">No replies yet.</p>
          )}
          <div className="flex gap-2">
            <input
              value={replies[item.id] || ""}
              onChange={(e) => setReplies((r) => ({ ...r, [item.id]: e.target.value }))}
              onKeyDown={(e) => e.key === "Enter" && void sendReply(item)}
              placeholder="Reply in their ticket…"
              aria-label="Reply"
              className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-400"
            />
            <button
              type="button"
              disabled={busy === item.id || !(replies[item.id] || "").trim()}
              onClick={() => void sendReply(item)}
              className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
            >
              Reply
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100">
            <Lightbulb className="h-5 w-5 text-violet-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Feature suggestions</h1>
            <p className="text-sm text-gray-500">Useful = 7 days of Pro Connect. Built = 1 month. One reward per person every 90 days.</p>
          </div>
        </div>
        <button type="button" onClick={() => { setJustMarked([]); void load(); }} className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setStatus(tab.id);
              setPage(1);
            }}
            className={`rounded-2xl border p-4 text-left transition ${status === tab.id ? "border-violet-400 bg-violet-50 ring-2 ring-violet-100" : "border-gray-200 bg-white hover:border-violet-200"}`}
          >
            <div className="text-sm font-semibold text-gray-900">{tab.title}</div>
            <div className="mt-1 text-2xl font-bold text-violet-700">{counts[tab.id] ?? 0}</div>
            <div className="text-xs text-gray-500">{tab.hint}</div>
          </button>
        ))}
      </div>

      {justMarked.length ? (
        <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-white">
          <div className="border-b border-emerald-100 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800">Just marked: tell them on WhatsApp</div>
          <ul className="divide-y divide-gray-100">{justMarked.map((item) => card(item, true))}</ul>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-2 text-sm text-gray-600">{active?.hint}</div>
        {loading && items.length === 0 ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-violet-500" />
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-gray-500">{status === "new" ? "No new ideas to review 🎉" : "Nothing here yet."}</div>
        ) : (
          <ul className={`divide-y divide-gray-100 ${loading ? "opacity-60" : ""}`}>{items.map((item) => card(item))}</ul>
        )}
      </div>

      {pagination.totalPages > 1 ? (
        <div className="flex items-center justify-end gap-2 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-gray-200 bg-white p-2 disabled:opacity-40">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-gray-600">Page {pagination.page} of {pagination.totalPages}</span>
          <button type="button" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-gray-200 bg-white p-2 disabled:opacity-40">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
