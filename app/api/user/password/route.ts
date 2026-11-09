import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { requireAuth } from "src/lib/guards";
import { passwordSchema } from "src/lib/schemas";
import { writeAuditLog } from "src/lib/audit";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";

const schema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});

/**
 * POST /api/user/password { currentPassword, newPassword } : change the password from Settings.
 * The current password must be right (10 tries / 15 min). Other devices are logged out; this one stays in.
 * Forgot it (or signed up with Google)? The "Forgot password" email code flow sets a new one.
 */
export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const { user: authUser, sessionId } = authResult.auth;
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "user.password_change", authUser.id), limit: 10, windowMs: 15 * 60_000 });
    if (rl) return rl;

    const input = schema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { id: authUser.id }, select: { id: true, passwordHash: true } });
    if (!user) return fail("User not found", 404, "USER_NOT_FOUND");
    const matches = user.passwordHash ? await bcrypt.compare(input.currentPassword, user.passwordHash) : false;
    if (!matches) return fail("Your current password is not right. Forgot it? Use \"Forgot password\" to get an email code.", 400, "WRONG_PASSWORD");
    if (input.currentPassword === input.newPassword) return fail("Pick a new password that is different from the current one.", 400, "SAME_PASSWORD");

    const passwordHash = await bcrypt.hash(input.newPassword, 10);
    const [, other] = await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      // Log out every other device (a changed password should end sessions someone else may hold).
      prisma.session.updateMany({ where: { userId: user.id, status: "active", ...(sessionId ? { id: { not: sessionId } } : {}) }, data: { status: "revoked" } }),
    ]);
    await writeAuditLog({ actorUserId: user.id, action: "auth.password_changed", targetType: "user", targetId: user.id, metadataJson: { otherSessionsEnded: other.count } }).catch(() => null);
    return ok("Password changed", { otherSessionsEnded: other.count });
  } catch (error) {
    return handleApiError(error, "Failed to change password");
  }
}
