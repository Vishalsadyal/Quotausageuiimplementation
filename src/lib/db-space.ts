import { prisma } from "src/lib/prisma";

// Admin > Database space: what takes room in the database and buttons to delete rows nobody needs any more.
// Each kind below says exactly what goes and what stays. Rows are deleted in small batches (tables never locked
// for long); a click stops after TIME_BUDGET_MS and says so, a second click carries on.
// The nightly cleanup (src/lib/db-cleanup.ts) already does the job logs, identical answers and old drafts after
// KEEP_DAYS days; here they can be cleared sooner.

/** Neon free plan storage per project. */
export const DB_LIMIT_BYTES = 1024 * 1024 * 1024;

const BATCH = 5000;
const TIME_BUDGET_MS = 50_000;

export type SpaceKind = {
  key: string;
  label: string;
  /** What is deleted and what is kept, shown under the label. */
  detail: string;
  table: string;
  /** null: no age setting (the rule is safe at any age). */
  defaultDays: number | null;
  minDays: number;
  /** SQL condition on alias `t` for the rows to delete, with $1 = cutoff date. */
  where: string;
};

// Applied jobs and the "already applied" ones are never deleted: the extension reads them to avoid applying twice.
const KEEP_JOB = `(t."status" = 'succeeded'
  OR t."criteriaJson"->>'reasonCode' IN ('ALREADY_APPLIED', 'APPLIED_CACHE_HIT')
  OR EXISTS (SELECT 1 FROM "Application" a WHERE a."jobId" = t."id" AND a."status" = 'submitted'))`;

export const SPACE_KINDS: SpaceKind[] = [
  {
    key: "jobLogs",
    label: "Job run logs",
    detail: "Step-by-step logs of each job run. Only the last 24 hours are read (Extension health). Jobs and applications stay.",
    table: "AutoApplyJobLog",
    defaultDays: 2,
    minDays: 1,
    where: `t."createdAt" < $1`,
  },
  {
    key: "duplicateAnswers",
    label: "Repeated screening answers",
    detail: "The same answer to the same question saved again later. The newest copy stays, so every answer is kept.",
    table: "AuditLog",
    defaultDays: null,
    minDays: 0,
    where: `t."action" = 'user.screening_answer_saved' AND t."createdAt" < $1 AND EXISTS (
      SELECT 1 FROM "AuditLog" b
      WHERE b."action" = 'user.screening_answer_saved' AND b."actorUserId" = t."actorUserId" AND b."createdAt" > t."createdAt"
        AND b."metadataJson"->>'questionKey' = t."metadataJson"->>'questionKey'
        AND b."metadataJson"->>'questionLabel' IS NOT DISTINCT FROM t."metadataJson"->>'questionLabel'
        AND b."metadataJson"->>'answer' IS NOT DISTINCT FROM t."metadataJson"->>'answer')`,
  },
  {
    key: "oldDrafts",
    label: "Old onboarding drafts",
    detail: "Earlier autosaves of the onboarding form. Each user's newest draft stays (it is the only one read).",
    table: "AuditLog",
    defaultDays: null,
    minDays: 0,
    where: `t."action" = 'user.onboarding_progress_saved' AND t."createdAt" < $1 AND EXISTS (
      SELECT 1 FROM "AuditLog" b
      WHERE b."action" = 'user.onboarding_progress_saved' AND b."actorUserId" = t."actorUserId" AND b."createdAt" > t."createdAt")`,
  },
  {
    key: "screeningIssues",
    label: "Old screening problem reports",
    detail: "Questions the extension could not answer. Admin > Screening Questions lists them; old ones were already handled or seen.",
    table: "AuditLog",
    defaultDays: 30,
    minDays: 7,
    where: `t."action" = 'user.screening_issue_detected' AND t."createdAt" < $1`,
  },
  {
    key: "skippedApplications",
    label: "Old skipped and failed jobs",
    detail: "Jobs the extension skipped or failed on (never charged). Users stop seeing them in their skipped / failed list. Applied jobs always stay.",
    table: "Application",
    defaultDays: 30,
    minDays: 7,
    where: `t."status" IN ('skipped', 'failed') AND t."createdAt" < $1`,
  },
  {
    key: "unusedJobs",
    label: "Old job records with no application",
    detail: "Job records not applied to (skipped, failed or cancelled). Applied and \"already applied\" jobs always stay, as do their applications.",
    table: "AutoApplyJob",
    defaultDays: 30,
    minDays: 7,
    where: `t."createdAt" < $1 AND t."status" NOT IN ('queued', 'running') AND NOT ${KEEP_JOB}`,
  },
  {
    key: "expiredSessions",
    label: "Expired logins",
    detail: "Login sessions that ended. They can't be used any more.",
    table: "Session",
    defaultDays: 0,
    minDays: 0,
    where: `t."expiresAt" < $1`,
  },
];

