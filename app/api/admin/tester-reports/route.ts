import { requireAdmin } from "src/lib/guards";
import { ok, handleApiError } from "src/lib/api";
import { prisma } from "src/lib/prisma";

// Admin > Test reports: each tester's 30-in-a-row progress per site, and their latest results.
const TESTER_GOAL = 30;
const PROVIDERS = ["linkedin", "naukri", "indeed"] as const;

export async function GET() {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;

    const testers = await prisma.user.findMany({
      where: { isTester: true },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    });
    const ids = testers.map((t) => t.id);
    const [latest, reports] = await Promise.all([
      // The newest result per tester and site carries the current streak.
      prisma.testerReport.findMany({
        where: { userId: { in: ids } },
        distinct: ["userId", "provider"],
        orderBy: { createdAt: "desc" },
        select: { userId: true, provider: true, streak: true, best: true, outcome: true, createdAt: true },
      }),
      prisma.testerReport.findMany({
        where: { userId: { in: ids } },
        orderBy: { createdAt: "desc" },
        take: 300,
        select: {
          id: true, userId: true, provider: true, outcome: true, streak: true, jobUrl: true, title: true,
          company: true, reason: true, pageUrl: true, extVersion: true, createdAt: true,
        },
      }),
    ]);
    const counts = await prisma.testerReport.groupBy({
      by: ["userId", "provider", "outcome"],
      where: { userId: { in: ids } },
      _count: { _all: true },
    });

    const progress = testers.map((t) => ({
      ...t,
      sites: PROVIDERS.map((provider) => {
        const last = latest.find((l) => l.userId === t.id && l.provider === provider);
        const count = (outcome: string) =>
          counts.find((c) => c.userId === t.id && c.provider === provider && c.outcome === outcome)?._count._all ?? 0;
        return {
          provider,
          streak: last?.streak ?? 0,
          best: last?.best ?? 0,
          done: (last?.best ?? 0) >= TESTER_GOAL,
          lastAt: last?.createdAt ?? null,
          applied: count("applied"),
          failed: count("failed") + count("stuck"),
        };
      }),
    }));

    return ok("Tester reports fetched", { goal: TESTER_GOAL, testers: progress, reports });
  } catch (error) {
    return handleApiError(error, "Failed to fetch tester reports");
  }
}
