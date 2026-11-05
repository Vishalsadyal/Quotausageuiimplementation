import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { ok, fail, handleApiError } from "src/lib/api";
import { prisma } from "src/lib/prisma";

// Tester mode (User.isTester): the extension reports every applied / failed / stuck apply on LinkedIn,
// Naukri and Indeed. Failures carry the step log and the form's HTML (Admin > Test reports).
const REPORT_DAYS = 30;
const MAX_HTML = 600_000;

const reportSchema = z.object({
  provider: z.enum(["linkedin", "naukri", "indeed"]),
  outcome: z.enum(["applied", "failed", "stuck"]),
  streak: z.number().int().min(0).max(100000),
  best: z.number().int().min(0).max(100000),
  jobUrl: z.string().max(1000).optional().default(""),
  title: z.string().max(300).optional().default(""),
  company: z.string().max(200).optional().default(""),
  reason: z.string().max(2000).optional().default(""),
  pageUrl: z.string().max(1000).optional().default(""),
  stepLog: z.array(z.record(z.string(), z.unknown())).max(400).optional(),
  html: z.string().max(MAX_HTML).optional(),
  extVersion: z.string().max(20).optional().default(""),
});

export async function POST(req: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { isTester: true } });
    if (!user?.isTester) return fail("Tester mode is only for tester accounts", 403, "NOT_TESTER");

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return fail("Invalid JSON payload", 400);
    }
    const r = reportSchema.parse(body);
    const failed = r.outcome !== "applied";
    const report = await prisma.testerReport.create({
      data: {
        userId,
        provider: r.provider,
        outcome: r.outcome,
        streak: r.streak,
        best: r.best,
        jobUrl: r.jobUrl,
        title: r.title,
        company: r.company,
        reason: r.reason,
        pageUrl: r.pageUrl,
        extVersion: r.extVersion,
        // Successes only count toward the streak: the log and HTML are kept for failures.
        ...(failed && r.stepLog ? { stepLog: JSON.parse(JSON.stringify(r.stepLog)) } : {}),
        ...(failed && r.html ? { html: r.html } : {}),
      },
      select: { id: true },
    });
    // Reports hold the tester's filled-in forms: keep 30 days.
    await prisma.testerReport.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - REPORT_DAYS * 86400000) } } });
    return ok("Tester report saved", { id: report.id });
  } catch (error) {
    return handleApiError(error, "Failed to save the tester report");
  }
}
