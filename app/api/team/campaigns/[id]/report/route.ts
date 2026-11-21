import { NextRequest, NextResponse } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError } from "src/lib/api";
import { requireTeamAccess } from "src/lib/team";
import { PLATFORM_LABEL, refreshCampaign, type CampaignPlatform } from "src/lib/campaigns";

export const dynamic = "force-dynamic";

const MAX_ROWS = 20000;
// CSV cell: quoted, and formulas neutralised (a cell starting with = + - @ would run in Excel).
const cell = (v: unknown) => {
  let s = v instanceof Date ? v.toISOString().replace("T", " ").slice(0, 19) : String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

/**
 * GET /api/team/campaigns/:id/report?type=summary|applications : CSV made on the fly from the database (never stored).
 * summary = one row per candidate x platform; applications = every result in the campaign.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    const { id } = await params;
    const c = await prisma.campaign.findFirst({ where: { id, teamId: result.team.id }, include: { tasks: { orderBy: { createdAt: "asc" } } } });
    if (!c) return fail("Campaign not found", 404, "NOT_FOUND");
    const campaign = await refreshCampaign(c);
    const cands = await prisma.teamCandidate.findMany({ where: { id: { in: campaign.tasks.map((t) => t.candidateId) } }, select: { id: true, user: { select: { name: true, email: true } } } });
    const who = new Map(cands.map((x) => [x.id, x.user]));
    const type = req.nextUrl.searchParams.get("type") === "applications" ? "applications" : "summary";
    const lines: string[] = [];
    const end = campaign.completedAt || new Date();
    const mins = campaign.startedAt ? Math.round((end.getTime() - campaign.startedAt.getTime()) / 60000) : 0;

    if (type === "summary") {
      lines.push([`Campaign`, campaign.name].map(cell).join(","));
      lines.push(["Status", campaign.status].map(cell).join(","));
      lines.push(["Started", campaign.startedAt || ""].map(cell).join(","));
      lines.push(["Finished", campaign.completedAt || ""].map(cell).join(","));
      lines.push(["Duration (minutes)", mins].map(cell).join(","));
      lines.push("");
      lines.push(["Candidate", "Email", "Platform", "Target", "Applied (confirmed)", "Remaining", "Skipped", "Failed", "Task status", "Started", "Finished", "Last error"].map(cell).join(","));
      for (const t of campaign.tasks) {
        const u = who.get(t.candidateId);
        lines.push(
          [u?.name, u?.email, PLATFORM_LABEL[t.platform as CampaignPlatform] || t.platform, t.target, Math.min(t.submitted, t.target), Math.max(0, t.target - t.submitted), t.skipped, t.failed, t.status, t.startedAt || "", t.completedAt || "", t.lastError]
            .map(cell)
            .join(","),
        );
      }
      const sum = (k: "target" | "submitted" | "skipped" | "failed") => campaign.tasks.reduce((n, t) => n + (k === "submitted" ? Math.min(t.submitted, t.target) : t[k]), 0);
      lines.push(["Total", "", "", sum("target"), sum("submitted"), Math.max(0, sum("target") - sum("submitted")), sum("skipped"), sum("failed")].map(cell).join(","));
    } else {
      lines.push(["Date", "Candidate", "Email", "Platform", "Result", "Job title", "Company", "Reason"].map(cell).join(","));
      const started = campaign.tasks.filter((t) => t.startedAt);
      const rows = started.length
        ? await prisma.application.findMany({
            where: { OR: started.map((t) => ({ userId: t.userId, metadataJson: { path: ["provider"], equals: t.platform }, submittedAt: { gte: t.startedAt!, ...(t.completedAt ? { lte: t.completedAt } : {}) } })) },
            orderBy: { submittedAt: "asc" },
            take: MAX_ROWS,
            select: { userId: true, status: true, title: true, company: true, submittedAt: true, metadataJson: true },
          })
        : [];
      const byUser = new Map(campaign.tasks.map((t) => [t.userId, who.get(t.candidateId)]));
      for (const r of rows) {
        const m = (r.metadataJson || {}) as { provider?: string; reason?: string };
        const u = byUser.get(r.userId);
        lines.push([r.submittedAt, u?.name, u?.email, PLATFORM_LABEL[m.provider as CampaignPlatform] || m.provider, r.status, r.title, r.company, m.reason || ""].map(cell).join(","));
      }
    }
    const name = `${campaign.name.replace(/[^\w-]+/g, "-").slice(0, 40) || "campaign"}-${type}.csv`;
    return new NextResponse("﻿" + lines.join("\r\n"), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
    });
  } catch (error) {
    return handleApiError(error, "Failed to make the report");
  }
}
