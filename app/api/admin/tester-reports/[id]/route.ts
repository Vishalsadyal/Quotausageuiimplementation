import { requireAdmin } from "src/lib/guards";
import { ok, fail, handleApiError } from "src/lib/api";
import { prisma } from "src/lib/prisma";

type RouteParams = { params: Promise<{ id: string }> };

// One tester report with its step log and the form's HTML.
export async function GET(_req: Request, context: RouteParams) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const { id } = await context.params;
    const report = await prisma.testerReport.findUnique({
      where: { id },
      include: { user: { select: { name: true, email: true } } },
    });
    if (!report) return fail("Report not found", 404, "NOT_FOUND");
    return ok("Tester report fetched", { report });
  } catch (error) {
    return handleApiError(error, "Failed to fetch the tester report");
  }
}

export async function DELETE(_req: Request, context: RouteParams) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const { id } = await context.params;
    await prisma.testerReport.delete({ where: { id } }).catch(() => null);
    return ok("Tester report deleted");
  } catch (error) {
    return handleApiError(error, "Failed to delete the tester report");
  }
}
