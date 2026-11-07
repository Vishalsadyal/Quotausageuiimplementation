import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronLeft, ChevronRight, Globe, Loader2, RefreshCw, Search, Star } from "lucide-react";

// Admin > Ratings: feedback from the dashboard "Rate us" popup (components/FeedbackPrompt.tsx).
// Bad ratings, bug reports and feature ideas are tickets: reply and close them here; the user sees both in
// Settings > My Tickets. Compact list: one row each, click a row to read and reply.

type FeedbackItem = {
  id: string;
  rating: number;
  tags: string[];
  comment: string;
  allowPublic: boolean;
  page: string;
  trigger: "manual" | "auto" | "suggestion";
  ticketStatus: "open" | "closed" | null;
  closedAt: string | null;
  lastMessageBy: "user" | "admin" | null;
  createdAt: string;
  user: { id: string; name: string; email: string; plan: string };
  messages: TicketMessage[];
};
type TicketMessage = { id: string; author: "user" | "admin"; body: string; createdAt: string };
type Summary = {
  total: number;
  average: number;
  distribution: Array<{ rating: number; count: number }>;
  topTags: Array<{ tag: string; count: number }>;
  openTickets: number;
  waitingTickets: number;
  ideas?: number;
};
type Tab = "waiting" | "open" | "ideas" | "reviews" | "closed" | "all";

// An open ticket where the user wrote last, or nobody from the team has answered yet.
const isWaiting = (item: FeedbackItem) => item.ticketStatus === "open" && item.lastMessageBy !== "admin";
type Pagination = { page: number; limit: number; total: number; totalPages: number };

const PAGE_SIZE = 30;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "include", headers: { "Content-Type": "application/json" }, ...init });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(body?.message || "Request failed");
  return body.data as T;
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Stars({ value, size = "w-4 h-4" }: { value: number; size?: string }) {
  return (
    <div className="flex gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${size} ${i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} />
      ))}
    </div>
  );
}

