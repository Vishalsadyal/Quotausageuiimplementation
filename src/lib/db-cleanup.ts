import { prisma } from "src/lib/prisma";

// Daily cleanup (cron /api/cron/db-cleanup). Keeps the free Neon database small (on 2026-12-09 the
// database was 491 MB and the site went down). These rows are only useful for a short while. Only rows older than KEEP_DAYS go:
//  - auto-apply job step logs (AutoApplyJobLog): troubleshooting detail; the jobs and applications stay.
//  - screening answers saved again with the very same label + answer (a newer identical row exists). The
//    newest copy stays, so latestAnswerRows() returns exactly what it did before (same content, same rules).
//  - onboarding draft saves that are not the user's newest one (only the newest is read, app/api/user/onboarding).
//  - login sessions that expired more than 30 days ago (a refresh token past expiresAt is refused anyway).
// Deletes run in small batches so tables are never locked for long; a run stops after TIME_BUDGET_MS and the next
// day's run carries on.

// 5 days (was 14 until 2026-12-14): job logs are only read for the last 24 h (Admin > Extension health).
export const KEEP_DAYS = 5;
const BATCH = 5000;
const TIME_BUDGET_MS = 240_000;

const RULES: Array<{ key: string; sql: string }> = [
  {
    key: "autoApplyJobLogs",
    sql: `DELETE FROM "AutoApplyJobLog" WHERE "id" IN (
      SELECT "id" FROM "AutoApplyJobLog" WHERE "createdAt" < now() - make_interval(days => ${KEEP_DAYS}) LIMIT ${BATCH})`,
  },
  {
    key: "duplicateScreeningAnswers",
    sql: `DELETE FROM "AuditLog" WHERE "id" IN (
      SELECT a."id" FROM "AuditLog" a
      WHERE a."action" = 'user.screening_answer_saved'
        AND a."createdAt" < now() - make_interval(days => ${KEEP_DAYS})
        AND EXISTS (
          SELECT 1 FROM "AuditLog" b
          WHERE b."action" = 'user.screening_answer_saved'
            AND b."actorUserId" = a."actorUserId"
            AND b."createdAt" > a."createdAt"
            AND b."metadataJson"->>'questionKey' = a."metadataJson"->>'questionKey'
            AND b."metadataJson"->>'questionLabel' IS NOT DISTINCT FROM a."metadataJson"->>'questionLabel'
            AND b."metadataJson"->>'answer' IS NOT DISTINCT FROM a."metadataJson"->>'answer'
        )
      LIMIT ${BATCH})`,
  },
  {
    key: "oldOnboardingDrafts",
    sql: `DELETE FROM "AuditLog" WHERE "id" IN (
      SELECT a."id" FROM "AuditLog" a
      WHERE a."action" = 'user.onboarding_progress_saved'
        AND a."createdAt" < now() - make_interval(days => ${KEEP_DAYS})
        AND EXISTS (
          SELECT 1 FROM "AuditLog" b
          WHERE b."action" = 'user.onboarding_progress_saved' AND b."actorUserId" = a."actorUserId" AND b."createdAt" > a."createdAt"
        )
      LIMIT ${BATCH})`,
  },
  {
    key: "expiredSessions",
    sql: `DELETE FROM "Session" WHERE "id" IN (
      SELECT "id" FROM "Session" WHERE "expiresAt" < now() - make_interval(days => 30) LIMIT ${BATCH})`,
  },
];

export type CleanupResult = { deleted: Record<string, number>; finished: boolean; ms: number };

export async function runDbCleanup(): Promise<CleanupResult> {
  const started = Date.now();
  const deleted: Record<string, number> = {};
  let finished = true;
  for (const rule of RULES) {
    deleted[rule.key] = 0;
    for (;;) {
      if (Date.now() - started > TIME_BUDGET_MS) {
        finished = false;
        break;
      }
      const n = await prisma.$executeRawUnsafe(rule.sql);
      deleted[rule.key] += n;
      if (n < BATCH) break;
    }
    if (!finished) break;
  }
  return { deleted, finished, ms: Date.now() - started };
}
