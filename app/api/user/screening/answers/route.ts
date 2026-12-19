import { UPWORK_KEYWORDS_MAX_CHARS } from "src/lib/upwork";
import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { ok, fail, handleApiError, parsePagination } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { CLEARABLE_LIST_ANSWER_KEYS, forcedScreeningAnswerType, LONG_LIST_ANSWER_KEYS, screeningGroupFor, screeningRuleKey } from "src/lib/screening-groups";
import { badAnswerReason, isEchoAnswer } from "src/lib/screening-answer-guard";

// General profile answers: only a question asking that same thing may write them.
const PROFILE_KEYS = new Set(["years_of_experience", "notice_period_days", "notice_period", "current_ctc", "expected_ctc"]);
import { latestAnswerRows } from "src/lib/latest-answers";
import { normalizeSalaryAnswer, SINGLE_ANSWER_KEYS, singleAnswerKindOf, type SingleAnswerKind } from "src/lib/salary-answers";
import {
  AnswerType,
  SourceType,
  CachedAnswerItem,
  getUserAnswersCache,
  setUserAnswersCache,
  invalidateUserAnswersCache,
  CACHE_TTL_MS,
} from "src/lib/screening-cache";

const answerTypeSchema = z.enum(["text", "boolean", "number", "choice", "multiselect"]);
const sourceSchema = z.enum(["manual", "linkedin_import", "resume_parse", "extension_capture", "system"]);

// Answers hold up to 1000 characters. Keyword lists (Upwork keywords, exclude / skip keywords) can have 100+ words, so they may be longer.
const LONG_ANSWER_KEYS = LONG_LIST_ANSWER_KEYS;

const saveAnswerSchema = z
  .object({
    questionKey: z.string().trim().min(1).max(160),
    questionLabel: z.string().trim().min(1).max(500),
    // Empty only for a keyword / skill list being cleared (refine below).
    answer: z.string().trim().max(UPWORK_KEYWORDS_MAX_CHARS),
    answerType: answerTypeSchema.optional().default("text"),
    source: sourceSchema.optional().default("manual"),
    lastUsed: z.string().trim().max(80).optional(),
  })
  .refine((value) => value.answer.length > 0 || CLEARABLE_LIST_ANSWER_KEYS.has(value.questionKey), {
    message: "Answer is required",
    path: ["answer"],
  })
  .refine((value) => LONG_ANSWER_KEYS.has(value.questionKey) || value.answer.length <= 1000, {
    message: "Answer is too long (1000 characters max)",
    path: ["answer"],
  });

const bulkSaveAnswerSchema = z.union([
  saveAnswerSchema,
  z.object({
    answers: z.array(saveAnswerSchema).min(1).max(500),
  }),
  z.array(saveAnswerSchema).min(1).max(500),
]);

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function parseAnswerType(value: unknown): AnswerType {
  const parsed = answerTypeSchema.safeParse(value);
  return parsed.success ? parsed.data : "text";
}

function parseSource(value: unknown): SourceType {
  const parsed = sourceSchema.safeParse(value);
  return parsed.success ? parsed.data : "manual";
}

