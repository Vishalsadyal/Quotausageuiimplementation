import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { candidateScope, requireTeamAccess } from "src/lib/team";
import { cleanNaukriProfile, generateNaukriProfile, getNaukriDraft, naukriOptimizedAt, saveNaukriDraft } from "src/lib/naukri-profile";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { params: Promise<{ id: string }> };

async function findCandidate(req: NextRequest, id: string) {
  const result = await requireTeamAccess();
  if ("error" in result) return { error: result.error } as const;
  const c = await prisma.teamCandidate.findFirst({ where: { id, ...candidateScope(result) }, select: { id: true, userId: true } });
  if (!c) return { error: fail("Candidate not found", 404, "NOT_FOUND") } as const;
  return { result, c } as const;
}

/** GET : the saved Naukri profile draft and when the extension last filled it on Naukri. */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const f = await findCandidate(req, (await params).id);
    if ("error" in f) return f.error;
    const [draft, done] = await Promise.all([getNaukriDraft(f.c.userId), naukriOptimizedAt([f.c.userId])]);
    return ok("Naukri profile", { draft: draft?.profile ?? null, savedAt: draft?.savedAt ?? null, optimizedAt: done.get(f.c.userId) ?? null });
  } catch (error) {
    return handleApiError(error, "Failed to load the Naukri profile");
  }
}

const saveSchema = z.object({
  action: z.enum(["generate", "save"]),
  profile: z
    .object({
      headline: z.string().max(400).default(""),
      summary: z.string().max(2000).default(""),
      keySkills: z.array(z.string().max(80)).max(40).default([]),
      desiredRole: z.string().max(200).default(""),
      preferredLocations: z.array(z.string().max(80)).max(20).default([]),
      noticePeriod: z.string().max(60).default(""),
    })
    .optional(),
});

/** POST { action: "generate" } writes a new draft from the CV (AI); { action: "save", profile } keeps your edits. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const f = await findCandidate(req, (await params).id);
    if ("error" in f) return f.error;
    const input = saveSchema.parse(await req.json());
    if (input.action === "generate") {
      const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.naukri_generate", f.result.team.id), limit: 200, windowMs: 60 * 60_000 });
      if (rl) return rl;
      try {
        const profile = await generateNaukriProfile(f.c.userId, f.result.auth.user.id);
        return ok("Profile written", { draft: profile });
      } catch (e) {
        return fail(e instanceof Error ? e.message : "Could not write the profile", 400, "GENERATE_FAILED");
      }
    }
    if (!input.profile) return fail("Nothing to save", 400, "NO_PROFILE");
    const profile = cleanNaukriProfile(input.profile);
    await saveNaukriDraft(f.c.userId, profile, f.result.auth.user.id, "edited");
    return ok("Saved", { draft: profile });
  } catch (error) {
    return handleApiError(error, "Failed to save the Naukri profile");
  }
}
