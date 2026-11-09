import { NextRequest, NextResponse } from "next/server";
import { prisma } from "src/lib/prisma";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * GET /api/team/logo/:teamId : a team's white label logo (shown on its candidates' dashboards). Logos are not
 * secret. Only PNG / JPEG / WebP are ever stored (checked on upload). Cached; the ?v= in the address changes on edit.
 */
export async function GET(_req: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const team = await prisma.team.findUnique({ where: { id }, select: { brandLogo: true } }).catch(() => null);
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(team?.brandLogo || "");
  if (!match) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(Buffer.from(match[2], "base64")), {
    headers: {
      "content-type": match[1],
      "cache-control": "public, max-age=86400, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
