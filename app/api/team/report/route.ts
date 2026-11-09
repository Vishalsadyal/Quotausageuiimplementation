import { NextRequest } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError } from "src/lib/api";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { candidateScope, requireTeamAccess } from "src/lib/team";

export const dynamic = "force-dynamic";

const MAX_DAYS = 92;
const MAX_ROWS = 20_000;
const IST_MS = 5.5 * 60 * 60_000;

/** "2026-11-09" as the start of that day in India time. */
function istDate(s: string | null, fallback: Date) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return fallback;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? fallback : new Date(d.getTime() - IST_MS);
}
const istDay = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
const istStamp = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 16).replace("T", " ");

/** One CSV cell: quoted, and spreadsheet formulas made harmless (a leading = + - @ becomes text). */
function cell(v: unknown) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
const line = (cells: unknown[]) => cells.map(cell).join(",");

/**
 * GET /api/team/report?type=summary|applications&from=YYYY-MM-DD&to=YYYY-MM-DD&memberId=<id>|none
 * A CSV made on the fly from the database and streamed to the browser. Nothing is saved on our side.
 * Owners and managers: all candidates (or one staff member's). Recruiters: only their own candidates.
 */
export async function GET(req: NextRequest) {
  try {
    const access = await requireTeamAccess();
    if ("error" in access) return access.error;
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.report", access.team.id), limit: 30, windowMs: 60 * 60_000 });
    if (rl) return rl;

    const q = req.nextUrl.searchParams;
    const type = q.get("type") === "applications" ? "applications" : "summary";
    const today = new Date(Date.now() + IST_MS);
    today.setUTCHours(0, 0, 0, 0);
    const todayStart = new Date(today.getTime() - IST_MS);
    const from = istDate(q.get("from"), new Date(todayStart.getTime() - 6 * 86_400_000));
    const toStart = istDate(q.get("to"), todayStart);
    const to = new Date(toStart.getTime() + 86_400_000); // end of the "to" day (exclusive)
    if (to <= from) return fail("The end date is before the start date", 400, "BAD_RANGE");
    if (to.getTime() - from.getTime() > MAX_DAYS * 86_400_000) return fail(`Pick ${MAX_DAYS} days or fewer`, 400, "RANGE_TOO_LONG");

    const where: Record<string, unknown> = { ...candidateScope(access) };
    const memberId = access.role === "recruiter" ? "" : q.get("memberId") || "";
    if (memberId === "none") where.assignedMemberId = null;
    else if (memberId) where.assignedMemberId = memberId;

    const candidates = await prisma.teamCandidate.findMany({
      where,
      orderBy: { createdAt: "asc" },
      select: {
        userId: true,
        status: true,
        targetRoles: true,
        city: true,
        user: { select: { name: true, email: true, phone: true } },
        assignedMember: { select: { name: true, email: true } },
      },
    });
    const byUser = new Map(candidates.map((c) => [c.userId, c]));
    const userIds = [...byUser.keys()];
    const range = `${istDay(from)}_to_${istDay(new Date(to.getTime() - 1))}`;
    const rows: string[] = [];

    if (type === "summary") {
      const grouped = userIds.length
        ? await prisma.application.groupBy({
            by: ["userId", "status"],
            where: { userId: { in: userIds }, submittedAt: { gte: from, lt: to } },
            _count: { _all: true },
          })
        : [];
      const counts = new Map<string, { submitted: number; skipped: number; failed: number }>();
      for (const g of grouped) {
        const c = counts.get(g.userId) || { submitted: 0, skipped: 0, failed: 0 };
        if (g.status === "submitted" || g.status === "skipped" || g.status === "failed") c[g.status] += g._count._all;
        counts.set(g.userId, c);
      }
      rows.push(line(["Candidate", "Email", "Phone", "Target roles", "City", "Status", "Assigned to", "Applied", "Skipped", "Failed", "From", "To"]));
      for (const c of candidates) {
        const n = counts.get(c.userId) || { submitted: 0, skipped: 0, failed: 0 };
        rows.push(
          line([
            c.user.name,
            c.user.email,
            c.user.phone || "",
            c.targetRoles,
            c.city,
            c.status,
            c.assignedMember ? c.assignedMember.name || c.assignedMember.email : "Unassigned",
            n.submitted,
            n.skipped,
            n.failed,
            istDay(from),
            istDay(new Date(to.getTime() - 1)),
          ]),
        );
      }
    } else {
      const apps = userIds.length
        ? await prisma.application.findMany({
            where: { userId: { in: userIds }, submittedAt: { gte: from, lt: to } },
            orderBy: { submittedAt: "desc" },
            take: MAX_ROWS + 1,
            select: { userId: true, title: true, company: true, status: true, submittedAt: true, metadataJson: true },
          })
        : [];
      rows.push(line(["Date (IST)", "Candidate", "Email", "Assigned to", "Job title", "Company", "Site", "Result", "Job link"]));
      for (const a of apps.slice(0, MAX_ROWS)) {
        const c = byUser.get(a.userId);
        const meta = (a.metadataJson && typeof a.metadataJson === "object" ? a.metadataJson : {}) as Record<string, unknown>;
        rows.push(
          line([
            istStamp(a.submittedAt),
            c?.user.name || "",
            c?.user.email || "",
            c?.assignedMember ? c.assignedMember.name || c.assignedMember.email : "Unassigned",
            a.title || "",
            a.company || "",
            typeof meta.provider === "string" ? meta.provider : "",
            a.status,
            typeof meta.jobUrl === "string" ? meta.jobUrl : "",
          ]),
        );
      }
      if (apps.length > MAX_ROWS) rows.push(line([`Only the latest ${MAX_ROWS} rows are included. Pick fewer days for the rest.`]));
    }

    const name = `${(access.team.brandName || access.team.name || "team").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${type}-${range}.csv`;
    // BOM so Excel opens Indian names and symbols correctly.
    return new Response("﻿" + rows.join("\r\n") + "\r\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error, "Failed to make the report");
  }
}
