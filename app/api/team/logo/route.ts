import { NextRequest } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { requireTeamOwner } from "src/lib/team";

export const dynamic = "force-dynamic";

const MAX_BYTES = 150 * 1024;

// PNG, JPEG and WebP only, checked by the file's first bytes (not its name). No SVG: it can carry scripts.
function imageType(b: Buffer): string | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** POST /api/team/logo (multipart: logo) : the white label logo shown on candidates' dashboards. */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamOwner();
    if ("error" in result) return result.error;
    const file = (await req.formData()).get("logo");
    if (!(file instanceof File) || file.size === 0) return fail("Choose a logo image", 400, "FILE_REQUIRED");
    if (file.size > MAX_BYTES) return fail("The logo must be 150 KB or smaller. Try a smaller PNG or JPG.", 400, "FILE_TOO_LARGE");
    const bytes = Buffer.from(await file.arrayBuffer());
    const type = imageType(bytes);
    if (!type) return fail("Use a PNG, JPG or WebP image.", 400, "BAD_TYPE");
    const team = await prisma.team.update({
      where: { id: result.team.id },
      data: { brandLogo: `data:${type};base64,${bytes.toString("base64")}` },
      select: { id: true, updatedAt: true },
    });
    return ok("Logo saved", { logoUrl: `/api/team/logo/${team.id}?v=${team.updatedAt.getTime()}` });
  } catch (error) {
    return handleApiError(error, "Failed to save the logo");
  }
}
