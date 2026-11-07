import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import {
  FEATURE_REWARD_BUILT_DAYS,
  FEATURE_REWARD_USEFUL_DAYS,
  SUGGESTIONS_PER_DAY,
} from "src/lib/suggestions";

// "Suggest a feature": the first screen of the Rate us popup (src/lib/suggestions.ts).
// GET   the user's recent suggestions and their status
// POST  { title, details?, page? }

const DAY_MS = 24 * 60 * 60 * 1000;

export async function GET() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const items = await prisma.featureSuggestion.findMany({
      where: { userId: authResult.auth.user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, title: true, status: true, rewardDays: true, rewardStatus: true, rewardExpiresAt: true, createdAt: true },
    });
    return ok("Suggestions fetched", {
      items,
      reward: { usefulDays: FEATURE_REWARD_USEFUL_DAYS, builtDays: FEATURE_REWARD_BUILT_DAYS },
    });
  } catch (error) {
    return handleApiError(error, "Failed to fetch suggestions");
  }
}

const createSchema = z.object({
  title: z.string().trim().min(5, "Describe your idea in a few words (at least 5 characters).").max(120),
  details: z.string().trim().max(1500).optional().default(""),
  page: z.string().trim().max(120).optional().default(""),
});

export async function POST(req: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const user = authResult.auth.user;
    const account = await prisma.user.findUnique({ where: { id: user.id }, select: { onboardingCompleted: true } });
    if (!account?.onboardingCompleted) return fail("Finish setting up your profile first, then send your idea.", 403, "ONBOARDING_REQUIRED");

    const payload = createSchema.parse(await req.json());
    const today = await prisma.featureSuggestion.count({
      where: { userId: user.id, createdAt: { gte: new Date(Date.now() - DAY_MS) } },
    });
    if (today >= SUGGESTIONS_PER_DAY) {
      return fail(`You've sent ${SUGGESTIONS_PER_DAY} ideas today. Thank you! Send more tomorrow.`, 429, "RATE_LIMITED");
    }
    // Same idea twice (double click, resend): keep one.
    const duplicate = await prisma.featureSuggestion.findFirst({
      where: { userId: user.id, title: { equals: payload.title, mode: "insensitive" } },
      select: { id: true },
    });
    if (duplicate) return fail("You've already sent this idea. We'll review it soon.", 409, "DUPLICATE");

    // Each idea is also a ticket (rating 0 = not a rating): the user follows it in My Tickets and the
    // team replies from Admin > Suggestions or Admin > Ratings.
    const item = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const ticket = await tx.feedback.create({
        data: {
          userId: user.id,
          rating: 0,
          tags: ["Feature idea"],
          comment: payload.details ? `💡 ${payload.title}\n\n${payload.details}` : `💡 ${payload.title}`,
          page: payload.page,
          trigger: "suggestion",
          ticketStatus: "open",
          lastMessageBy: "user",
          lastMessageAt: now,
        },
        select: { id: true },
      });
      return tx.featureSuggestion.create({
        data: { userId: user.id, title: payload.title, details: payload.details, page: payload.page, feedbackId: ticket.id },
        select: { id: true, title: true, status: true, rewardDays: true, rewardStatus: true, rewardExpiresAt: true, createdAt: true },
      });
    });
    return ok("Thanks! We'll review your idea.", { item });
  } catch (error) {
    return handleApiError(error, "Failed to send your idea");
  }
}
