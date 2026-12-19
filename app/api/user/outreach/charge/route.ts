import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { ok, fail, handleApiError } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { consumeHiresForApplies, consumeHiresForOutreach, getWalletSummary } from "src/lib/hires";
import { enforceRateLimit } from "src/lib/rate-limit";
import { OUTREACH_ACTIONS } from "src/lib/outreach";
import { postUrlFromUrn, recordContactFromOutreach } from "src/lib/hr-contacts";

/**
 * POST /api/user/outreach/charge
 *
 * Called by the extension right BEFORE it sends one outreach message, so nothing is sent unless it
 * was paid for. 1 Hire per message (WhatsApp / email: the signup outreach bonus first; then free daily
 * Hires, then the paid balance; Starter is unlimited). The same recipient / post is charged once: a retry of a send that already went
 * through (or failed after charging) costs nothing.
 *
 * Body: { channel: "whatsapp" | "email" | "comment", targetId: phone / email / post URN, contact? }
 * contact = the hiring post's details (recruiter, company, job title, post id) for WhatsApp / email:
 * the recipient is added to the shared HR Contacts pool unless the user turned sharing off.
 * 200 { charged: 0 | 1, alreadyCharged, spendable } | 402 INSUFFICIENT_HIRES
 */
const schema = z.object({
  channel: z.enum(["whatsapp", "email", "comment"]),
  targetId: z.string().trim().min(3).max(300),
  // "hr_contacts": sent from the HR Contacts page. That contact is already in the pool, so it is not saved again
  // (it would look newly posted and "found by" one more user).
  source: z.enum(["hr_contacts"]).optional(),
  contact: z
    .object({
      recruiterName: z.string().max(300).optional(),
      company: z.string().max(300).optional(),
      jobTitle: z.string().max(300).optional(),
      location: z.string().max(300).optional(),
      urn: z.string().max(300).optional(),
      postUrl: z.string().max(500).optional(),
      postSnippet: z.string().max(2000).optional(),
    })
    .optional(),
});

// WhatsApp / email recipients go to the HR Contacts pool (comments are posts, not contacts).
function capture(userId: string, channel: string, target: string, contact: z.infer<typeof schema>["contact"]) {
  if (channel === "comment") return Promise.resolve(null);
  return recordContactFromOutreach({
    userId,
    kind: channel === "whatsapp" ? "phone" : "email",
    rawValue: target,
    meta: { ...contact, postUrl: contact?.postUrl || postUrlFromUrn(contact?.urn || "") },
  });
}

/** What is left for this channel: WhatsApp / email also count the outreach bonus. */
function spendableFor(channel: string, wallet: { spendable: number; outreachSpendable: number }) {
  return channel === "comment" ? wallet.spendable : wallet.outreachSpendable;
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;

    const limited = await enforceRateLimit({ key: `outreach-charge:${userId}`, limit: 300, windowMs: 60 * 60 * 1000 });
    if (limited) return limited;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return fail("Invalid JSON payload", 400);
    }
    const { channel, targetId, contact, source } = schema.parse(body);
    const target = targetId.toLowerCase();
    const action = OUTREACH_ACTIONS[channel];

    const already = await prisma.auditLog.findFirst({
      where: { actorUserId: userId, action, targetId: target },
      select: { id: true },
    });
    if (already) {
      if (!source) await capture(userId, channel, target, contact);
      const wallet = await getWalletSummary(userId);
      return ok("Already charged for this recipient", { charged: 0, alreadyCharged: true, spendable: spendableFor(channel, wallet) });
    }

    const chargeInput = {
      userId,
      referenceType: `outreach_${channel}`,
      referenceId: target,
      idempotencyPrefix: `outreach:${channel}:${userId}:${target}`,
      metadataJson: { channel },
    };
    // Comments can't use the outreach bonus (it is for messages that find recruiter contacts).
    const charge = channel === "comment" ? await consumeHiresForApplies({ ...chargeInput, count: 1 }) : await consumeHiresForOutreach(chargeInput);
    if (!charge.ok) {
      return fail("You are out of Hires. Top up to keep sending outreach messages.", 402, "INSUFFICIENT_HIRES");
    }

    await writeAuditLog({
      actorUserId: userId,
      action,
      targetType: "outreach",
      targetId: target,
      metadataJson: { channel, free: charge.sourceBreakdown.free, paid: charge.sourceBreakdown.paid, bonus: "bonus" in charge.sourceBreakdown ? Number(charge.sourceBreakdown.bonus) || 0 : 0 },
    });

    if (!source) await capture(userId, channel, target, contact);
    const wallet = await getWalletSummary(userId);
    return ok("Charged 1 Hire", { charged: 1, alreadyCharged: false, spendable: spendableFor(channel, wallet) });
  } catch (error) {
    return handleApiError(error, "Failed to charge outreach message");
  }
}