export async function GET(req: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const { page, limit, skip } = parsePagination(req, { defaultLimit: 1000, maxLimit: 1000 });
    const url = new URL(req.url);
    const scanLimitRaw = Number(url.searchParams.get("scanLimit") || 300);
    const scanLimit = Number.isFinite(scanLimitRaw)
      ? Math.max(50, Math.min(500, Math.floor(scanLimitRaw)))
      : 300;

    const cached = getUserAnswersCache(userId);
    let allAnswers: CachedAnswerItem[];

    if (cached && Date.now() - cached.cachedAtMs < CACHE_TTL_MS) {
      allAnswers = cached.answers;
    } else {
      // Only the newest row per question, all questions (no scan cut-off: older answers used to vanish).
      const logs = await latestAnswerRows(userId);

      const latestByKey = new Map<
        string,
        {
          questionKey: string;
          questionLabel: string;
          answer: string;
          answerType: AnswerType;
          source: SourceType;
          lastUsed: string;
          updatedAt: string;
        }
      >();

      for (const log of logs) {
        const meta = asObject(log.metadataJson);
        if (!meta) continue;
        const questionKey = String(meta.questionKey || "").trim();
        const questionLabel = String(meta.questionLabel || "").trim();
        const answer = String(meta.answer || "").trim();
        if (!questionKey || !questionLabel) continue;
        if (!answer && !CLEARABLE_LIST_ANSWER_KEYS.has(questionKey)) continue;
        if (!latestByKey.has(questionKey)) {
          latestByKey.set(questionKey, {
            questionKey,
            questionLabel,
            answer,
            answerType: parseAnswerType(meta.answerType),
            source: parseSource(meta.source),
            lastUsed: String(meta.lastUsed || "").trim() || log.createdAt.toISOString(),
            updatedAt: log.createdAt.toISOString(),
          });
        }
      }

      allAnswers = Array.from(latestByKey.values());
      setUserAnswersCache(userId, { answers: allAnswers, cachedAtMs: Date.now() });
    }

    const answers = allAnswers.slice(skip, skip + limit);
    return ok("Screening answers fetched", {
      answers,
      pagination: {
        page,
        limit,
        total: allAnswers.length,
        totalPages: Math.ceil(allAnswers.length / limit),
      },
      scanLimit,
    });
  } catch (error) {
    return handleApiError(error, "Failed to fetch screening answers");
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return fail("Invalid or empty JSON body", 400);
    }

    const answersList: Array<{
      questionKey: string;
      questionLabel: string;
      answer: string;
      answerType: AnswerType;
      source: SourceType;
      lastUsed?: string;
    }> = [];

    if (Array.isArray(body)) {
      for (const item of body) {
        const parsed = saveAnswerSchema.safeParse(item);
        if (parsed.success) {
          answersList.push(parsed.data);
        }
      }
    } else {
      const parsed = saveAnswerSchema.safeParse(body);
      if (parsed.success) {
        answersList.push(parsed.data);
      }
    }

    if (!answersList.length) {
      return fail("Invalid answer payload", 400);
    }

    // Never store the question copied back as its answer (it was reused on every later form), a bare unit
    // ("Annually") or a salary with no amount. Typed by the user on the dashboard ("manual") is kept as is.
    const rejected: Array<{ questionKey: string; reason: string }> = [];
    for (let i = answersList.length - 1; i >= 0; i--) {
      const item = answersList[i];
      if (!item.answer && CLEARABLE_LIST_ANSWER_KEYS.has(item.questionKey)) continue; // "Clear all" on a list
      const reason = item.source === "manual" ? (isEchoAnswer(item.questionLabel, item.answer) ? "answer repeats the question" : "") : badAnswerReason(item.questionLabel, item.answer);
      if (reason) {
        rejected.push({ questionKey: item.questionKey, reason });
        answersList.splice(i, 1);
        continue;
      }
      // "How many years of experience in AWS?" saved under the general years_of_experience key replaced the
      // user's real years with 0. A question about one thing keeps its own key.
      if (PROFILE_KEYS.has(item.questionKey) && item.questionLabel && screeningGroupFor(item.questionLabel) !== screeningGroupFor(item.questionKey)) {
        const own = screeningRuleKey(item.questionLabel).slice(0, 160);
        if (own && !PROFILE_KEYS.has(own)) item.questionKey = own;
      }
    }
    if (!answersList.length) {
      return fail(`Answer not saved: ${rejected[0]?.reason || "not a real answer"}`, 422);
    }

    // One answer each for current CTC, expected CTC and the professional summary, whatever the question's wording
    // (src/lib/salary-answers.ts). A picked salary option ("5-8 Lakhs") is not saved: the rule answers those.
    const salaryKinds = new Set<SingleAnswerKind>();
    for (let i = answersList.length - 1; i >= 0; i--) {
      const item = answersList[i];
      const kind = singleAnswerKindOf(item.questionKey) || (item.questionLabel ? singleAnswerKindOf(item.questionLabel) : null);
      if (!kind) continue;
      const salary = kind === "current" || kind === "expected";
      if (salary && (!/\d/.test(item.answer) || item.answerType === "boolean" || item.answerType === "choice" || item.answerType === "multiselect")) {
        answersList.splice(i, 1);
        continue;
      }
      if (kind === "summary" && (item.answerType === "boolean" || item.answerType === "choice")) {
        answersList.splice(i, 1);
        continue;
      }
      if (salary) item.answer = normalizeSalaryAnswer(item.questionLabel, item.answer);
      item.questionKey = SINGLE_ANSWER_KEYS[kind].key;
      item.questionLabel = SINGLE_ANSWER_KEYS[kind].label;
      item.answerType = kind === "exclude" ? "multiselect" : "text";
      salaryKinds.add(kind);
    }
    if (!answersList.length) return ok("Not saved: salary questions use your Current / Expected CTC", { count: 0 });
    // The same salary sent twice in one batch: keep the first (newest-wins order of the batch).
    for (let i = answersList.length - 1; i >= 0; i--) {
      if (answersList.findIndex((a) => a.questionKey === answersList[i].questionKey) !== i) answersList.splice(i, 1);
    }
    if (salaryKinds.size) await removeOtherSalaryAnswers(userId, salaryKinds);

    // A summary or other free-text answer is text, even when it has commas and was sent as multiselect.
    for (const item of answersList) {
      if (forcedScreeningAnswerType(item.questionKey)) item.answerType = "text";
    }

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || undefined;
    const userAgent = req.headers.get("user-agent") || undefined;

    invalidateUserAnswersCache(userId);

    if (answersList.length === 1) {
      const payload = answersList[0];
      await writeAuditLog({
        actorUserId: userId,
        action: "user.screening_answer_saved",
        targetType: "screening_answer",
        targetId: payload.questionKey,
        metadataJson: {
          ...payload,
          lastUsed: payload.lastUsed || new Date().toISOString(),
        },
      });
      return ok("Screening answer saved", { answer: payload });
    }

    if (answersList.length > 1) {
      await prisma.auditLog.createMany({
        data: answersList.map((payload) => ({
          actorUserId: userId,
          action: "user.screening_answer_saved",
          targetType: "screening_answer",
          targetId: payload.questionKey,
          metadataJson: {
            ...payload,
            lastUsed: payload.lastUsed || new Date().toISOString(),
          },
          ipAddress: ip,
          userAgent: userAgent,
        })),
      });
      return ok("Screening answers saved in bulk", { count: answersList.length });
    }

    return fail("No answers provided", 400);
  } catch (error) {
    return handleApiError(error, "Failed to save screening answer");
  }
}

/** Deletes the per-question copies ("What is your current CTC in Lacs", "Summary of experience", ...) of these kinds. */
async function removeOtherSalaryAnswers(userId: string, kinds: Set<SingleAnswerKind>) {
  const rows = await latestAnswerRows(userId).catch(() => []);
  const keep = new Set(Object.values(SINGLE_ANSWER_KEYS).map((k) => k.key));
  const keys = rows.map((r) => r.questionKey).filter((k) => !keep.has(k) && kinds.has(singleAnswerKindOf(k) as SingleAnswerKind));
  if (!keys.length) return;
  await prisma.$executeRaw`
    DELETE FROM "AuditLog"
    WHERE "actorUserId" = ${userId}
      AND "action" = 'user.screening_answer_saved'
      AND trim("metadataJson"->>'questionKey') = ANY(${keys})
  `;
}
