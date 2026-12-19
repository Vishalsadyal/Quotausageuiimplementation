import { NextRequest } from "next/server";
import { salaryKindOf, singleAnswerKindOf, SINGLE_ANSWER_KEYS } from "src/lib/salary-answers";
import { groqChat, hasGroqKey } from "src/lib/groq";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { ok, fail, handleApiError } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { latestAnswerRows } from "src/lib/latest-answers";
import { badAnswerReason } from "src/lib/screening-answer-guard";
import { buildScreeningFacts, foreignPayFacts, ruleAnswer, type ScreeningFacts } from "src/lib/screening-rules";
import { screeningGroupFor, screeningRuleKey } from "src/lib/screening-groups";
import { currencyInText } from "src/lib/salary-money";

const requestSchema = z.object({
  question: z.string().trim().min(1).max(1000),
  questionType: z.string().trim().optional().default("text"),
  options: z.array(z.string()).optional().default([]),
  validationMessage: z.string().trim().optional().default(""),
  // answers LinkedIn already rejected for this field (the extension retries with the next-ranked one)
  avoid: z.array(z.string().max(500)).max(10).optional().default([]),
  // also return up to 3 other plausible answers, best first
  wantAlternatives: z.boolean().optional().default(false),
  // a salary question in another currency (cpForeignSalary in the extension)
  skipSaved: z.boolean().optional().default(false),
  jobContext: z
    .object({
      title: z.string().optional().default(""),
      company: z.string().optional().default(""),
      workLocation: z.string().optional().default(""),
      description: z.string().optional().default(""),
    })
    .optional()
    .default({ title: "", company: "", workLocation: "", description: "" }),
});

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return fail("Invalid JSON payload", 400);
    }

    const payload = requestSchema.parse(body);
    // Some pages pass the question itself (or a placeholder) as an option: the AI then "picked" the question.
    const questionKeyForm = screeningRuleKey(payload.question);
    payload.options = payload.options
      .map((o) => String(o || "").trim())
      .filter((o) => o && screeningRuleKey(o) !== questionKeyForm && !/^select( an)? option$/i.test(o));

    // Load applicant profile and resume from database
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        phone: true,
        currentCity: true,
        linkedinUrl: true,
        portfolioUrl: true,
        resumeText: true,
        resume: {
          select: {
            resumeText: true,
            parsedData: true,
          },
        },
      },
    });

    // The user's saved answers (copied-question answers skipped) and resume -> facts for the rule answers.
    const answerRows = await latestAnswerRows(userId).catch(() => []);
    const savedAnswers: Record<string, string> = {};
    for (const row of answerRows) {
      const answer = String(row.metadataJson?.answer ?? "").trim();
      if (answer && !(row.questionKey in savedAnswers)) savedAnswers[row.questionKey] = answer;
    }
    const parsedResume = (user?.resume?.parsedData && typeof user.resume.parsedData === "object" ? user.resume.parsedData : null) as Parameters<typeof buildScreeningFacts>[2];
    const facts = buildScreeningFacts(savedAnswers, user, parsedResume, String(user?.resume?.resumeText || user?.resumeText || ""));
    const avoidSet = new Set(payload.avoid.map((a) => a.trim().toLowerCase()));

    // 1. Rules from the profile (question groups): same answer on LinkedIn, Naukri and Indeed, no AI guess.
    const rule = ruleAnswer(payload.question, payload.questionType, payload.options, facts, {
      location: payload.jobContext.workLocation,
      description: payload.jobContext.description,
    });
    // The extension skips its saved answers for salary questions in another currency (old ones were not converted).
    // A figure the user typed for exactly this question still wins.
    if (payload.skipSaved && currencyInText(payload.question)) {
      const own = answerRows.find((row) => row.metadataJson?.source === "manual" && screeningRuleKey(String(row.metadataJson?.questionLabel || "")) === questionKeyForm);
      const answer = String(own?.metadataJson?.answer || "").trim();
      if (answer && !avoidSet.has(answer.toLowerCase())) return ok("Your own answer", { answer, alternatives: [], source: "screening_answers" });
    }
    if (rule && !avoidSet.has(rule.answer.toLowerCase()) && !badAnswerReason(payload.question, rule.answer)) {
      // Salary amounts come from the two saved CTC answers: no per-question copy (src/lib/salary-answers.ts).
      if (!rule.jobOnly && !salaryKindOf(payload.question)) await saveGeneratedAnswer(userId, payload.question, rule.answer, payload.options.length ? "choice" : payload.questionType);
      return ok("Screening answer from your profile", { answer: rule.answer, alternatives: [], source: "profile_rule", group: rule.group });
    }

    // Any "summary" question: the user's one professional summary (src/lib/salary-answers.ts).
    const isSummary = singleAnswerKindOf(payload.question) === "summary" && !payload.options.length;
    if (isSummary) {
      const summary = String(savedAnswers[SINGLE_ANSWER_KEYS.summary.key] || "").trim();
      if (summary && !avoidSet.has(summary.toLowerCase())) return ok("Your professional summary", { answer: summary, alternatives: [], source: "screening_answers" });
    }

    // PAN / Aadhaar / date of birth / employee ID: only the user knows these. Never let the AI make one up:
    // the extension then asks the user (pending question).
    if (screeningGroupFor(payload.question) === "ID numbers / personal details") {
      return fail("This question needs your own answer (ID number or personal detail)", 422);
    }

    if (!hasGroqKey()) {
      return fail("GROQ_API_KEY is not configured", 500);
    }

    const resumeContent =
      user?.resume?.resumeText ||
      user?.resumeText ||
      (user?.resume?.parsedData ? JSON.stringify(user.resume.parsedData, null, 2) : "") ||
      "Experienced Software and Web Developer with skills in modern web development frameworks, databases, and full-stack applications.";

    const profileContext = `
Applicant Profile:
Name: ${user?.name || ""}
Email: ${user?.email || ""}
Phone: ${user?.phone || ""}
City/Location: ${user?.currentCity || "Mohali, India"}
LinkedIn: ${user?.linkedinUrl || ""}
Portfolio: ${user?.portfolioUrl || ""}

Applicant Resume & Experience:
${resumeContent.slice(0, 12000)}

${factsForPrompt(facts)}
${foreignPayFacts(payload.question, facts, payload.jobContext.workLocation)}
`;

    const jobInfo = `
Target Job Context:
Job Title: ${payload.jobContext.title || "Job"}
Company: ${payload.jobContext.company || "Company"}
Location: ${payload.jobContext.workLocation || "Remote / Hybrid"}
Job Description Snippet: ${payload.jobContext.description.slice(0, 1500)}
`;

    const isChoice = payload.options.length > 0;
    const optionsText = isChoice
      ? `Available Options (MUST select one exactly as written):\n${payload.options.map((o) => `- "${o}"`).join("\n")}`
      : "";

    const systemPrompt = `You are an AI career copilot answering a job application screening question on behalf of the applicant.
Use the applicant's resume, skills, and background details to provide the most accurate, realistic, and positive answer.

${profileContext}
${jobInfo}

Instructions:
1. For numeric or years-of-experience questions: Return just the number (e.g. 5) or numeric range.
2. For yes/no or multiple choice questions: You MUST select the single best option from the provided options list.
3. For text/textarea questions: Write a direct, professional, first-person response based on the candidate's actual resume (1-3 sentences max).
4. For salary, CTC, notice period and years of experience: use the "Fixed facts" above, in the unit the question asks (LPA, per month, INR). A fresher's current CTC is 0. Never answer "Negotiable" or only a unit ("Annually", "Monthly") when a number is asked.
4b. Never copy the question as the answer. Never claim a skill, tool or years of experience the resume does not show: answer "No" or 0 instead.
5. Return strictly a JSON object: { "answer": "exact answer string", "alternatives": ["second best", "third best"] }
   "alternatives" are other plausible answers in the same format (options must come from the list); use [] if there are none.
6. Never return an answer listed under "Rejected answers": the form already refused it.`;

    const userPrompt = `Screening Question: "${payload.question}"
Question Type: ${payload.questionType}
${optionsText}
${payload.validationMessage ? `Validation Constraint: ${payload.validationMessage}` : ""}
${payload.avoid.length ? `Rejected answers (do not repeat): ${payload.avoid.map((a) => JSON.stringify(a)).join(", ")}` : ""}

Provide the best answer JSON:`;

    const askAi = async (extraAvoid: string[]) => {
      const prompt = extraAvoid.length
        ? `${userPrompt}
Do NOT answer with: ${extraAvoid.map((a) => JSON.stringify(a)).join(", ")} (that repeats the question or is not a real answer).`
        : userPrompt;
      const groqRes = await groqChat({
        model: "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
        temperature: 0.1,
        max_tokens: 500,
        response_format: { type: "json_object" },
      });
      if (!groqRes.ok) {
        const errText = await groqRes.text().catch(() => "");
        return { error: `Groq AI request failed: ${errText}`, answer: "", alternatives: [] as string[] };
      }
      const groqData = await groqRes.json();
      const rawContent = groqData?.choices?.[0]?.message?.content || "";
      let answer = "";
      let alternatives: string[] = [];
      try {
        const parsedJson = JSON.parse(rawContent);
        if (Array.isArray(parsedJson?.alternatives)) {
          alternatives = parsedJson.alternatives.map((a: unknown) => String(a ?? "").trim()).filter(Boolean);
        }
        answer = String(
          parsedJson.answer ||
          parsedJson.response ||
          parsedJson.result ||
          parsedJson.value ||
          parsedJson.text ||
          parsedJson.description ||
          ""
        ).trim();
        if (!answer && typeof parsedJson === "object" && parsedJson !== null) {
          const values = Object.values(parsedJson).filter((v) => typeof v === "string" && (v as string).trim().length > 0);
          if (values.length > 0) answer = String(values[0]).trim();
        }
      } catch {
        answer = rawContent.trim();
      }
      return { error: "", answer, alternatives };
    };

    // 2. AI from the resume. A copied question / unit-only / no-amount salary answer is asked again once, then refused.
    let result = await askAi([]);
    if (result.error) return fail(result.error, 502);
    if (result.answer && badAnswerReason(payload.question, result.answer)) {
      result = await askAi([result.answer]);
      if (result.error) return fail(result.error, 502);
    }
    const answer = result.answer;
    const alternatives = result.alternatives.filter((a) => !badAnswerReason(payload.question, a));
    if (!answer || badAnswerReason(payload.question, answer)) {
      return fail("AI did not generate a valid answer", 502);
    }

    // Auto-save the generated answer so future identical questions are instant
    // Salary: no per-question copy. Summary: kept once, as the professional summary every summary question uses.
    if (isSummary) await saveGeneratedAnswer(userId, SINGLE_ANSWER_KEYS.summary.label, answer, "text", SINGLE_ANSWER_KEYS.summary.key);
    else if (!salaryKindOf(payload.question)) await saveGeneratedAnswer(userId, payload.question, answer, isChoice ? "choice" : payload.questionType);

    const rejected = new Set(payload.avoid.map((a) => a.trim().toLowerCase()));
    const uniqueAlternatives = [...new Set(alternatives)]
      .filter((a) => a.toLowerCase() !== answer.toLowerCase() && !rejected.has(a.toLowerCase()))
      .slice(0, 3);

    return ok("AI screening answer generated", {
      answer,
      alternatives: payload.wantAlternatives ? uniqueAlternatives : [],
      source: "ai_resume",
    });
  } catch (error) {
    return handleApiError(error, "Failed to generate AI screening answer");
  }
}

