import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { FREE_TEAM_CANDIDATES } from "src/lib/team-core";
import { teamPurchaseBlocker } from "src/lib/team-plans";

const schema = z.object({ agencyName: z.string().trim().min(2, "Enter your agency name").max(80) });

/**
 * POST /api/team/start { agencyName } : opens the team dashboard on the free agency plan (no payment):
 * up to 3 candidates, each with their own free 3 applications a day. Buying a team plan later upgrades this
 * same team. Does nothing new when the account already has a team.
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.start"), limit: 5, windowMs: 60_000 });
    if (rl) return rl;
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const { agencyName } = schema.parse(await req.json());

    const existing = await prisma.team.findUnique({ where: { ownerId: userId }, select: { id: true } });
    if (existing) return ok("You already have a team dashboard", { teamId: existing.id, created: false, redirect: "/team" });
    const blocker = await teamPurchaseBlocker(userId);
    if (blocker) return fail(blocker, 400, "NOT_ALLOWED");

    const team = await prisma.team.create({
      data: {
        name: agencyName,
        ownerId: userId,
        candidateLimit: FREE_TEAM_CANDIDATES,
        dailyApplyCap: 3,
        planExpiresAt: null, // free agency plan (see isFreeTeam)
        note: "Started free (self-serve)",
      },
    });
    await writeAuditLog({ actorUserId: userId, action: "team.started_free", targetType: "team", targetId: team.id, metadataJson: { agencyName } }).catch(() => null);
    return ok("Team dashboard ready", { teamId: team.id, created: true, redirect: "/team" }, 201);
  } catch (error) {
    return handleApiError(error, "Failed to start your agency");
  }
}
