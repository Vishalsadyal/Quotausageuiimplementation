import { NextRequest } from "next/server";
import type { JobStatus } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { createJobSchema } from "src/lib/schemas";
import { fail, handleApiError, ok, parsePagination } from "src/lib/api";
import { requireAuth } from "src/lib/guards";
import { getWalletSummary } from "src/lib/hires";
import { enqueueJob, isQueueConfigured } from "src/lib/queue";
import { writeAuditLog } from "src/lib/audit";
import { processAutoApplyJob } from "src/lib/worker";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({
      key: rateLimitKey(req, "auto_apply.create"),
      limit: 5,
      windowMs: 60_000,
    });
    if (rl) return rl;

    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const payload = createJobSchema.parse(await req.json());

    const userId = authResult.auth.user.id;
    if (process.env.NODE_ENV === "production" && !isQueueConfigured()) {
      return fail("Queue service is not configured", 503, "QUEUE_UNAVAILABLE");
    }

    const wallet = await getWalletSummary(userId);
    if (wallet.spendable < 1) {
      return fail("Insufficient Hires or daily limit reached", 429, "HIRES_EXHAUSTED");
    }

    const consent = await prisma.consentLog.findFirst({
      where: {
        userId,
        consentType: "auto_apply_terms",
      },
      orderBy: { acceptedAt: "desc" },
    });
    if (!consent) return fail("Consent required before auto-apply", 400, "CONSENT_REQUIRED");

    if (payload.idempotencyKey) {
      const existing = await prisma.autoApplyJob.findUnique({
        where: { idempotencyKey: payload.idempotencyKey },
      });
      if (existing && existing.userId === userId) {
        return ok("Job already exists", { job: existing });
      }
    }

    const job = await prisma.autoApplyJob.create({
      data: {
        userId,
        criteriaJson: payload.criteria,
        profileSnapshot: payload.profileSnapshot,
        idempotencyKey: payload.idempotencyKey,
        status: "queued",
      },
    });

    await prisma.autoApplyJobLog.create({
      data: {
        jobId: job.id,
        step: "enqueue",
        message: "Job queued",
      },
    });

    const enqueued = await enqueueJob({ jobId: job.id, userId });
    if (!enqueued) {
      // Fallback for local/dev when queue is not configured.
      processAutoApplyJob(job.id).catch((error) => {
        console.error("background fallback worker failed:", error);
      });
    }

    await writeAuditLog({
      actorUserId: userId,
      action: "auto_apply.job_created",
      targetType: "auto_apply_job",
      targetId: job.id,
      metadataJson: {
        queuedWithRedis: enqueued,
        hiresSpendableAtEnqueue: wallet.spendable,
      },
    });

    return ok("Job queued", { job }, 201);
  } catch (error) {
    return handleApiError(error, "Failed to create auto-apply job");
  }
}

// What the Applications page calls each result.
const STATUS_FILTERS = { submitted: ["succeeded"], failed: ["failed", "dead_letter"], skipped: ["cancelled"] } satisfies Record<string, JobStatus[]>;

// GET /api/auto-apply/jobs?page=1&limit=25&q=react&status=submitted|failed|skipped
// One page of the user's jobs, newest first, plus totals per status over ALL their jobs (the Applications
// page's counters). `q` searches every job (title, company, job id... anywhere in the job's details), not
// just the page on screen.
export async function GET(req: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    // 10 rows a request by default: the Applications page shows 10 per page unless the user picks more.
    const { page, limit, skip } = parsePagination(req, { defaultLimit: 10, maxLimit: 100 });
    const q = String(new URL(req.url).searchParams.get("q") || "").trim().slice(0, 120);

    // Search: case-insensitive match on the job id, its status or anything in its details.
    let searchIds: string[] | null = null;
    if (q) {
      // Escape LIKE wildcards so "100%" or "c_sharp" match literally.
      const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      const rows = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "AutoApplyJob"
        WHERE "userId" = ${userId}
          AND (id ILIKE ${like} OR status::text ILIKE ${like} OR "criteriaJson"::text ILIKE ${like})
      `;
      searchIds = rows.map((r) => r.id);
    }
    const status = new URL(req.url).searchParams.get("status") || "";
    const statuses: JobStatus[] | null = status in STATUS_FILTERS ? STATUS_FILTERS[status as keyof typeof STATUS_FILTERS] : null;
    const where = { userId, ...(searchIds ? { id: { in: searchIds } } : {}), ...(statuses ? { status: { in: statuses } } : {}) };

    const [jobs, total, byStatus] = await Promise.all([
      prisma.autoApplyJob.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          logs: {
            orderBy: { createdAt: "desc" },
            take: 5,
          },
        },
      }),
      prisma.autoApplyJob.count({ where }),
      prisma.autoApplyJob.groupBy({ by: ["status"], where: { userId }, _count: { _all: true } }),
    ]);
    const statusCounts = Object.fromEntries(byStatus.map((row) => [row.status, row._count._all])) as Record<string, number>;
    return ok("Jobs fetched", {
      jobs,
      statusCounts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return handleApiError(error, "Failed to fetch jobs");
  }
}
