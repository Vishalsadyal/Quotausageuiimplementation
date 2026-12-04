import crypto from "crypto";
import { prisma } from "src/lib/prisma";
import { siteUrl } from "src/lib/agency";

// The private resume link a user sends to recruiters: /r/<slug>/<contact code> opens their resume as a PDF.
// Kept as audit-log rows (no table of its own): "resume.link" = created / switched on or off (newest wins),
// "resume.link_opened" = a recruiter opened it.
const LINK = "resume.link";
const OPENED = "resume.link_opened";

export type ResumeLink = { url: string; enabled: boolean };
const enabledIn = (row: { metadataJson: unknown } | null) => (row?.metadataJson as { enabled?: boolean } | null)?.enabled !== false;
const toLink = (row: { targetId: string | null; metadataJson: unknown }): ResumeLink => ({ url: `${siteUrl()}/r/${row.targetId}`, enabled: enabledIn(row) });

const newest = (userId: string) => prisma.auditLog.findFirst({ where: { actorUserId: userId, action: LINK }, orderBy: { createdAt: "desc" }, select: { targetId: true, metadataJson: true } });

export async function getResumeLink(userId: string): Promise<ResumeLink | null> {
  const row = await newest(userId);
  return row?.targetId ? toLink(row) : null;
}

/** Switches the link on (created the first time) or off. Off: it stops working for everyone who has it. */
export async function setResumeLink(userId: string, name: string, enabled: boolean): Promise<ResumeLink> {
  const row = await newest(userId);
  const first = name.toLowerCase().replace(/[^a-z]+/g, " ").trim().split(" ")[0].slice(0, 12) || "resume";
  // 10 random letters and digits: can't be guessed. Lowercase, the site redirects capitals.
  const slug = row?.targetId || `${first}-${Array.from(crypto.randomBytes(10), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("")}`;
  if (row && enabledIn(row) === enabled) return toLink(row);
  return toLink(await prisma.auditLog.create({ data: { actorUserId: userId, action: LINK, targetType: "resume_link", targetId: slug, metadataJson: { enabled } }, select: { targetId: true, metadataJson: true } }));
}

/** Whose resume a link opens, or null (unknown, or switched off). */
export async function resumeLinkOwner(slug: string): Promise<string | null> {
  const row = await prisma.auditLog.findFirst({ where: { action: LINK, targetId: slug }, orderBy: { createdAt: "desc" }, select: { actorUserId: true, metadataJson: true } });
  return row && enabledIn(row) ? row.actorUserId : null;
}

/** One open by a recruiter. The same visitor within 30 minutes (PDF viewers ask twice) counts once. */
export async function countResumeOpen(userId: string, slug: string, code: string, ip: string) {
  const visitor = crypto.createHash("sha256").update(`${slug}:${ip}`).digest("hex").slice(0, 16);
  const since = new Date(Date.now() - 30 * 60_000);
  const again = await prisma.auditLog.findFirst({ where: { action: OPENED, targetId: slug, createdAt: { gte: since }, metadataJson: { path: ["visitor"], equals: visitor } }, select: { id: true } });
  if (!again) await prisma.auditLog.create({ data: { actorUserId: userId, action: OPENED, targetType: "resume_link", targetId: slug, metadataJson: { code, visitor } } });
}

/** How often each contact opened it: contact code -> opens. */
export async function resumeOpens(userId: string): Promise<Record<string, number>> {
  const rows = await prisma.auditLog.findMany({ where: { actorUserId: userId, action: OPENED }, orderBy: { createdAt: "desc" }, take: 1000, select: { metadataJson: true } });
  const opens: Record<string, number> = {};
  for (const r of rows) {
    const code = String((r.metadataJson as { code?: string } | null)?.code || "");
    if (code) opens[code] = (opens[code] || 0) + 1;
  }
  return opens;
}
