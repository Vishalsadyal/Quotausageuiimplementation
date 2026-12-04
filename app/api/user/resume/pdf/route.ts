import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "src/lib/guards";
import { handleApiError } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { userRolePhrases } from "src/lib/hr-contacts";
import { buildResumePdf, leadWithRole, resumePdfData } from "src/lib/resume-pdf";
import { roleSlug } from "src/lib/resume-version";

export const dynamic = "force-dynamic";

/** GET /api/user/resume/pdf?role=react-developer: the user's own saved resume as a PDF, in the browser's viewer. */
export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const wanted = req.nextUrl.searchParams.get("role");
    const [user, resume, roles] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, phone: true, currentCity: true, linkedinUrl: true, portfolioUrl: true } }),
      prisma.userResume.findUnique({ where: { userId }, select: { parsedData: true } }),
      wanted ? userRolePhrases(userId) : Promise.resolve([] as string[]),
    ]);
    const data = user && resumePdfData(resume?.parsedData, user);
    if (!data) return new NextResponse("Add your skills and some experience, projects or education to your resume first, then save it.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    const role = roles.find((r) => roleSlug(r) === wanted);
    const pdf = await buildResumePdf(role ? leadWithRole(data, role) : data);
    const file = [data.name, role || "", "Resume"].filter(Boolean).join(" ").replace(/[^A-Za-z0-9]+/g, "_");
    return new NextResponse(Buffer.from(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${file}.pdf"`, "cache-control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error, "Failed to create the PDF");
  }
}
