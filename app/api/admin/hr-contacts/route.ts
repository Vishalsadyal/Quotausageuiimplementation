import { Prisma } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { requireAdmin } from "src/lib/guards";
import { handleApiError, ok, parsePagination } from "src/lib/api";
import { istDay } from "src/lib/hr-contacts";

// Admin > HR Contacts: the shared recruiter pool (src/lib/hr-contacts.ts).
// GET ?q=&kind=phone|email&wa=valid|invalid|unknown&userId=&page=
//   summary      pool totals, growth, WhatsApp / email checks, deliveries
//   contributors users who collected the most contacts (HrContactSighting)
//   receivers    Pro Connect users who got contacts (HrContactDelivery) and how many they messaged
//   contacts     the pool, filtered, with who collected each one

const DAY_MS = 24 * 60 * 60 * 1000;
const userSelect = { id: true, name: true, email: true, plan: true } as const;

export async function GET(req: Request) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const url = new URL(req.url);
    const { page, limit, skip } = parsePagination(req, { defaultLimit: 25, maxLimit: 100 });
    const q = (url.searchParams.get("q") || "").trim();
    const kind = url.searchParams.get("kind");
    const wa = url.searchParams.get("wa");
    const userId = (url.searchParams.get("userId") || "").trim();

    const where: Prisma.HrContactWhereInput = {};
    if (kind === "phone" || kind === "email") where.kind = kind;
    if (wa === "valid" || wa === "invalid" || wa === "unknown") Object.assign(where, { kind: "phone", waStatus: wa });
    if (userId) where.sightings = { some: { userId } };
    if (q) {
      where.OR = [
        { value: { contains: q.replace(/^\+/, ""), mode: "insensitive" } },
        { recruiterName: { contains: q, mode: "insensitive" } },
        { company: { contains: q, mode: "insensitive" } },
        { jobTitle: { contains: q, mode: "insensitive" } },
      ];
    }

    const now = Date.now();
    const today = istDay();
    const [
      total, phones, emails, new24h, new7d, waValid, waInvalid, emailValid, removals,
      deliveredTotal, deliveredToday, messagedTotal, privateOutreach,
      contacts, filteredTotal, topContributors, topReceivers, messagedByUser,
    ] = await Promise.all([
      prisma.hrContact.count(),
      prisma.hrContact.count({ where: { kind: "phone" } }),
      prisma.hrContact.count({ where: { kind: "email" } }),
      prisma.hrContact.count({ where: { createdAt: { gte: new Date(now - DAY_MS) } } }),
      prisma.hrContact.count({ where: { createdAt: { gte: new Date(now - 7 * DAY_MS) } } }),
      prisma.hrContact.count({ where: { kind: "phone", waStatus: "valid" } }),
      prisma.hrContact.count({ where: { kind: "phone", waStatus: "invalid" } }),
      prisma.hrContact.count({ where: { kind: "email", emailStatus: "valid" } }),
      prisma.hrContactRemoval.count(),
      prisma.hrContactDelivery.count(),
      prisma.hrContactDelivery.count({ where: { day: today } }),
      prisma.hrContactDelivery.count({ where: { sentAt: { not: null } } }),
      prisma.hROutreachContact.count(),
      prisma.hrContact.findMany({
        where,
        orderBy: { lastSeenAt: "desc" },
        skip,
        take: limit,
        include: {
          sightings: { orderBy: { createdAt: "asc" }, take: 5, select: { createdAt: true, user: { select: userSelect } } },
          _count: { select: { deliveries: true } },
        },
      }),
      prisma.hrContact.count({ where }),
      prisma.hrContactSighting.groupBy({ by: ["userId"], _count: { _all: true }, _max: { createdAt: true }, orderBy: { _count: { userId: "desc" } }, take: 20 }),
      prisma.hrContactDelivery.groupBy({ by: ["userId"], _count: { _all: true }, _max: { createdAt: true }, orderBy: { _count: { userId: "desc" } }, take: 20 }),
      prisma.hrContactDelivery.groupBy({ by: ["userId"], where: { sentAt: { not: null } }, _count: { _all: true } }),
    ]);

    const peopleIds = Array.from(new Set([...topContributors.map((c) => c.userId), ...topReceivers.map((r) => r.userId)]));
    const [people, outreachByUser] = await Promise.all([
      prisma.user.findMany({ where: { id: { in: peopleIds } }, select: userSelect }),
      prisma.hROutreachContact.groupBy({ by: ["userId"], where: { userId: { in: peopleIds } }, _count: { _all: true } }),
    ]);
    const byId = new Map(people.map((p) => [p.id, p]));
    const outreachCount = new Map(outreachByUser.map((o) => [o.userId, o._count._all]));
    const messagedCount = new Map(messagedByUser.map((m) => [m.userId, m._count._all]));

    return ok("HR contacts fetched", {
      summary: {
        total, phones, emails, new24h, new7d, waValid, waInvalid, waUnknown: Math.max(0, phones - waValid - waInvalid),
        emailValid, removals, deliveredTotal, deliveredToday, messagedTotal, privateOutreach,
      },
      contributors: topContributors.map((c) => ({
        user: byId.get(c.userId) || { id: c.userId, name: "(deleted user)", email: "", plan: "free" },
        collected: c._count._all,
        lastAt: c._max.createdAt?.toISOString() || null,
        privateContacts: outreachCount.get(c.userId) || 0,
      })),
      receivers: topReceivers.map((r) => ({
        user: byId.get(r.userId) || { id: r.userId, name: "(deleted user)", email: "", plan: "free" },
        received: r._count._all,
        messaged: messagedCount.get(r.userId) || 0,
        lastAt: r._max.createdAt?.toISOString() || null,
      })),
      contacts: contacts.map((c) => ({
        id: c.id,
        kind: c.kind,
        value: c.value,
        recruiterName: c.recruiterName,
        company: c.company,
        jobTitle: c.jobTitle,
        location: c.location,
        postUrl: c.postUrl,
        waStatus: c.waStatus,
        emailStatus: c.emailStatus,
        seenCount: c.seenCount,
        contributorCount: c.contributorCount,
        deliveries: c._count.deliveries,
        firstSeenAt: c.firstSeenAt.toISOString(),
        lastSeenAt: c.lastSeenAt.toISOString(),
        collectedBy: c.sightings.map((s) => ({ ...s.user, at: s.createdAt.toISOString() })),
      })),
      pagination: { page, limit, total: filteredTotal, totalPages: Math.max(1, Math.ceil(filteredTotal / limit)) },
    });
  } catch (error) {
    return handleApiError(error, "Failed to fetch HR contacts");
  }
}
