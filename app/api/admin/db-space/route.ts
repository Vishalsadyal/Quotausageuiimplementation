import { z } from "zod";
import { requireAdmin } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { SPACE_KINDS, countKind, deleteKind, kindByKey, spaceOverview } from "src/lib/db-space";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/admin/db-space: database size, biggest tables, and what each delete button would remove. */
export async function GET() {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const overview = await spaceOverview();
    // One at a time: the database is small (0.25 CU) and these counts read whole tables.
    const counts = [];
    for (const kind of SPACE_KINDS) counts.push(await countKind(kind).catch(() => ({ key: kind.key, days: kind.defaultDays, rows: -1, bytes: 0 })));
    const kinds = SPACE_KINDS.map(({ key, label, detail, table, defaultDays, minDays }) => ({
      key, label, detail, table, defaultDays, minDays, ...counts.find((c) => c.key === key),
    }));
    return ok("Database space", { ...overview, kinds });
  } catch (error) {
    return handleApiError(error, "Failed to read database space");
  }
}

const bodySchema = z.object({
  key: z.string(),
  action: z.enum(["count", "delete"]),
  days: z.number().int().min(0).max(3650).nullable().optional(),
});

/** POST /api/admin/db-space { key, action: "count" | "delete", days }. */
export async function POST(req: Request) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("Invalid request", 400, "VALIDATION_ERROR");
    const kind = kindByKey(parsed.data.key);
    if (!kind) return fail("Unknown kind", 400, "VALIDATION_ERROR");
    if (parsed.data.action === "count") return ok("Counted", await countKind(kind, parsed.data.days));

    const result = await deleteKind(kind, parsed.data.days);
    await writeAuditLog({
      actorUserId: authResult.auth.user.id,
      action: "admin.db_space_cleaned",
      targetType: "database",
      targetId: kind.table,
      metadataJson: result,
    }).catch(() => null);
    return ok(result.finished ? "Deleted" : "Deleted part, click again to continue", { ...result, overview: await spaceOverview() });
  } catch (error) {
    return handleApiError(error, "Failed to delete");
  }
}
