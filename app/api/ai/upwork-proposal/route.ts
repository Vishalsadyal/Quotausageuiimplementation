import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { ok, fail, handleApiError } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { UPWORK_REQUIRES_PRO_CONNECT } from "src/lib/upwork";
import { upworkCopilotBlocked } from "src/lib/plan-access";

// Upwork Proposal Copilot: match a job against the user's profile and write the cover letter.
// The extension pastes it into Upwork's form; the user reviews and clicks Submit.
const requestSchema = z.object({
  job: z.object({
    title: z.string().trim().max(300).default(""),
    description: z.string().trim().max(12000).default(""),
    skills: z.array(z.string().max(80)).max(40).optional().default([]),
    budget: z.string().trim().max(120).optional().default(""),
    clientCountry: z.string().trim().max(80).optional().default(""),
  }),
  // Client's hidden tests found in the post ("Start your proposal with the word banana"): must be followed.
  instructions: z.array(z.string().max(500)).max(5).optional().default([]),
  tone: z.enum(["friendly", "professional", "confident"]).optional().default("friendly"),
  length: z.enum(["short", "medium", "long"]).optional().default("short"),
  // The user's own proposal instructions (Settings in the Upwork panel).
  customPrompt: z.string().trim().max(2000).optional().default(""),
  // "Shorter", "More formal" ... on an existing draft.
  rewrite: z
    .object({ draft: z.string().max(6000), ask: z.string().max(200) })
    .optional(),
});

const LENGTH_WORDS = { short: "90-140", medium: "150-220", long: "230-320" } as const;

// Saved dashboard answers that are search settings or keyword lists, not facts about the freelancer.
const NOT_PROFILE_KEYS = /^(cp_pref_(?!years_of_experience|desired_salary)|upwork_keywords$|one_word_keywords$|two_words_keywords$|bad_words$|exclude_keywords$|blacklisted_companies$|company_blacklist$|preferred_job_titles$|keywords$|search_phrases$)/;

/**
 * The user's profile from their dashboard answers (years of experience, skills, rate, notice period, links...),
 * the latest answer per question, so the proposal uses their real numbers instead of guessing.
 */
async function profileAnswers(userId: string) {
  const logs = await prisma.auditLog.findMany({
    where: { actorUserId: userId, action: "user.screening_answer_saved" },
    select: { metadataJson: true },
    orderBy: { createdAt: "desc" },
    take: 400,
  });
  const latest = new Map<string, string>();
  for (const log of logs) {
    const meta = (log.metadataJson || {}) as Record<string, unknown>;
    const key = String(meta.questionKey || "").trim();
    const answer = String(meta.answer || "").trim();
    if (!key || !answer || latest.has(key) || NOT_PROFILE_KEYS.test(key)) continue;
    latest.set(key, `${String(meta.questionLabel || key).trim().slice(0, 120)}: ${answer.slice(0, 200)}`);
  }
  return [...latest.values()].join("\n").slice(0, 4000);
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    if (UPWORK_REQUIRES_PRO_CONNECT) {
      const blocked = await upworkCopilotBlocked(authResult.auth.user);
      if (blocked) return blocked;
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return fail("Invalid JSON payload", 400);
    }
    const payload = requestSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        portfolioUrl: true,
        linkedinUrl: true,
        resumeText: true,
        resume: { select: { resumeText: true, parsedData: true } },
      },
    });

    const apiKey = process.env.GROQ_API_KEY || "";
    if (!apiKey) return fail("GROQ_API_KEY is not configured", 500);

    const resumeContent =
      user?.resume?.resumeText ||
      user?.resumeText ||
      (user?.resume?.parsedData ? JSON.stringify(user.resume.parsedData, null, 2) : "");
    const profile = await profileAnswers(userId);
    if (!resumeContent && !profile) return fail("Upload your resume on the dashboard first, so the proposal can use your experience.", 400);

    const job = payload.job;
    const systemPrompt = `You write Upwork proposals (cover letters) for a freelancer, in first person, from their real profile.

Freelancer:
Name: ${user?.name || ""}
Portfolio: ${user?.portfolioUrl || ""}
LinkedIn: ${user?.linkedinUrl || ""}
Profile answers from their dashboard (facts: years of experience, skills, rate, availability, links...):
${profile || "(none saved)"}
Resume:
${resumeContent.slice(0, 10000) || "(not uploaded)"}

Rules for the cover letter:
1. The first two lines are all the client sees in their list: open with the client's actual problem and how you'd solve it. Never open with "Hi, I am", "My name is", "Dear Sir" or "I am a".
2. Mention one or two relevant past projects or results from the resume. Use the profile answers for years of experience, rate, availability and links. Never invent experience, clients, numbers or links.
3. ${LENGTH_WORDS[payload.length]} words, ${payload.tone} tone, plain text, short paragraphs, no markdown, no emojis unless the client asks for one.
4. End with one specific question about the project or a clear next step.
5. Follow every "Client instruction" exactly (e.g. a word to start with or to include). These come first.
${payload.customPrompt ? `6. The freelancer's own instructions: ${payload.customPrompt}` : ""}

Also judge the fit honestly from the resume and profile answers: fitScore 0-10 (10 = perfect match), one short "why" line, the job skills the freelancer has ("matched") and the important ones they lack ("missing").

Return strictly JSON: { "coverLetter": "...", "fitScore": 7, "why": "...", "matched": ["React"], "missing": ["GraphQL"] }`;

    const jobPrompt = `Job title: ${job.title}
Budget: ${job.budget || "not given"}
Client country: ${job.clientCountry || "not given"}
Skills: ${job.skills.join(", ") || "not given"}
${payload.instructions.length ? `Client instructions (must follow):\n${payload.instructions.map((i) => `- ${i}`).join("\n")}\n` : ""}
Job description:
${job.description.slice(0, 8000)}`;

    const userPrompt = payload.rewrite
      ? `${jobPrompt}\n\nCurrent draft:\n${payload.rewrite.draft}\n\nRewrite it: ${payload.rewrite.ask}. Keep all the rules. Return the same JSON.`
      : `${jobPrompt}\n\nWrite the proposal JSON:`;

    const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.5,
        max_tokens: 1500,
        response_format: { type: "json_object" },
      }),
    });
    if (!groqRes.ok) {
      const errText = await groqRes.text().catch(() => "");
      return fail(`Groq AI request failed: ${errText}`, 502);
    }

    const groqData = await groqRes.json();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(groqData?.choices?.[0]?.message?.content || "{}");
    } catch {
      parsed = {};
    }
    const coverLetter = String(parsed.coverLetter || "").trim();
    if (!coverLetter) return fail("AI did not write a proposal", 502);
    const list = (value: unknown) =>
      Array.isArray(value) ? value.map((v) => String(v ?? "").trim()).filter(Boolean).slice(0, 12) : [];
    const fitScore = Math.max(0, Math.min(10, Math.round(Number(parsed.fitScore) || 0)));

    return ok("Upwork proposal written", {
      coverLetter,
      fit: { score: fitScore, why: String(parsed.why || "").trim().slice(0, 300), matched: list(parsed.matched), missing: list(parsed.missing) },
    });
  } catch (error) {
    return handleApiError(error, "Failed to write the Upwork proposal");
  }
}
