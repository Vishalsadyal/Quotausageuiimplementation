import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { requireAdmin } from "src/lib/guards";
import { handleApiError, ok, parsePagination } from "src/lib/api";
import { whatsAppUrl } from "src/lib/agency";
import { ticketMessageSelect } from "src/lib/tickets";
import { reviewSuggestion, SUGGESTION_STATUSES, suggestionMessage, type SuggestionStatus } from "src/lib/suggestions";

// Admin > Suggestions (src/lib/suggestions.ts).
// GET   ?status=new|useful|built|ignored&page=   suggestions + counts per status
// PATCH { id, status, adminNote? }                mark it; useful / built give Pro Connect days

const userSelect = { id: true, name: true, email: true, phone: true, plan: true } as const;
// The idea's ticket: the conversation shown (and answered) on the admin page.
const include = {
  user: { select: userSelect },
  feedback: { select: { id: true, ticketStatus: true, messages: { orderBy: { createdAt: "asc" as const }, select: ticketMessageSelect } } },
};

function toItem(s: {
  id: string;
  title: string;
  details: string;
  page: string;
  status: string;
  rewardDays: number;
  rewardStatus: string | null;
  rewardExpiresAt: Date | null;
  adminNote: string;
  reviewedAt: Date | null;
  createdAt: Date;
  user: { id?: string; name: string; email?: string; phone: string | null; plan?: string };
  feedback?: { id: string; ticketStatus: string | null; messages: Array<{ id: string; author: string; body: string; createdAt: Date }> } | null;
}) {
  const message = suggestionMessage({ name: s.user.name, title: s.title, status: s.status, rewardStatus: s.rewardStatus, rewardExpiresAt: s.rewardExpiresAt });
  return {
    ...s,
    rewardExpiresAt: s.rewardExpiresAt?.toISOString() || null,
    reviewedAt: s.reviewedAt?.toISOString() || null,
    createdAt: s.createdAt.toISOString(),
    feedback: s.feedback
      ? { ...s.feedback, messages: s.feedback.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })) }
      : null,
    message,
    whatsappUrl: message && s.user.phone ? whatsAppUrl(s.user.phone, message) : null,
  };
}

export async function GET(req: Request) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const url = new URL(req.url);
    const statusParam = url.searchParams.get("status");
    const status: SuggestionStatus = SUGGESTION_STATUSES.find((s) => s === statusParam) ?? "new";
    const { page, limit, skip } = parsePagination(req, { defaultLimit: 25, maxLimit: 100 });

    const [rows, total, grouped] = await Promise.all([
      prisma.featureSuggestion.findMany({
        where: { status },
        orderBy: { createdAt: status === "new" ? "asc" : "desc" },
        skip,
        take: limit,
        include,
      }),
      prisma.featureSuggestion.count({ where: { status } }),
      prisma.featureSuggestion.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(SUGGESTION_STATUSES.map((s) => [s, grouped.find((g) => g.status === s)?._count._all || 0]));

    return ok("Suggestions fetched", {
      status,
      counts,
      items: rows.map(toItem),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    return handleApiError(error, "Failed to fetch suggestions");
  }
}

const reviewSchema = z.object({
  id: z.string().min(1).max(64),
  status: z.enum(SUGGESTION_STATUSES),
  adminNote: z.string().max(1000).optional(),
});

export async function PATCH(req: Request) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const payload = reviewSchema.parse(await req.json());
    const updated = await reviewSuggestion(payload.id, payload.status, { adminNote: payload.adminNote, adminId: authResult.auth.user.id });
    const full = await prisma.featureSuggestion.findUnique({ where: { id: updated.id }, include });
    return ok("Suggestion updated", { item: full ? toItem(full) : null });
  } catch (error) {
    return handleApiError(error, "Failed to update suggestion");
  }
}
