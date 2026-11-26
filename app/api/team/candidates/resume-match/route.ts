import { NextRequest } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { candidateScope, readResumeFile, requireTeamAccess, TeamInputError } from "src/lib/team";
import { applyCandidateResume, assertResumeFile, contactsInText } from "src/lib/team-resume";
import { saveCandidateCvToDrive } from "src/lib/google-drive";
import { matchCvByName, suggestPeople } from "src/lib/cv-name-match";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/team/candidates/resume-match (multipart: resume, finishOnboarding, candidateId?)
 * One CV from a bulk upload: finds whose it is (among this team's candidates) by, in order, the email in it, the
 * mobile number in it, then the name (file name + name at the top of the CV, only when it is a clear fit), then
 * saves it like the single upload. candidateId = the agency picked the person by hand. Not matched = nothing saved;
 * the email/phone found and up to 3 people with a similar name are returned so the agency can pick.
 */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.cv_upload", result.team.id), limit: 400, windowMs: 60 * 60_000 });
    if (rl) return rl;
    const form = await req.formData();
    const file = form.get("resume");
    assertResumeFile(file);
    // The team's candidates are fetched while the CV is read (both take a while).
    const candidatesP = prisma.teamCandidate.findMany({
      where: candidateScope(result),
      select: { id: true, userId: true, targetRoles: true, city: true, experienceYears: true, user: { select: { name: true, email: true, phone: true, resumeFileName: true } } },
    });
    candidatesP.catch(() => null);
    const parsed = await readResumeFile(file);
    // Just the file name (a folder upload can send "Folder/name.pdf").
    const fileName = file.name.split(/[\\/]/).pop() || file.name;
    const found = contactsInText(parsed.text);

    const candidates = await candidatesP;
    const digits = (p: string | null) => String(p || "").replace(/\D/g, "").slice(-10);
    const picked = String(form.get("candidateId") || "");
    let matchedBy: "picked" | "email" | "phone" | "file name" | "name in CV" = "picked";
    let match = picked ? candidates.find((c) => c.id === picked) : undefined;
    if (picked && !match) throw new TeamInputError("Candidate not found", 404, "NOT_FOUND");
    if (!match) {
      match = candidates.find((c) => found.emails.includes(c.user.email.toLowerCase()));
      matchedBy = "email";
    }
    if (!match) {
      match = candidates.find((c) => digits(c.user.phone).length === 10 && found.phones.includes(digits(c.user.phone)));
      matchedBy = "phone";
    }
    const people = candidates.map((c) => ({ id: c.id, name: c.user.name || "" }));
    if (!match) {
      const byName = matchCvByName(fileName, parsed.text, people);
      if (byName?.sure) {
        match = candidates.find((c) => c.id === byName.id);
        matchedBy = byName.how;
      } else {
        const suggest = suggestPeople(fileName, parsed.text, people);
        if (byName) {
          const first = people.find((p) => p.id === byName.id);
          if (first) suggest.unshift(...[first].filter((f) => !suggest.some((x) => x.id === f.id)));
        }
        return ok("No matching candidate", {
          matched: false,
          file: fileName,
          emails: found.emails.slice(0, 3),
          phones: found.phones.slice(0, 3),
          suggestions: suggest.slice(0, 3),
        });
      }
    }
    if (!match) return ok("No matching candidate", { matched: false, file: fileName, emails: [], phones: [], suggestions: [] });
    const r = await applyCandidateResume(match, { name: fileName, size: file.size }, parsed, {
      actorUserId: result.auth.user.id,
      teamId: result.team.id,
      finishOnboarding: form.get("finishOnboarding") !== "false",
    });
    // Bulk upload: the matched candidate's file goes to the company Google Drive (replacing their earlier CV there).
    const drive = await saveCandidateCvToDrive({
      userId: match.userId,
      candidateName: match.user.name || "",
      teamId: result.team.id,
      teamName: result.team.name,
      file,
      actorUserId: result.auth.user.id,
    });
    return ok("CV saved", { matched: true, matchedBy, file: fileName, candidateId: match.id, name: match.user.name, replaced: Boolean(match.user.resumeFileName), ...r, drive });
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to save the CV");
  }
}
