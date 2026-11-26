import { NextRequest } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { candidateScope, readResumeFile, requireTeamAccess, TeamInputError } from "src/lib/team";
import { applyCandidateResume, assertResumeFile } from "src/lib/team-resume";
import { saveCandidateCvToDrive } from "src/lib/google-drive";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/team/candidates/:id/resume (multipart: resume, finishOnboarding=true|false)
 * Saves this candidate's CV and fills their profile from it; by default also finishes their onboarding.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.cv_upload", result.team.id), limit: 400, windowMs: 60 * 60_000 });
    if (rl) return rl;
    const { id } = await params;
    const candidate = await prisma.teamCandidate.findFirst({
      where: { id, ...candidateScope(result) },
      select: { id: true, userId: true, targetRoles: true, city: true, experienceYears: true, user: { select: { name: true } } },
    });
    if (!candidate) return fail("Candidate not found", 404, "NOT_FOUND");
    const form = await req.formData();
    const file = form.get("resume");
    assertResumeFile(file);
    const parsed = await readResumeFile(file);
    const r = await applyCandidateResume(candidate, { name: file.name, size: file.size }, parsed, {
      actorUserId: result.auth.user.id,
      teamId: result.team.id,
      finishOnboarding: form.get("finishOnboarding") !== "false",
    });
    // The file itself goes to the company Google Drive (replacing this candidate's earlier CV); the site keeps only the text.
    const drive = await saveCandidateCvToDrive({
      userId: candidate.userId,
      candidateName: candidate.user?.name || "",
      teamId: result.team.id,
      teamName: result.team.name,
      file,
      actorUserId: result.auth.user.id,
    });
    return ok(r.onboarded ? "CV saved, onboarding done" : "CV saved", { candidateId: candidate.id, ...r, drive });
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to save the CV");
  }
}