export default function Ratings() {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [rating, setRating] = useState<number | null>(null);
  const [publicOnly, setPublicOnly] = useState(false);
  const [tab, setTab] = useState<Tab>("waiting");
  const tabChosenRef = useRef(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (rating) params.set("rating", String(rating));
      if (publicOnly) params.set("public", "1");
      if (tab === "waiting" || tab === "open" || tab === "closed") params.set("ticket", tab);
      if (tab === "ideas" || tab === "reviews") params.set("kind", tab);
      if (query) params.set("q", query);
      const data = await api<{ items: FeedbackItem[]; summary: Summary; pagination: Pagination }>(`/api/admin/feedback?${params}`);
      setItems(data.items);
      setSummary(data.summary);
      setPagination(data.pagination);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load ratings");
    } finally {
      setLoading(false);
    }
  }, [page, rating, publicOnly, tab, query]);

  const setStatus = async (item: FeedbackItem, ticketStatus: "open" | "closed") => {
    setBusyId(item.id);
    try {
      const data = await api<{ feedback: Pick<FeedbackItem, "id" | "ticketStatus" | "closedAt"> }>(`/api/admin/feedback/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ticketStatus }),
      });
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, ...data.feedback } : i)));
      setSummary((prev) => (prev ? { ...prev, openTickets: prev.openTickets + (ticketStatus === "open" ? 1 : -1) } : prev));
      toast.success(ticketStatus === "closed" ? "Ticket closed" : "Ticket reopened");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update ticket");
    } finally {
      setBusyId(null);
    }
  };

  // Sends the reply; "and close" also closes the ticket (e.g. "Fixed, please try again").
  const sendReply = async (item: FeedbackItem, andClose = false) => {
    const body = (replyDrafts[item.id] || "").trim();
    if (!body) return;
    setBusyId(item.id);
    try {
      const data = await api<{ message: TicketMessage; feedback: Pick<FeedbackItem, "ticketStatus" | "closedAt" | "lastMessageBy"> }>(
        `/api/admin/feedback/${item.id}/messages`,
        { method: "POST", body: JSON.stringify({ body }) },
      );
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, ...data.feedback, messages: [...i.messages, data.message] } : i)));
      setReplyDrafts((prev) => ({ ...prev, [item.id]: "" }));
      if (isWaiting(item)) setSummary((prev) => (prev ? { ...prev, waitingTickets: Math.max(0, prev.waitingTickets - 1) } : prev));
      toast.success("Reply sent");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send reply");
      setBusyId(null);
      return;
    }
    setBusyId(null);
    if (andClose) await setStatus({ ...item, lastMessageBy: "admin" }, "closed");
  };

  // One row of tabs instead of separate ticket / type filters.
  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: "waiting", label: "Needs reply", count: summary?.waitingTickets },
    { id: "open", label: "Open", count: summary?.openTickets },
    { id: "ideas", label: "💡 Ideas", count: summary?.ideas },
    { id: "reviews", label: "Reviews" },
    { id: "closed", label: "Closed" },
    { id: "all", label: "All" },
  ];

  useEffect(() => {
    void load();
  }, [load]);

  // First load: open on "Needs reply" when something is waiting, else on all.
  useEffect(() => {
    if (summary && !tabChosenRef.current) {
      tabChosenRef.current = true;
      if (!summary.waitingTickets) setTab("all");
    }
  }, [summary]);

  // Any filter change starts again from page 1.
  const applyFilter = (fn: () => void) => {
    fn();
    setPage(1);
    setExpanded(null);
  };

  const from = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const to = Math.min(pagination.total, pagination.page * pagination.limit);
  const totalRatings = summary?.distribution.reduce((n, d) => n + d.count, 0) || 0;

  return (
    <div className="space-y-4">
      {/* Header + summary strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-gray-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight text-gray-900">Ratings &amp; Tickets</h1>
            <p className="text-xs text-gray-500">From the dashboard "Rate us" popup</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-gray-900">{summary ? summary.average.toFixed(1) : "–"}</span>
          <div>
            <Stars value={summary?.average ?? 0} size="w-3.5 h-3.5" />
            <div className="text-[11px] text-gray-500">{summary?.total ?? 0} ratings</div>
          </div>
        </div>
        {/* Star breakdown: one stacked bar, click a star to filter */}
        <div className="flex items-center gap-1">
          {(summary?.distribution ?? []).map((d) => (
            <button
              key={d.rating}
              type="button"
              title={`${d.count} × ${d.rating}★`}
              onClick={() => applyFilter(() => setRating(rating === d.rating ? null : d.rating))}
              className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${rating === d.rating ? "bg-purple-600 text-white" : d.rating >= 4 ? "bg-emerald-50 text-emerald-700" : d.rating === 3 ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}
            >
              {d.rating}★ {d.count}
              {totalRatings ? <span className="ml-0.5 font-normal opacity-70">({Math.round((d.count / totalRatings) * 100)}%)</span> : null}
            </button>
          ))}
        </div>
        {summary?.topTags.length ? (
          <div className="hidden min-w-0 flex-1 flex-wrap gap-1 xl:flex">
            {summary.topTags.slice(0, 5).map((t) => (
              <span key={t.tag} className="rounded-full border border-purple-100 bg-purple-50 px-2 py-0.5 text-[11px] text-purple-700">
                {t.tag} · {t.count}
              </span>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Refresh"
          className="ml-auto flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium hover:bg-gray-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Tabs + search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-white p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => applyFilter(() => setTab(t.id))}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === t.id ? "bg-purple-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}
            >
              {t.label}
              {t.count ? (
                <span className={`ml-1.5 rounded-full px-1.5 text-[10px] ${tab === t.id ? "bg-white/25" : t.id === "waiting" ? "bg-rose-600 text-white" : "bg-gray-100"}`}>{t.count}</span>
              ) : null}
            </button>
          ))}
        </div>
        <form
          className="relative min-w-[200px] flex-1 max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            applyFilter(() => setQuery(queryInput.trim()));
          }}
        >
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search name, email or text (Enter)"
            aria-label="Search"
            className="w-full rounded-xl border border-gray-200 bg-white py-1.5 pl-9 pr-3 text-sm outline-none focus:border-purple-300 focus:ring-4 focus:ring-purple-100"
          />
        </form>
        {rating ? (
          <button type="button" onClick={() => applyFilter(() => setRating(null))} className="rounded-full bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800">
            {rating}★ only ✕
          </button>
        ) : null}
        <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-gray-600">
          <input type="checkbox" checked={publicOnly} onChange={(e) => applyFilter(() => setPublicOnly(e.target.checked))} className="accent-purple-600" />
          <Globe className="h-3.5 w-3.5" /> Public OK
        </label>
      </div>

      {/* Compact list: one row each, click to open */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && items.length === 0 ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-purple-500" />
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-gray-500">{tab === "waiting" ? "Nothing waiting for a reply 🎉" : "Nothing matches these filters."}</div>
        ) : (
          <ul className={`divide-y divide-gray-100 ${loading ? "opacity-60" : ""}`}>
            {items.map((item) => {
              const open = expanded === item.id;
              const lastMessage = item.messages[item.messages.length - 1];
              const preview = (item.comment || item.tags.join(", ") || "No written review").replace(/\s+/g, " ");
              return (
                <li key={item.id} className={open ? "bg-purple-50/30" : ""}>
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? null : item.id)}
                    aria-expanded={open}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-gray-50"
                  >
                    <span className="w-[74px] shrink-0">
                      {item.rating === 0 ? (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">💡 Idea</span>
                      ) : (
                        <Stars value={item.rating} size="w-3 h-3" />
                      )}
                    </span>
                    <span className="w-44 shrink-0 min-w-0">
                      <span className="block truncate text-sm font-semibold text-gray-900">{item.user.name || "Unnamed"}</span>
                      <span className="block truncate text-[11px] text-gray-500">
                        <span className="font-bold uppercase">{item.user.plan}</span> · {item.user.email}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm ${item.comment ? "text-gray-700" : "italic text-gray-400"}`}>{preview}</span>
                      {lastMessage ? (
                        <span className="block truncate text-[11px] text-gray-400">
                          {lastMessage.author === "admin" ? "You" : "User"}: {lastMessage.body.replace(/\s+/g, " ")}
                        </span>
                      ) : null}
                    </span>
                    <span className="hidden shrink-0 sm:block">
                      {isWaiting(item) ? (
                        <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          {item.lastMessageBy === "user" ? "User replied" : "Needs reply"}
                        </span>
                      ) : item.ticketStatus === "open" ? (
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">Open</span>
                      ) : item.ticketStatus === "closed" ? (
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">Closed</span>
                      ) : item.allowPublic ? (
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">Public OK</span>
                      ) : null}
                    </span>
                    <span className="w-16 shrink-0 text-right text-[11px] text-gray-400">{shortDate(item.createdAt)}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition ${open ? "rotate-180" : ""}`} />
                  </button>

                  {open ? (
                    <div className="px-4 pb-4 sm:pl-[106px]">
                      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500">
                        <span>{formatDate(item.createdAt)}</span>
                        <span>· {item.trigger === "auto" ? "Auto popup" : item.trigger === "suggestion" ? "Suggest a feature" : "Rate us button"}</span>
                        {item.page ? <span>· {item.page}</span> : null}
                        {item.tags.map((tag) => (
                          <span key={tag} className={`rounded-full border px-1.5 py-0.5 ${item.rating >= 4 ? "border-emerald-100 bg-emerald-50 text-emerald-700" : item.rating === 0 ? "border-violet-100 bg-violet-50 text-violet-700" : "border-rose-100 bg-rose-50 text-rose-700"}`}>
                            {tag}
                          </span>
                        ))}
                      </div>
                      {item.comment ? <p className="mb-3 whitespace-pre-line text-sm text-gray-800">{item.comment}</p> : null}

                      {item.ticketStatus ? (
                        <>
                          {item.messages.length ? (
                            <div className="mb-2 space-y-1.5">
                              {item.messages.map((m) => (
                                <div key={m.id} className={`flex ${m.author === "admin" ? "justify-end" : "justify-start"}`}>
                                  <div className={`max-w-[85%] rounded-xl px-3 py-1.5 ${m.author === "admin" ? "bg-purple-600 text-white" : "border border-gray-200 bg-white text-gray-900"}`}>
                                    <div className={`text-[10px] font-semibold ${m.author === "admin" ? "text-purple-100" : "text-rose-700"}`}>
                                      {m.author === "admin" ? "Team" : item.user.name || "User"} · {shortDate(m.createdAt)}
                                    </div>
                                    <p className="whitespace-pre-line break-words text-sm">{m.body}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : null}
                          <div className="flex flex-wrap items-end gap-2">
                            <textarea
                              value={replyDrafts[item.id] || ""}
                              onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                              rows={1}
                              maxLength={4000}
                              aria-label="Reply"
                              placeholder="Reply… (they see it in My Tickets)"
                              className="min-w-[220px] flex-1 resize-y rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-purple-300 focus:ring-4 focus:ring-purple-100"
                            />
                            <button
                              type="button"
                              disabled={busyId === item.id || !(replyDrafts[item.id] || "").trim()}
                              onClick={() => void sendReply(item)}
                              className="rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-40"
                            >
                              Send
                            </button>
                            {item.ticketStatus === "open" ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === item.id || !(replyDrafts[item.id] || "").trim()}
                                  onClick={() => void sendReply(item, true)}
                                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                                >
                                  Send &amp; close
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => void setStatus(item, "closed")}
                                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                                >
                                  Close
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => void setStatus(item, "open")}
                                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                              >
                                Reopen
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-gray-400">A good rating: no ticket.</p>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2 text-sm">
          <span className="text-xs text-gray-500">
            {from}–{to} of {pagination.total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous page"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-gray-200 bg-white p-1.5 hover:bg-gray-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs text-gray-600">
              {pagination.page} / {pagination.totalPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-gray-200 bg-white p-1.5 hover:bg-gray-50 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
