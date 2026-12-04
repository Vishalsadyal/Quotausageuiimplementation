import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { resumePdfData } from "src/lib/resume-pdf";
import { setResumeLink } from "src/lib/resume-link";

/** POST /api/user/resume-link { enabled }: the link to the user's resume PDF for recruiters, on or off. */
export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const { enabled } = z.object({ enabled: z.boolean() }).parse(await req.json());
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, resume: { select: { parsedData: true } } } });
    if (enabled && !resumePdfData(user?.resume?.parsedData, { name: user?.name })) {
      return fail("Your resume needs skills and some experience, projects or education first. Add them on the ATS Resume page.", 400, "RESUME_INCOMPLETE");
    }
    return ok("Resume link saved", { resumeLink: await setResumeLink(userId, user?.name || "", enabled) });
  } catch (error) {
    return handleApiError(error, "Failed to save the resume link");
  }
}
