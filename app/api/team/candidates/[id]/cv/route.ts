import { NextRequest, NextResponse } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { candidateScope, requireTeamAccess } from "src/lib/team";
import { createCvLink, downloadCandidateCv, driveConfigured, getCandidateCv } from "src/lib/google-drive";

export const dynamic = "force-dynamic";

/**
 * GET /api/team/candidates/:id/cv            -> { cv: { name, size, savedAt } | null, driveConnected }
 * GET /api/team/candidates/:id/cv?download=1 -> the CV file, fetched from the company Google Drive
 * GET /api/team/candidates/:id/cv?link=1     -> { url }: a share link to the CV, valid 7 days
 * The site never stores the file itself (see src/lib/google-drive.ts).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const { id } = await params;
    const candidate = await prisma.teamCandidate.findFirst({ where: { id, ...candidateScope(result) }, select: { userId: true } });
    if (!candidate) return fail("Candidate not found", 404, "NOT_FOUND");

    if (req.nextUrl.searchParams.get("link") === "1") {
      const cv = await getCandidateCv(candidate.userId);
      if (!cv) return fail("No CV file in Google Drive for this candidate", 404, "NO_CV");
      return ok("CV link", { url: createCvLink(req.nextUrl.origin, candidate.userId, 7 * 24 * 60 * 60), expiresInDays: 7 });
    }
    if (req.nextUrl.searchParams.get("download") !== "1") {
      const cv = await getCandidateCv(candidate.userId);
      return ok("CV", {
        driveConnected: driveConfigured(),
        // driveUrl opens the file in Google Drive for the company Google account (it is not shared publicly).
        cv: cv ? { name: cv.name, size: cv.size, savedAt: cv.savedAt, driveUrl: `https://drive.google.com/file/d/${encodeURIComponent(cv.fileId)}/view` } : null,
      });
    }
    const file = await downloadCandidateCv(candidate.userId);
    if (!file) return fail("No CV file in Google Drive for this candidate", 404, "NO_CV");
    return new NextResponse(new Uint8Array(file.bytes), {
      status: 200,
      headers: {
        "content-type": file.cv.mime,
        "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.cv.name)}`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error, "Failed to load the CV");
  }
}
