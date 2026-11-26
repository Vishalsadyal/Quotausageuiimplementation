import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { groqChat, hasGroqKey, LONG_OUTPUT_MODELS } from "src/lib/groq";

/**
 * Naukri profile optimizer. From the candidate's CV and job titles the AI writes the parts of a Naukri profile
 * that recruiters search on: resume headline, profile summary and key skills (+ desired role / locations / notice).
 * The agency (or candidate) reviews it on the website; the extension then fills it on naukri.com/mnjuser/profile
 * and the person clicks Save on Naukri themselves.
 *
 * Stored in AuditLog (no new table), newest wins:
 *   naukri.profile_draft      { profile }            targetId = user id
 *   naukri.profile_optimized  { fields: [...] }      targetId = user id   (reported by the extension)
 */

export const NAUKRI_LIMITS = { headline: 250, summary: 1000, skills: 20, skill: 50 } as const;

export type NaukriProfile = {
  headline: string;
  summary: string;
  keySkills: string[];
  desiredRole: string;
  preferredLocations: string[];
  noticePeriod: string;
};

const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function cleanNaukriProfile(p: Partial<NaukriProfile>): NaukriProfile {
  const skills = Array.from(
    new Set((Array.isArray(p.keySkills) ? p.keySkills : String(p.keySkills || "").split(",")).map((s) => clip(s, NAUKRI_LIMITS.skill)).filter(Boolean)),
  ).slice(0, NAUKRI_LIMITS.skills);
  const locs = (Array.isArray(p.preferredLocations) ? p.preferredLocations : String(p.preferredLocations || "").split(","))
    .map((s) => clip(s, 60))
    .filter(Boolean)
    .slice(0, 10);
  return {
    headline: clip(p.headline, NAUKRI_LIMITS.headline),
    // Summary keeps its line breaks (paragraphs), only trims spaces.
    summary: String(p.summary ?? "").replace(/[ \t]+/g, " ").trim().slice(0, NAUKRI_LIMITS.summary),
    keySkills: skills,
    desiredRole: clip(p.desiredRole, 100),
    preferredLocations: locs,
    noticePeriod: clip(p.noticePeriod, 40),
  };
}

async function readAnswer(userId: string, keys: string[]) {
  const row = await prisma.auditLog.findFirst({
    where: { actorUserId: userId, action: "user.screening_answer_saved", targetId: { in: keys } },
    orderBy: { createdAt: "desc" },
    select: { metadataJson: true },
  });
  return String((row?.metadataJson as { answer?: string } | null)?.answer || "").trim();
}

const SYSTEM = `You write Naukri.com profiles that rank in recruiter searches in India. Reply with JSON only:
{"headline": string, "summary": string, "keySkills": string[], "desiredRole": string, "preferredLocations": string[], "noticePeriod": string}
Rules:
- headline: max 250 characters. "<Role> | <years> yrs | <top 3-4 skills> | <domain or strength>". No first person, no emojis.
- summary: 600-1000 characters, 2-3 short paragraphs, first person is fine, concrete: years, stack, domains, achievements with numbers when the CV has them. No made-up facts.
- keySkills: 10-20 skills recruiters search for, most important first, exact common names (e.g. "Spring Boot", "AWS", "Selenium"). Only skills the CV supports.
- desiredRole: the main job title they want.
- preferredLocations: Indian cities from the CV / preferences (max 5), else [].
- noticePeriod: only if the CV or preferences say it (e.g. "Immediate", "30 days"), else "".`;

