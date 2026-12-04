import { NextRequest, NextResponse } from "next/server";
import { prisma } from "src/lib/prisma";
import { getAuthUserFromRequest } from "src/lib/auth";
import { enforceRateLimit } from "src/lib/rate-limit";
import { userRolePhrases } from "src/lib/hr-contacts";
import { buildResumePdf, leadWithRole, resumePdfData } from "src/lib/resume-pdf";
import { isRoleTitle, roleSlug } from "src/lib/resume-version";
import { countResumeOpen, resumeLinkOwner } from "src/lib/resume-link";

export const dynamic = "force-dynamic";

const gone = () => new NextResponse("This resume link is not available.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
// Link previews and crawlers are not recruiters.
const ROBOT = /bot|crawl|spider|preview|whatsapp|facebookexternalhit|slack|telegram|discord|curl|wget|python|google-?imageproxy/i;

/**
 * GET /r/<slug>/<role or "resume">[/<contact code>]: the user's current resume as a PDF, opened in the browser's own viewer (which has
 * the download button). Made from the saved resume each time, so old links always show the latest version.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const [slug = "", version = "", code = ""] = (await params).path;
  if (!/^[a-z]+-[a-z0-9]{10}$/.test(slug)) return gone();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  const limited = await enforceRateLimit({ key: `resume-link:${ip}`, limit: 60, windowMs: 10 * 60_000 });
  if (limited) return limited;
  const userId = await resumeLinkOwner(slug);
  if (!userId) return gone();
  const [user, resume, roles] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, phone: true, currentCity: true, linkedinUrl: true, portfolioUrl: true } }),
    prisma.userResume.findUnique({ where: { userId }, select: { parsedData: true } }),
    version && version !== "resume" ? userRolePhrases(userId) : Promise.resolve([] as string[]),
  ]);
  const data = user && resumePdfData(resume?.parsedData, user);
  if (!data) return gone();
  // Only the user's own roles: a changed address can't put other words on their resume.
  const role = roles.find((r) => isRoleTitle(r) && roleSlug(r) === version);
  const pdf = await buildResumePdf(role ? leadWithRole(data, role) : data);

  if (req.method === "GET" && !ROBOT.test(req.headers.get("user-agent") || "")) {
    // The user looking at their own link is not an open.
    const viewer = req.cookies.has("cp_access_token") || req.cookies.has("cp_refresh_token") ? await getAuthUserFromRequest().catch(() => null) : null;
    if (viewer?.user.id !== userId) await countResumeOpen(userId, slug, /^[a-z0-9]{4,12}$/.test(code) ? code : "", ip).catch(() => null);
  }
  const file = `${data.name.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "") || "My"}_Resume.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${file}"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
