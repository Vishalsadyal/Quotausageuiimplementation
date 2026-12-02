import { prisma } from "src/lib/prisma";
import { grantPlanDays } from "src/lib/plan-access";
import { siteUrl } from "src/lib/agency";
import { addTicketMessage } from "src/lib/tickets";

// "Suggest a feature" (announcement bar on the dashboard, Admin > Suggestions).
// The reward is Pro Connect: a few days for a useful idea, a month when we build it. One reward per
// person per COOLDOWN_DAYS so it can't be farmed; marking the same idea "built" after "useful" tops
// it up to the full month.

export const SUGGESTION_STATUSES = ["new", "useful", "built", "ignored"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export const FEATURE_REWARD_USEFUL_DAYS = 7;
export const FEATURE_REWARD_BUILT_DAYS = 30;
export const FEATURE_REWARD_COOLDOWN_DAYS = 90;
/** New suggestions one person can send per day. */
export const SUGGESTIONS_PER_DAY = 5;

const DAY_MS = 24 * 60 * 60 * 1000;
const REWARD_DAYS: Partial<Record<SuggestionStatus, number>> = {
  useful: FEATURE_REWARD_USEFUL_DAYS,
  built: FEATURE_REWARD_BUILT_DAYS,
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";
const istDate = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

/** WhatsApp text for the admin to send after marking a suggestion (empty when there's nothing to say). */
export function suggestionMessage(input: {
  name: string;
  title: string;
  status: string;
  rewardStatus: string | null;
  rewardExpiresAt: Date | null;
}) {
  const idea = input.title.length > 80 ? `${input.title.slice(0, 77)}…` : input.title;
  const until = input.rewardExpiresAt ? ` (till ${istDate(input.rewardExpiresAt)})` : "";
  const rewarded = input.rewardStatus === "applied";
  const hi = `Hi ${firstName(input.name)}`;
  if (input.status === "built") {
    return rewarded
      ? `${hi}, your idea "${idea}" is now live on AutoApply CV 🎉 As promised, you've got Pro Connect free for 1 month${until}: unlimited auto-apply + the full list of HR contacts matching your roles. Thank you for helping us build it! ${siteUrl()}/dashboard`
      : `${hi}, your idea "${idea}" is now live on AutoApply CV 🎉 Thank you for helping us build it! ${siteUrl()}/dashboard`;
  }
  if (input.status === "useful") {
    return rewarded
      ? `${hi}, thanks for your idea "${idea}". We loved it and added it to our plan 🙌 As a thank-you, you've got Pro Connect free for ${FEATURE_REWARD_USEFUL_DAYS} days${until}. If we build it, you get a full month. ${siteUrl()}/dashboard`
      : `${hi}, thanks for your idea "${idea}". We loved it and added it to our plan 🙌 We'll message you when it's live.`;
  }
  if (input.status === "ignored") {
    return `${hi}, thanks for your idea "${idea}". We're not planning it right now, but we read every idea, so please keep them coming 🙏`;
  }
  return "";
}

/**
 * Admin marks a suggestion. "useful" / "built" give Pro Connect up to that status's days (only the
 * difference when it was already rewarded); "new" / "ignored" never take a reward back.
 */
export async function reviewSuggestion(
  id: string,
  status: SuggestionStatus,
  opts: { adminNote?: string; adminId?: string; now?: Date } = {},
) {
  const { adminNote, adminId } = opts;
  const now = opts.now || new Date();
  const suggestion = await prisma.featureSuggestion.findUnique({ where: { id } });
  if (!suggestion) throw new Error("Suggestion not found");

  const data: {
    status: SuggestionStatus;
    reviewedAt: Date;
    adminNote?: string;
    rewardDays?: number;
    rewardStatus?: string;
    rewardExpiresAt?: Date | null;
  } = { status, reviewedAt: now };
  if (adminNote !== undefined) data.adminNote = adminNote;

  const target = REWARD_DAYS[status] || 0;
  const extra = target - suggestion.rewardDays;
  if (extra > 0) {
    // One reward per person per cooldown, counting other suggestions only (this one may be topped up).
    const recent = suggestion.rewardDays > 0
      ? null
      : await prisma.featureSuggestion.findFirst({
          where: {
            userId: suggestion.userId,
            id: { not: suggestion.id },
            rewardStatus: "applied",
            reviewedAt: { gte: new Date(now.getTime() - FEATURE_REWARD_COOLDOWN_DAYS * DAY_MS) },
          },
          select: { id: true },
        });
    if (recent) {
      data.rewardStatus = "cooldown";
    } else {
      const granted = await grantPlanDays(suggestion.userId, "connect", extra, now);
      data.rewardStatus = granted.status;
      if (granted.status === "applied") {
        data.rewardDays = target;
        data.rewardExpiresAt = granted.planExpiresAt;
      }
    }
  }

  const updated = await prisma.featureSuggestion.update({
    where: { id },
    data,
    include: { user: { select: { name: true, phone: true } } },
  });

  // Tell the user in their ticket (My Tickets + the bell), once per status change. Built / not
  // planned close it; a user reply reopens it.
  if (updated.feedbackId && adminId && status !== suggestion.status && status !== "new") {
    const text = suggestionMessage({ name: updated.user.name, title: updated.title, status, rewardStatus: updated.rewardStatus, rewardExpiresAt: updated.rewardExpiresAt });
    if (text) await addTicketMessage({ feedbackId: updated.feedbackId, author: "admin", authorId: adminId, body: text });
    if (status === "built" || status === "ignored") {
      await prisma.feedback.update({ where: { id: updated.feedbackId }, data: { ticketStatus: "closed", closedAt: now } });
    }
  }
  return updated;
}