/** Writes a fresh draft from the CV (needs the CV text). Throws when there is no CV or the AI is unavailable. */
export async function generateNaukriProfile(userId: string, actorUserId: string) {
  const [user, resume, roles, skills, years, locations, notice] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, currentCity: true } }),
    prisma.userResume.findUnique({ where: { userId }, select: { resumeText: true } }),
    readAnswer(userId, ["cp_pref_search_terms", "preferred_job_titles"]),
    readAnswer(userId, ["core_skills", "skills"]),
    readAnswer(userId, ["years_of_experience", "cp_pref_years_of_experience"]),
    readAnswer(userId, ["cp_pref_search_locations", "preferred_locations"]),
    readAnswer(userId, ["notice_period", "cp_pref_notice_period"]),
  ]);
  if (!resume?.resumeText || resume.resumeText.trim().length < 50) throw new Error("Upload this candidate's CV first; the profile is written from it.");
  if (!hasGroqKey()) throw new Error("AI is not configured on the server (GROQ_API_KEY).");
  const facts = [
    `Name: ${user?.name || ""}`,
    `Wanted job titles: ${roles || "(not set)"}`,
    `Years of experience: ${years || "(not set)"}`,
    `Skills they listed: ${skills || "(not set)"}`,
    `Current city: ${user?.currentCity || ""}`,
    `Preferred locations: ${locations || ""}`,
    `Notice period: ${notice || ""}`,
  ].join("\n");
  const res = await groqChat(
    {
      model: "openai/gpt-oss-120b",
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `${facts}\n\nCV:\n${resume.resumeText.slice(0, 12000)}` },
      ],
      temperature: 0.3,
      max_tokens: 3000,
      response_format: { type: "json_object" },
    },
    { models: LONG_OUTPUT_MODELS },
  );
  if (!res.ok) throw new Error("The AI could not write the profile right now. Try again in a minute.");
  const body = (await res.json().catch(() => null)) as { choices?: Array<{ message?: { content?: string } }> } | null;
  let parsed: Partial<NaukriProfile> = {};
  try {
    parsed = JSON.parse(body?.choices?.[0]?.message?.content || "{}");
  } catch {
    throw new Error("The AI answer could not be read. Try again.");
  }
  const profile = cleanNaukriProfile(parsed);
  if (!profile.headline || !profile.keySkills.length) throw new Error("The AI answer was incomplete. Try again.");
  await saveNaukriDraft(userId, profile, actorUserId, "ai");
  return profile;
}

export async function saveNaukriDraft(userId: string, profile: NaukriProfile, actorUserId: string, source: "ai" | "edited") {
  await writeAuditLog({ actorUserId, action: "naukri.profile_draft", targetType: "user", targetId: userId, metadataJson: { profile, source } });
}

export async function getNaukriDraft(userId: string) {
  const row = await prisma.auditLog.findFirst({
    where: { action: "naukri.profile_draft", targetId: userId },
    orderBy: { createdAt: "desc" },
    select: { metadataJson: true, createdAt: true },
  });
  const p = (row?.metadataJson as { profile?: Partial<NaukriProfile> } | null)?.profile;
  return p ? { profile: cleanNaukriProfile(p), savedAt: row!.createdAt } : null;
}

/** When the extension last filled each user's Naukri profile (user id -> date). */
export async function naukriOptimizedAt(userIds: string[]) {
  const map = new Map<string, Date>();
  if (!userIds.length) return map;
  const rows = await prisma.auditLog.findMany({
    where: { action: "naukri.profile_optimized", targetId: { in: userIds } },
    orderBy: { createdAt: "desc" },
    select: { targetId: true, createdAt: true, metadataJson: true },
  });
  // Optimized = a text part was saved on Naukri (headline / summary / key skills). A CV upload alone doesn't count
  // (a run on 2026-11-26 saved only the CV and was wrongly taken as "optimized", so the profile never got fixed).
  for (const r of rows) {
    const fields = ((r.metadataJson as { fields?: string[] } | null)?.fields || []) as string[];
    if (r.targetId && !map.has(r.targetId) && fields.some((f) => TEXT_FIELDS.has(f))) map.set(r.targetId, r.createdAt);
  }
  return map;
}

const TEXT_FIELDS = new Set(["headline", "summary", "keySkills", "desiredRole", "preferredLocations", "noticePeriod"]);

/** A failed automatic profile attempt in the last 12 hours (the campaign then applies without retrying it). */
export async function naukriProfileFailedRecently(userId: string) {
  const row = await prisma.auditLog.findFirst({
    where: { action: "naukri.profile_attempt_failed", targetId: userId, createdAt: { gte: new Date(Date.now() - 12 * 3600_000) } },
    orderBy: { createdAt: "desc" },
    select: { metadataJson: true },
  });
  return row ? String((row.metadataJson as { reason?: string } | null)?.reason || "the last try failed") : null;
}
