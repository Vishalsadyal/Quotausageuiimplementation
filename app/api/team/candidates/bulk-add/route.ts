import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { emailSchema } from "src/lib/schemas";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { addTeamCandidate, requireTeamAccess, TeamInputError } from "src/lib/team";
import { JOB_SITES, saveJobLogin } from "src/lib/team-logins";
import { writeAuditLog } from "src/lib/audit";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const login = z.object({ username: z.string().trim().max(200).default(""), password: z.string().max(200).default("") });
const row = z.object({
  key: z.string().max(64),
  name: z.string().trim().min(1).max(80),
  email: emailSchema,
  phone: z.string().trim().min(10).max(20),
  targetRoles: z.string().trim().min(1).max(500),
  experienceYears: z.string().trim().min(1).max(20),
  preferredCities: z.string().trim().min(1).max(300),
  noticePeriod: z.string().trim().min(1).max(60),
  currentCtc: z.string().trim().min(1).max(40),
  expectedCtc: z.string().trim().min(1).max(40),
  workMode: z.string().trim().min(1).max(40),
  city: z.string().trim().max(120).default(""),
  consent: z.boolean().default(false),
  logins: z.object({ naukri: login.optional(), linkedin: login.optional(), indeed: login.optional() }).default({}),
});
const schema = z.object({ candidates: z.array(row).min(1).max(100) });

/**
 * POST /api/team/candidates/bulk-add { candidates: [...] } (up to 100 per call, rows without a CV file)
 * One request for many candidates instead of one each: every row is added (new account + team link + answers +
 * job site logins) on the server, 4 at a time, and a result comes back per row (key = the page's row key).
 */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.bulk_add", result.team.id), limit: 60, windowMs: 60 * 60_000 });
    if (rl) return rl;
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return fail("Some rows are missing required fields. Fill them on the page and try again.", 400, "BAD_ROWS");
    const { candidates } = parsed.data;
    const assignTo = result.role === "recruiter" ? result.memberId : null;

    // Room in the plan, checked once for the whole batch.
    const count = await prisma.teamCandidate.count({ where: { teamId: result.team.id } });
    const room = Math.max(0, result.team.candidateLimit - count);

    type Out = { key: string; ok: boolean; code?: string; message?: string; candidateId?: string; loginsFailed?: string[] };
    const out: Out[] = new Array(candidates.length);
    let next = 0;
    let used = 0;
    const worker = async () => {
      while (next < candidates.length) {
        const i = next++;
        const c = candidates[i];
        if (used >= room) {
          out[i] = { key: c.key, ok: false, code: "CANDIDATE_LIMIT", message: `Your plan allows ${result.team.candidateLimit} candidates.` };
          continue;
        }
        used += 1;
        try {
          const { candidate, user } = await addTeamCandidate(result.team, result.auth.user.id, { ...c, email: c.email || "", note: "" }, null, assignTo);
          const loginsFailed: string[] = [];
          for (const site of JOB_SITES) {
            const l = c.logins[site];
            if (!l?.username || !l.password) continue;
            try {
              await saveJobLogin(user.id, site, l.username, l.password);
            } catch {
              loginsFailed.push(site);
            }
          }
          out[i] = { key: c.key, ok: true, candidateId: candidate.id, loginsFailed };
        } catch (e) {
          used -= 1;
          out[i] = e instanceof TeamInputError ? { key: c.key, ok: false, code: e.code, message: e.message } : { key: c.key, ok: false, code: "ERROR", message: "Could not add" };
          if (!(e instanceof TeamInputError)) console.error("[bulk-add] row failed", e);
        }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    await writeAuditLog({
      actorUserId: result.auth.user.id,
      action: "team.candidates_bulk_added",
      targetType: "team",
      targetId: result.team.id,
      metadataJson: { teamId: result.team.id, rows: candidates.length, added: out.filter((o) => o.ok).length },
    }).catch(() => null);
    return ok("Done", { results: out });
  } catch (error) {
    return handleApiError(error, "Failed to add the candidates");
  }
}
