import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { saveResumeForUser } from "src/lib/resume-store";
import { fillMissingCandidateDetails, readResumeFile, saveCandidateDetails, saveCandidateExperience, saveCandidateRoles, saveCandidateSkills, TeamInputError } from "src/lib/team";
import { readCvFacts } from "src/lib/resume-rules";
import { smartJobTitles } from "src/lib/job-titles-smart";
import { invalidateUserAnswersCache } from "src/lib/screening-cache";

/**
 * Agency uploads a candidate's CV from Team > Candidates (one row, or many CVs matched by email / phone).
 * The CV is read (text + AI), saved to the candidate's account, and roles / city / experience / skills / search
 * keywords are filled from it where still empty. With `finishOnboarding`, the candidate's onboarding is marked done
 * when the CV gave enough (name, phone, job titles), so they go straight to the dashboard and the extension can run.
 * Anything the CV doesn't answer (salary, screening questions) is asked later by the extension, like for anyone.
 */

type Parsed = Awaited<ReturnType<typeof readResumeFile>>;

export async function applyCandidateResume(
  candidate: { id: string; userId: string; targetRoles: string; city: string; experienceYears: string },
  file: { name: string; size: number },
  parsed: Parsed,
  opts: { actorUserId: string; teamId: string; finishOnboarding: boolean },
) {
  // Our own rules, no AI (cost): job title, experience, city, notice, CTC, skills.
  const facts = readCvFacts(parsed.text, file.name);
  await saveResumeForUser(candidate.userId, file, parsed, { ...parsed.extracted, city: facts.city || parsed.extracted.currentCity } as Parameters<typeof saveResumeForUser>[3]);

  // 3-5 search titles: the agency's own first, then from the CV (rules; a tiny cached AI call only if too few).
  const smart = await smartJobTitles({ given: candidate.targetRoles, cvTitle: facts.jobTitle, skills: facts.skills, years: candidate.experienceYears || facts.experienceYears, cvText: parsed.text });
  const roles = smart.titles.join(", ") || candidate.targetRoles || facts.jobTitle;
  const city = candidate.city || facts.city;
  const years = candidate.experienceYears || facts.experienceYears;

  const [, user] = await Promise.all([
    prisma.teamCandidate.update({ where: { id: candidate.id }, data: { targetRoles: roles, city, experienceYears: years } }),
    prisma.user.findUnique({ where: { id: candidate.userId }, select: { name: true, phone: true, currentCity: true, onboardingCompleted: true } }),
  ]);
  // Independent writes (different answer keys) at the same time: a few round trips instead of ~15 in a row.
  await Promise.all([
    city && !user?.currentCity ? prisma.user.update({ where: { id: candidate.userId }, data: { currentCity: city } }) : null,
    roles ? saveCandidateRoles(candidate.userId, roles) : null,
    years ? saveCandidateExperience(candidate.userId, years) : null,
    facts.skills.length ? saveCandidateSkills(candidate.userId, facts.skills) : null,
    // Notice / CTC / work mode only when the CV states them (never guessed here).
    saveCandidateDetails(candidate.userId, { noticePeriod: facts.noticePeriod, currentCtc: facts.currentCtc, expectedCtc: facts.expectedCtc, workMode: facts.workMode }),
    // Where to search: the city in the CV, else the candidate's city; a CV with neither (common) gets "India", the
    // same default as Add candidates, so the candidate isn't stuck at "Add a preferred city". Only when none is set.
    fillMissingCandidateDetails(candidate.userId, { preferredCities: city || user?.currentCity || "India" }),
  ]);
  invalidateUserAnswersCache(candidate.userId);

  let onboarded = Boolean(user?.onboardingCompleted);
  if (opts.finishOnboarding && !onboarded && user?.name?.trim() && user?.phone?.trim() && roles) {
    await prisma.user.update({ where: { id: candidate.userId }, data: { onboardingCompleted: true } });
    await writeAuditLog({
      actorUserId: opts.actorUserId,
      action: "user.onboarding_completed",
      targetType: "user",
      targetId: candidate.userId,
      metadataJson: { by: "team_cv", teamId: opts.teamId },
    }).catch(() => null);
    onboarded = true;
  }
  await writeAuditLog({
    actorUserId: opts.actorUserId,
    action: "team.candidate_cv_uploaded",
    targetType: "user",
    targetId: candidate.userId,
    metadataJson: { teamId: opts.teamId, file: file.name, onboarded },
  }).catch(() => null);
  return { roles, city, experienceYears: years, onboarded, missing: [!roles && "job titles", !user?.phone?.trim() && "phone"].filter(Boolean) as string[] };
}

/** Emails and 10-digit Indian mobile numbers written in a CV, to find whose CV it is. */
export function contactsInText(text: string) {
  const emails = Array.from(new Set((text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).map((e) => e.toLowerCase())));
  const phones = Array.from(
    new Set(
      (text.match(/(?:\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}/g) || []).map((p) => p.replace(/\D/g, "").slice(-10)),
    ),
  );
  return { emails, phones };
}

export function assertResumeFile(file: unknown): asserts file is File {
  if (!(file instanceof File) || !file.size) throw new TeamInputError("Choose a CV file (PDF or DOCX)", 400, "NO_FILE");
}