export function kindByKey(key: string) {
  return SPACE_KINDS.find((k) => k.key === key) || null;
}

function cutoff(kind: SpaceKind, days: number | null | undefined) {
  const d = kind.defaultDays === null ? 0 : Math.max(kind.minDays, Math.floor(Number(days ?? kind.defaultDays)));
  return { days: kind.defaultDays === null ? null : d, date: new Date(Date.now() - d * 24 * 60 * 60 * 1000) };
}

/** How many rows `kind` would delete now, and roughly how much room they take. */
export async function countKind(kind: SpaceKind, days?: number | null) {
  const c = cutoff(kind, days);
  const rows = await prisma.$queryRawUnsafe<Array<{ n: number; bytes: number }>>(
    `SELECT count(*)::int AS n, coalesce(sum(pg_column_size(t.*)), 0)::float8 AS bytes FROM "${kind.table}" t WHERE ${kind.where}`,
    c.date,
  );
  return { key: kind.key, days: c.days, rows: Number(rows[0]?.n || 0), bytes: Number(rows[0]?.bytes || 0) };
}

/** Deletes in batches until done or out of time. finished:false = click again to go on. */
export async function deleteKind(kind: SpaceKind, days?: number | null) {
  const c = cutoff(kind, days);
  const started = Date.now();
  let deleted = 0;
  let finished = true;
  for (;;) {
    if (Date.now() - started > TIME_BUDGET_MS) {
      finished = false;
      break;
    }
    const n = await prisma.$executeRawUnsafe(
      `DELETE FROM "${kind.table}" WHERE "id" IN (SELECT t."id" FROM "${kind.table}" t WHERE ${kind.where} LIMIT ${BATCH})`,
      c.date,
    );
    deleted += n;
    if (n < BATCH) break;
  }
  // Marks the freed room as reusable for new rows (it does not shrink the file, and it never locks the table).
  if (deleted > 0 && finished) await prisma.$executeRawUnsafe(`VACUUM (ANALYZE) "${kind.table}"`).catch(() => null);
  return { key: kind.key, days: c.days, deleted, finished, ms: Date.now() - started };
}

/** Database size and the biggest tables. */
export async function spaceOverview() {
  const [db, tables] = await Promise.all([
    prisma.$queryRawUnsafe<Array<{ bytes: number }>>(`SELECT pg_database_size(current_database())::float8 AS bytes`),
    prisma.$queryRawUnsafe<Array<{ name: string; bytes: number; rows: number; dead: number }>>(
      `SELECT c.relname AS name, pg_total_relation_size(c.oid)::float8 AS bytes, s.n_live_tup::int AS rows, s.n_dead_tup::int AS dead
       FROM pg_class c JOIN pg_stat_user_tables s ON s.relid = c.oid
       ORDER BY pg_total_relation_size(c.oid) DESC LIMIT 10`,
    ),
  ]);
  return { bytes: Number(db[0]?.bytes || 0), limitBytes: DB_LIMIT_BYTES, tables };
}
