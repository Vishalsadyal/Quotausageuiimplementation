import { prisma } from "src/lib/prisma";

// Screening answers are stored as audit-log rows ("user.screening_answer_saved"), one row per save, so a
// user's history grows with every edit (one account had 1,121 rows for 125 answers). Readers used to load
// the newest N rows and keep the first per question in code: slow over a far database link, and any answer
// older than N rows silently disappeared. This asks Postgres for exactly the newest valid row per question.

export type LatestAnswerRow = {
  questionKey: string;
  metadataJson: Record<string, unknown>;
  createdAt: Date;
};

/** Newest saved answer per question key for one user (rows with no label or no answer are skipped). */
export async function latestAnswerRows(userId: string): Promise<LatestAnswerRow[]> {
  const rows = await prisma.$queryRaw<Array<{ questionKey: string; metadataJson: unknown; createdAt: Date }>>`
    SELECT DISTINCT ON (q."questionKey") q."questionKey", q."metadataJson", q."createdAt"
    FROM (
      SELECT trim(a."metadataJson"->>'questionKey') AS "questionKey", a."metadataJson", a."createdAt"
      FROM "AuditLog" a
      WHERE a."actorUserId" = ${userId}
        AND a."action" = 'user.screening_answer_saved'
        AND coalesce(trim(a."metadataJson"->>'questionKey'), '') <> ''
        AND coalesce(trim(a."metadataJson"->>'questionLabel'), '') <> ''
        AND coalesce(trim(a."metadataJson"->>'answer'), '') <> ''
    ) q
    ORDER BY q."questionKey", q."createdAt" DESC
  `;
  return rows
    .map((r) => ({
      questionKey: r.questionKey,
      metadataJson: (r.metadataJson && typeof r.metadataJson === "object" ? r.metadataJson : {}) as Record<string, unknown>,
      createdAt: new Date(r.createdAt),
    }))
    // Newest first, like the old readers, so pages and caps keep the most recent answers.
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
