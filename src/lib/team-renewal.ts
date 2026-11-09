import { prisma } from "src/lib/prisma";
import { sendMail } from "src/lib/mail";
import { writeAuditLog } from "src/lib/audit";
import { siteUrl } from "src/lib/agency";
import { emailHtml, emailText, type EmailContent } from "src/lib/email-template";
import { TEAM_PLANS, type TeamPlanKey } from "src/lib/team-plans";
import { autoRenewingOwners } from "src/lib/team-autorenew";

/**
 * Renewal reminders for paid agency team plans (they don't renew by themselves): an email 5 days and 1 day before
 * the plan ends, with a one-click Renew button. Sent by the daily cron (app/api/cron/team-renewal-reminders).
 * Each team gets each reminder once per end date (AuditLog "team.renewal_reminder"), so running twice is safe.
 */
export const REMINDER_DAYS = [5, 1] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

const istDate = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });

/** The team plan that matches its size (for the Renew button), else the closest bigger one. */
function planForLimit(limit: number): TeamPlanKey {
  const keys = Object.keys(TEAM_PLANS) as TeamPlanKey[];
  return keys.find((k) => TEAM_PLANS[k].candidates >= limit) || "team300";
}

export function renewalEmail(input: { ownerName: string; teamName: string; endsAt: Date; daysLeft: number; candidates: number; limit: number }) {
  const plan = TEAM_PLANS[planForLimit(input.limit)];
  const url = `${siteUrl()}/team/settings#plan`;
  const when = input.daysLeft <= 1 ? "tomorrow" : `in ${input.daysLeft} days`;
  const content: EmailContent = {
    preheader: `${input.teamName}'s team plan ends ${when}`,
    heading: `Your team plan ends ${when}`,
    paragraphs: [
      `Hi ${input.ownerName.split(/\s+/)[0] || "there"}, the ${plan.label} plan for ${input.teamName} ends on ${istDate(input.endsAt)}.`,
      `When it ends, your candidates go back to 3 free applications a day and their Team Pro stops. Renew now to keep every job search running without a break; the new 30 days start when the current ones end, so you lose nothing by renewing early.`,
    ],
    details: [
      { label: "Plan", value: plan.label },
      { label: "Candidates", value: `${input.candidates} of ${input.limit}` },
      { label: "Ends on", value: istDate(input.endsAt) },
      { label: "Renewal", value: `₹${plan.rupees.toLocaleString("en-IN")} for 30 days` },
    ],
    button: { label: "Renew now", url },
    note: "Paying yearly gives you 2 months free. Questions about your plan? Reply to this email or write to partners@autoapplycv.in.",
  };
  return { subject: `${input.teamName}: team plan ends ${when}`, text: emailText(content), html: emailHtml(content) };
}

/** Sends the reminders that are due now. Returns what was sent (for the cron log). */
export async function sendTeamRenewalReminders(now = new Date()) {
  const horizon = new Date(now.getTime() + (Math.max(...REMINDER_DAYS) + 0.5) * DAY_MS);
  const teams = await prisma.team.findMany({
    // Paid plans only (free agency teams have no end date).
    where: { status: "active", planExpiresAt: { gt: now, lte: horizon } },
    select: {
      id: true,
      name: true,
      brandName: true,
      contactEmail: true,
      candidateLimit: true,
      planExpiresAt: true,
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { candidates: true } },
    },
  });
  if (!teams.length) return { checked: 0, sent: [] as string[] };

  // Teams on monthly auto-renew pay by themselves: no "renew now" email.
  const autoRenew = await autoRenewingOwners(teams.map((t) => t.owner.id));
  const already = await prisma.auditLog.findMany({
    where: { action: "team.renewal_reminder", targetId: { in: teams.map((t) => t.id) } },
    select: { targetId: true, metadataJson: true },
  });
  const sentKeys = new Set(
    already.map((a) => {
      const m = (a.metadataJson || {}) as { endsAt?: string; days?: number };
      return `${a.targetId}|${m.endsAt}|${m.days}`;
    }),
  );

  const sent: string[] = [];
  for (const t of teams) {
    if (autoRenew.has(t.owner.id)) continue;
    const endsAt = t.planExpiresAt!;
    const daysLeft = Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS);
    // The reminder for the nearest day not yet passed: 5 days out, then 1 day out.
    const due = [...REMINDER_DAYS].sort((a, b) => a - b).find((d) => daysLeft <= d);
    if (!due) continue;
    const key = `${t.id}|${endsAt.toISOString()}|${due}`;
    if (sentKeys.has(key)) continue;
    const to = t.contactEmail || t.owner.email;
    const mail = renewalEmail({ ownerName: t.owner.name, teamName: t.brandName || t.name, endsAt, daysLeft, candidates: t._count.candidates, limit: t.candidateLimit });
    try {
      await sendMail({ to, subject: mail.subject, text: mail.text, html: mail.html, template: "team_renewal_reminder" });
    } catch (error) {
      console.error("[team-renewal] email failed", t.id, error);
      continue;
    }
    await writeAuditLog({
      actorUserId: t.owner.id,
      action: "team.renewal_reminder",
      targetType: "team",
      targetId: t.id,
      metadataJson: { teamId: t.id, endsAt: endsAt.toISOString(), days: due },
    }).catch(() => null);
    sent.push(`${t.name} (${due}d)`);
  }
  return { checked: teams.length, sent };
}
