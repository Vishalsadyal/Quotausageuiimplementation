import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { ok, fail, handleApiError } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { hasHrContacts } from "src/lib/plans";
import {
  DELIVERY_SELECT,
  FREE_DEMO_CONTACTS,
  HR_DAILY_VIEW_CAP,
  HR_PAGE_SIZE,
  pickDemoContacts,
  assignMoreContacts,
  connectOfferFor,
  contactMatchesRole,
  hrPool,
  istDay,
  matchedWhere,
  poolFacets,
  unseenMatching,
  userRoleKeywords,
  userRolePhrases,
  type HrContactFilter,
} from "src/lib/hr-contacts";

import { aboutMe } from "src/lib/hr-message-data";
import { getResumeLink, resumeOpens } from "src/lib/resume-link";
import { contactCode } from "src/lib/resume-version";

export const dynamic = "force-dynamic";

/**
 * GET /api/user/hr-contacts?history=1&more=1&role=&mode=&type=&exp=&location=&q=&exclude=
 *
 * Pro Connect: every pool contact matching their roles (job title or post description), HR_PAGE_SIZE at a
 * time: the first page on open, the next with more=1 (best match first, honouring the filters), up to
 * HR_DAILY_VIEW_CAP a day. With history=1, earlier days too. Other plans: FREE_DEMO_CONTACTS real contacts a
 * day as a free demo, plus a locked preview. Both get `pool`: filter counts over all matching contacts.
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;

    // ?summary=1: only the "N new" count for the dashboard menu (the browser keeps it for hours, so this is rare).
    if (req.nextUrl.searchParams.get("summary")) {
      const pool = await hrPool(userId, await userRolePhrases(userId));
      return ok("HR Contacts summary", { newThisWeek: poolFacets(pool).newThisWeek });
    }

    // Independent reads run together: each round trip to the database costs ~300 ms.
    const day = istDay();
    const [user, rolePhrases, wanted, shownToday, resumeLink, about, opens] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { plan: true, shareOutreachContacts: true, hrContactsDailyEmail: true },
      }),
      userRolePhrases(userId),
      userRoleKeywords(userId),
      prisma.hrContactDelivery.count({ where: { userId, day } }),
      getResumeLink(userId),
      aboutMe(userId), // for the default message
      // "Resume opened 2 times" on the Sent tab.
      req.nextUrl.searchParams.get("sent") ? resumeOpens(userId) : Promise.resolve({} as Record<string, number>),
    ]);
    if (!user) return fail("User not found", 404, "USER_NOT_FOUND");
    const settings = { shareOutreachContacts: user.shareOutreachContacts, dailyEmail: user.hrContactsDailyEmail };

    const pool = await hrPool(userId, rolePhrases);
    const facets = poolFacets(pool);

    if (!hasHrContacts(user.plan)) {
      // Locked: how many fresh contacts match this user's roles, plus a few role/company teasers.
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      // From the pool already in memory: only a count and the 3 demo contacts' rows are read.
      const [freshThisWeek, demoContacts, offer] = await Promise.all([
        prisma.hrContact.count({ where: { lastSeenAt: { gte: since } } }),
        pickDemoContacts(userId, istDay(), { pool, wanted }),
        connectOfferFor(userId),
      ]);
      const matching = pool.filter((c) => c.lastSeenAt >= since);
      const demo = demoContacts.map(({ keywords, ...contact }) => ({
        id: `demo-${contact.id}`,
        day: istDay(),
        sentAt: null,
        contact,
        matchedRoles: rolePhrases.filter((phrase) => contactMatchesRole(keywords, phrase)),
        matchedWhere: matchedWhere(contact.jobTitle, rolePhrases.filter((phrase) => contactMatchesRole(keywords, phrase))),
      }));
      return ok("HR Contacts locked", {
        unlocked: false,
        dailyLimit: HR_DAILY_VIEW_CAP,
        pool: facets,
        offer,
        demoLimit: FREE_DEMO_CONTACTS,
        demo,
        rolePhrases,
        resumeLink,
        about,
        settings,
        preview: {
          freshThisWeek,
          matchingYourRoles: matching.length,
          samples: matching.slice(0, 6).map((c) => ({ jobTitle: c.jobTitle, company: c.company })),
        },
      });
    }

    const params = req.nextUrl.searchParams;
    const filter: HrContactFilter = {
      role: params.get("role") || undefined,
      mode: params.get("mode") || undefined,
      type: params.get("type") || undefined,
      exp: params.get("exp") || undefined,
      location: params.get("location") || undefined,
      q: params.get("q")?.slice(0, 80) || undefined,
      exclude: params.get("exclude")?.slice(0, 300) || undefined,
    };
    if (params.get("more")) {
      await assignMoreContacts(userId, pool, HR_PAGE_SIZE, filter, day, { shownToday, wanted });
    } else if (shownToday < HR_PAGE_SIZE) {
      await assignMoreContacts(userId, pool, HR_PAGE_SIZE - shownToday, {}, day, { shownToday, wanted });
    }
    const [today, history] = await Promise.all([
      prisma.hrContactDelivery.findMany({
        where: { userId, day },
        orderBy: { createdAt: "asc" },
        select: DELIVERY_SELECT,
      }),
      // history=1: earlier days. sent=1: every contact the user messaged, today's too, newest first.
      params.get("history") || params.get("sent")
        ? prisma.hrContactDelivery.findMany({
            where: params.get("sent") ? { userId, sentAt: { not: null } } : { userId, day: { not: day } },
            orderBy: params.get("sent") ? [{ sentAt: "desc" }] : [{ day: "desc" }, { createdAt: "asc" }],
            take: 300,
            select: DELIVERY_SELECT,
          })
        : Promise.resolve([]),
    ]);

    // Which of the user's roles each contact fits (and whether in the job title or only the post), for the cards.
    const withRoles = <T extends { id: string; contact: { keywords: string; jobTitle: string } }>(rows: T[]) =>
      rows.map((row) => {
        const { keywords, ...contact } = row.contact;
        const matchedRoles = rolePhrases.filter((phrase) => contactMatchesRole(keywords, phrase));
        return { ...row, resumeOpens: opens[contactCode(row.id)] || 0, contact, matchedRoles, matchedWhere: matchedWhere(contact.jobTitle, matchedRoles) };
      });

    return ok("HR Contacts", {
      unlocked: true,
      day,
      dailyLimit: HR_DAILY_VIEW_CAP,
      pageSize: HR_PAGE_SIZE,
      viewedToday: today.length,
      // Not yet shown and matching the current filters (what "Load more" can still add).
      available: unseenMatching(pool, filter).length,
      pool: facets,
      settings,
      roles: Array.from(await userRoleKeywords(userId)).slice(0, 12),
      rolePhrases,
      resumeLink,
      about,
      today: withRoles(today),
      history: withRoles(history),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load HR contacts");
  }
}

const settingsSchema = z.object({
  shareOutreachContacts: z.boolean().optional(),
  dailyEmail: z.boolean().optional(),
});

/** PATCH /api/user/hr-contacts  { shareOutreachContacts?, dailyEmail? } */
export async function PATCH(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const body = settingsSchema.parse(await req.json().catch(() => ({})));
    const user = await prisma.user.update({
      where: { id: authResult.auth.user.id },
      data: {
        ...(body.shareOutreachContacts === undefined ? {} : { shareOutreachContacts: body.shareOutreachContacts }),
        ...(body.dailyEmail === undefined ? {} : { hrContactsDailyEmail: body.dailyEmail }),
      },
      select: { shareOutreachContacts: true, hrContactsDailyEmail: true },
    });
    return ok("Settings saved", { settings: { shareOutreachContacts: user.shareOutreachContacts, dailyEmail: user.hrContactsDailyEmail } });
  } catch (error) {
    return handleApiError(error, "Failed to save HR contacts settings");
  }
}
