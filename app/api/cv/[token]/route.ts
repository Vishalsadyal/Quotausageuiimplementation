import { NextResponse } from "next/server";
import { downloadCandidateCv, readCvLink } from "src/lib/google-drive";

export const dynamic = "force-dynamic";

/**
 * GET /api/cv/<signed token> : one candidate's CV file from the company Google Drive.
 * The token comes from createCvLink (src/lib/google-drive.ts): the extension's 1-hour link for uploading the CV on
 * Naukri, or an agency's 7-day share link. Expired / changed tokens get 404.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const userId = readCvLink(token);
  if (!userId) return new NextResponse("This CV link has expired or is not valid.", { status: 404, headers: { "cache-control": "no-store" } });
  try {
    const file = await downloadCandidateCv(userId);
    if (!file) return new NextResponse("No CV file found.", { status: 404, headers: { "cache-control": "no-store" } });
    return new NextResponse(new Uint8Array(file.bytes), {
      status: 200,
      headers: {
        "content-type": file.cv.mime,
        "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.cv.name)}`,
        "cache-control": "private, no-store",
        "x-robots-tag": "noindex, nofollow",
      },
    });
  } catch {
    return new NextResponse("Could not load the CV right now.", { status: 502, headers: { "cache-control": "no-store" } });
  }
}
