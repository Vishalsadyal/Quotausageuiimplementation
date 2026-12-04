import { prisma } from "src/lib/prisma";
import { DETAIL_KEYS, messageDetails, type AboutMe } from "src/lib/hr-message";
import { currencyOfPlace } from "src/lib/salary-money";

/** The user's details for the default recruiter message, from their saved answers and profile. */
export async function aboutMe(userId: string): Promise<AboutMe> {
  const [user, rows] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { email: true, phone: true, currentCity: true, linkedinUrl: true } }),
    prisma.$queryRaw<Array<{ key: string; answer: string | null }>>`
      SELECT DISTINCT ON (1) "metadataJson"->>'questionKey' AS key, "metadataJson"->>'answer' AS answer
      FROM "AuditLog"
      WHERE "actorUserId" = ${userId} AND "action" = 'user.screening_answer_saved' AND "metadataJson"->>'questionKey' = ANY(${DETAIL_KEYS})
      ORDER BY 1, "createdAt" DESC`,
  ]);
  const answers = new Map(rows.map((r) => [r.key, r.answer || ""]));
  const city = user?.currentCity || "";
  const home = currencyOfPlace(city || answers.get("current_city") || "");
  return {
    details: messageDetails(answers, city, !home || home === "INR"),
    contact: [user?.phone, user?.email, /linkedin\.com/i.test(user?.linkedinUrl || "") ? user?.linkedinUrl : ""].filter((v): v is string => Boolean(v)),
  };
}