/** Saves an answer so the same question is instant next time (never a copied question or a non-answer). */
async function saveGeneratedAnswer(userId: string, question: string, answer: string, answerType: string, key?: string) {
  if (badAnswerReason(question, answer)) return;
  await writeAuditLog({
    actorUserId: userId,
    action: "user.screening_answer_saved",
    targetType: "screening_answer",
    targetId: question.slice(0, 100),
    metadataJson: {
      questionKey: key || question.slice(0, 100).toLowerCase().replace(/[^a-z0-9]+/g, "_"),
      questionLabel: question,
      answer,
      answerType,
      source: "system",
      lastUsed: new Date().toISOString(),
    },
  }).catch(() => null);
}

/** The profile facts the AI must use as they are (salary, notice, experience). */
function factsForPrompt(facts: ScreeningFacts) {
  const lines = [
    facts.totalYears !== null ? `Total years of experience: ${facts.totalYears}` : "",
    facts.currentCtc !== null
      ? `Current CTC per year: ${facts.currentCtc}`
      : facts.totalYears !== null && facts.totalYears < 1
        ? "Current CTC per year: 0 (fresher)"
        : "",
    facts.expectedCtc !== null ? `Expected / minimum CTC per year: ${facts.expectedCtc}` : "",
    facts.noticeDays !== null ? `Notice period: ${facts.noticeDays === 0 ? "Immediate joiner (0 days)" : `${facts.noticeDays} days`}` : "",
    facts.employed === false ? "Currently employed: No" : facts.employed ? "Currently employed: Yes" : "",
    facts.city ? `Current city: ${facts.city}` : "",
    facts.willingToRelocate !== null ? `Willing to relocate: ${facts.willingToRelocate ? "Yes" : "No"}` : "",
    facts.workModes.length ? `Work modes wanted: ${facts.workModes.join(", ")}` : "",
    facts.badWords.length ? `Does NOT want (answer No to these): ${facts.badWords.slice(0, 40).join(", ")}` : "",
  ].filter(Boolean);
  return lines.length ? `Fixed facts (always use these exactly):\n${lines.join("\n")}` : "";
}
