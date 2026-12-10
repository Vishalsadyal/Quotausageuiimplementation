import crypto from "crypto";
import { EXP_BUCKETS, OTHER_ROLES, excludableTitles, matchesExp, matchesSearch, passesJobFilter, titleExcluded, type HrPoolFacets } from "src/lib/hr-job-filters";
import { promises as dns } from "dns";
import { prisma } from "src/lib/prisma";
import { sendMail } from "src/lib/mail";
import { hasHrContacts, planAmountPaise } from "src/lib/plans";
import { evaluateDiscountForOrder } from "src/lib/discounts";
import { extractJobDetails, stripPostHeader } from "src/lib/hr-job-details";

/**
 * HR Contacts: a shared pool of recruiter contacts (phone / email) that users messaged from public
 * LinkedIn hiring posts. Pro Connect users get DAILY_LIMIT new contacts a day, matched to their
 * target roles, and an email with the same list.
 *
 *   recordContactFromOutreach  capture on every paid send (if the user shares)
 *   setWhatsAppStatus          valid / invalid from real WhatsApp sends
 *   assignDailyContacts        pick today's contacts for a user (idempotent per day)
 *   sendDailyContactsEmail     email today's list
 *   removeContact              recruiter opt-out (keeps only a hash)
 */

// Kept for older callers: the first page size (Pro Connect now sees every matching contact, see HR_PAGE_SIZE).
export const DAILY_LIMIT = 50;
/** A recruiter goes to at most this many users per 7 days, so nobody gets flooded. */
export const WEEKLY_PER_CONTACT_CAP = 25;
/** Contacts not seen again within this window are no longer handed out. */
export const CONTACT_TTL_DAYS = 90;

export type ContactKind = "phone" | "email";

export type OutreachContactMeta = {
  recruiterName?: string;
  company?: string;
  jobTitle?: string;
  location?: string;
  postUrl?: string;
  postSnippet?: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** YYYY-MM-DD in India time: the "day" a delivery belongs to. */
export function istDay(date = new Date()) {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// ── normalising ─────────────────────────────────────────────────────────────

export function normalizeContact(kind: ContactKind, raw: string) {
  if (kind === "phone") {
    const digits = String(raw || "").replace(/\D/g, "");
    return digits.length >= 8 && digits.length <= 15 ? digits : "";
  }
  const email = String(raw || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

export function contactHash(kind: ContactKind, value: string) {
  return crypto.createHash("sha256").update(`${kind}:${value}`).digest("hex");
}

const clip = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const STOP_WORDS = new Set(
  "a an and are as at be by for from has have hiring in is it of on or our the this to we with you your job role roles team position opening openings urgent immediate join looking apply dm share send resume cv".split(" ")
);

/** Lowercase role / skill words used to match contacts to a user's target roles. */
export function roleKeywords(...texts: string[]) {
  const words = new Set<string>();
  for (const text of texts) {
    for (const w of String(text || "").toLowerCase().split(/[^a-z0-9+#.]+/)) {
      const word = w.replace(/^\.+|\.+$/g, "");
      if (word.length >= 2 && !STOP_WORDS.has(word) && !/^\d+$/.test(word)) words.add(word);
    }
  }
  return Array.from(words);
}

/** LinkedIn post link from the post id the extension sends, when it is a real activity URN. */
export function postUrlFromUrn(urn: string) {
  const m = String(urn || "").match(/urn:li:(activity|ugcPost|share):\d+/);
  return m ? `https://www.linkedin.com/feed/update/${m[0]}/` : "";
}

// ── checks ──────────────────────────────────────────────────────────────────

/** Does the email's domain accept mail? Unknown on timeout / DNS trouble (never blocks a send). */
export async function checkEmailDomain(email: string): Promise<"valid" | "invalid" | "unknown"> {
  const domain = email.split("@")[1];
  if (!domain) return "invalid";
  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
    ]);
    return records.length ? "valid" : "invalid";
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    return code === "ENOTFOUND" || code === "ENODATA" ? "invalid" : "unknown";
  }
}

// ── capture ─────────────────────────────────────────────────────────────────

/**
 * Adds (or refreshes) a contact the user just messaged. Skips users who turned sharing off and
 * recruiters who asked to be removed. Never throws: capture must not break a send.
 */
export async function recordContactFromOutreach(input: {
  userId: string;
  kind: ContactKind;
  rawValue: string;
  meta?: OutreachContactMeta;
}) {
  try {
    const value = normalizeContact(input.kind, input.rawValue);
    if (!value) return null;

    const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { shareOutreachContacts: true } });
    if (!user?.shareOutreachContacts) return null;

    const removed = await prisma.hrContactRemoval.findUnique({ where: { valueHash: contactHash(input.kind, value) } });
    if (removed) return null;

    const meta = input.meta || {};
    const postText = stripPostHeader(String(meta.postSnippet || ""));
    const job = extractJobDetails({ jobTitle: clip(meta.jobTitle, 160), postText, location: clip(meta.location, 120) });
    const details = {
      recruiterName: clip(meta.recruiterName, 120),
      company: clip(meta.company, 160),
      jobTitle: clip(job.jobTitle, 160),
      location: clip(job.location, 120),
      // LinkedIn posts / jobs, and Naukri / Indeed job pages (contacts found in a job description).
      postUrl: /^https:\/\/([a-z]+\.)?(linkedin\.com|naukri\.com|indeed\.com)\//.test(String(meta.postUrl || "")) ? clip(meta.postUrl, 500) : "",
      postSnippet: clip(postText, 2000),
      workMode: job.workMode,
      jobType: job.jobType,
    };
    const experience = job.expMin === null ? {} : { expMin: job.expMin, expMax: job.expMax };
    // Only overwrite stored details with non-empty new ones.
    const freshDetails = Object.fromEntries(Object.entries(details).filter(([, v]) => v)) as Partial<typeof details>;
    const keywords = roleKeywords(details.jobTitle, details.postSnippet).slice(0, 60).join(" ");
    const now = new Date();

    const contact = await prisma.hrContact.upsert({
      where: { kind_value: { kind: input.kind, value } },
      create: { kind: input.kind, value, ...details, ...experience, keywords, firstSeenAt: now, lastSeenAt: now },
      update: { ...freshDetails, ...experience, ...(keywords ? { keywords } : {}), lastSeenAt: now, seenCount: { increment: 1 } },
    });

    // skipDuplicates: a contact this user already found is a no-op (a plain create threw + logged a
    // "Unique constraint failed" error for every repeat find).
    const sighting = await prisma.hrContactSighting.createMany({
      data: [{ contactId: contact.id, userId: input.userId, jobTitle: details.jobTitle, postUrl: details.postUrl }],
      skipDuplicates: true,
    });
    if (sighting.count > 0 && contact.seenCount > 1) {
      await prisma.hrContact.update({ where: { id: contact.id }, data: { contributorCount: { increment: 1 } } });
    }

    if (input.kind === "email" && contact.emailStatus === "unknown") {
      const status = await checkEmailDomain(value);
      if (status !== "unknown") await prisma.hrContact.update({ where: { id: contact.id }, data: { emailStatus: status } });
    }
    return contact.id;
  } catch (error) {
    console.error("[hr-contacts] capture failed:", error);
    return null;
  }
}

/** From a real WhatsApp send: "valid" after a message went out, "invalid" when WhatsApp says so. */
export async function setWhatsAppStatus(rawPhone: string, status: "valid" | "invalid") {
  const value = normalizeContact("phone", rawPhone);
  if (!value) return 0;
  const res = await prisma.hrContact.updateMany({ where: { kind: "phone", value }, data: { waStatus: status } });
  return res.count;
}

/** Recruiter opt-out: deletes the contact and blocks it from coming back (only a hash is kept). */
export async function removeContact(kind: ContactKind, rawValue: string) {
  const value = normalizeContact(kind, rawValue);
  if (!value) return false;
  const valueHash = contactHash(kind, value);
  await prisma.hrContactRemoval.upsert({ where: { valueHash }, create: { valueHash }, update: {} });
  await prisma.hrContact.deleteMany({ where: { kind, value } });
  return true;
}

// ── daily assignment ────────────────────────────────────────────────────────

const ROLE_ANSWER_KEYS = ["cp_pref_search_terms", "core_skills", "one_word_keywords", "two_words_keywords"];

/** The user's target roles and skills, from the search profile saved as screening answers. */
export async function userRoleKeywords(userId: string) {
  const rows = await prisma.auditLog.findMany({
    where: { actorUserId: userId, action: "user.screening_answer_saved", targetId: { in: ROLE_ANSWER_KEYS } },
    orderBy: { createdAt: "desc" },
    select: { targetId: true, metadataJson: true },
    take: 40,
  });
  const latest = new Map<string, string>();
  for (const row of rows) {
    if (!row.targetId || latest.has(row.targetId)) continue;
    const answer = (row.metadataJson as { answer?: unknown } | null)?.answer;
    latest.set(row.targetId, Array.isArray(answer) ? answer.join(" ") : String(answer || ""));
  }
  return new Set(roleKeywords(...latest.values()));
}

/** Words that do not tell roles apart ("Developer" fits every tech job): a role match is judged on the rest. */
const GENERIC_ROLE_WORDS = new Set(
  "developer developers engineer engineers programmer executive manager senior junior lead intern associate specialist analyst consultant officer".split(" ")
);

/** Written-together and written-apart spellings meet in the middle ("Frontend" = "Front End", "Node.js" = "Node"). */
const ROLE_WORD_ALIASES: Record<string, string[]> = {
  frontend: ["front", "end"],
  backend: ["back", "end"],
  fullstack: ["full", "stack"],
  "node.js": ["node"],
  nodejs: ["node"],
  "react.js": ["react"],
  reactjs: ["react"],
  "next.js": ["next"],
  nextjs: ["next"],
  "vue.js": ["vue"],
  vuejs: ["vue"],
};

/** Each spelling is replaced by its alias words, so both sides of a comparison end up in the same form. */
function expandRoleWords(words: Iterable<string>) {
  const out = new Set<string>();
  for (const word of words) {
    // hasOwn: a post with the word "constructor" found Object's own constructor here and crashed the page for everyone.
    const aliases = Object.hasOwn(ROLE_WORD_ALIASES, word) ? ROLE_WORD_ALIASES[word] : null;
    if (aliases) aliases.forEach((alias) => out.add(alias));
    else out.add(word);
  }
  return out;
}

/**
 * Does a contact (its stored keywords) fit one of the user's roles, e.g. "Full Stack Web Developer"?
 * Judged on the distinctive words of the role, and two thirds of them must appear, so "Full Stack Developer"
 * fits "Full Stack Web Developer" but "Developer" alone fits nothing.
 */
export function contactMatchesRole(contactKeywords: string, phrase: string) {
  const have = expandRoleWords(String(contactKeywords || "").split(" ").filter(Boolean));
  const tokens = Array.from(expandRoleWords(roleKeywords(phrase)));
  if (!tokens.length) return false;
  const distinctive = tokens.filter((t) => !GENERIC_ROLE_WORDS.has(t));
  const pool = distinctive.length ? distinctive : tokens;
  return pool.filter((t) => have.has(t)).length >= Math.ceil((pool.length * 2) / 3);
}

/** The user's target roles as written (search terms first, then core skills), for the role filter. */
export async function userRolePhrases(userId: string, limit = 12) {
  const keys = ["cp_pref_search_terms", "core_skills"];
  const rows = await prisma.auditLog.findMany({
    where: { actorUserId: userId, action: "user.screening_answer_saved", targetId: { in: keys } },
    orderBy: { createdAt: "desc" },
    select: { targetId: true, metadataJson: true },
    take: 20,
  });
  const latest = new Map<string, string[]>();
  for (const row of rows) {
    if (!row.targetId || latest.has(row.targetId)) continue;
    const answer = (row.metadataJson as { answer?: unknown } | null)?.answer;
    latest.set(row.targetId, Array.isArray(answer) ? answer.map(String) : String(answer || "").split(/[,\n;|]+/));
  }
  const seen = new Set<string>();
  const phrases: string[] = [];
  for (const key of keys) {
    for (const raw of latest.get(key) || []) {
      const phrase = raw.replace(/\s+/g, " ").trim().slice(0, 40);
      const id = phrase.toLowerCase();
      if (phrase.length >= 2 && !seen.has(id)) {
        seen.add(id);
        phrases.push(phrase);
      }
    }
  }
  return phrases.slice(0, limit);
}

function scoreContact(
  contact: { keywords: string; waStatus: string; emailStatus: string; kind: string; lastSeenAt: Date; contributorCount: number },
  wanted: Set<string>,
  now: number
) {
  const words = contact.keywords.split(" ").filter(Boolean);
  const matches = wanted.size ? words.filter((w) => wanted.has(w)).length : 0;
  const verified = contact.kind === "phone" ? contact.waStatus === "valid" : contact.emailStatus === "valid";
  const ageDays = (now - contact.lastSeenAt.getTime()) / DAY_MS;
  return Math.min(matches, 6) * 10 + (verified ? 6 : 0) + Math.min(contact.contributorCount, 5) - Math.min(ageDays, 30) * 0.5;
}

/**
 * Pro Connect sees every pool contact that matches their roles (title or post description), not 20 a day:
 * HR_PAGE_SIZE are added when the page opens, "Load more" adds the next HR_PAGE_SIZE (best match first,
 * honouring the page's filters), up to HR_DAILY_VIEW_CAP a day so the pool can't be scraped in one go.
 */
export const HR_PAGE_SIZE = 50;
export const HR_DAILY_VIEW_CAP = Number(process.env.HR_CONTACTS_DAILY_VIEW_CAP || 300);

export type HrContactFilter = { role?: string; mode?: string; type?: string; exp?: string; location?: string; q?: string; exclude?: string };

type PoolContact = {
  id: string;
  kind: string;
  keywords: string;
  jobTitle: string;
  company: string;
  recruiterName: string;
  postUrl: string;
  workMode: string;
  jobType: string;
  expMin: number | null;
  expMax: number | null;
  location: string;
  waStatus: string;
  emailStatus: string;
  lastSeenAt: Date;
  contributorCount: number;
  delivered: boolean;
  weekDeliveries: number;
  roles: string[];
};

/**
 * The contacts this user may see: fresh (CONTACT_TTL_DAYS), not known to be invalid, not ones they found
 * themselves, and matching one of their roles in the job title or post description. With no roles set, all.
 */
// Each user's pool for a minute, so changing a filter or loading more doesn't re-read ~2,000 contacts.
// "Load more" marks the cached rows it hands out as delivered (assignMoreContacts), so the cache stays right.
const POOL_CACHE_MS = 60_000;
const poolCache = new Map<string, { at: number; contacts: PoolContact[] }>();

export async function hrPool(userId: string, rolePhrases: string[]) {
  const cacheKey = `${userId}|${rolePhrases.join("|")}`;
  const cached = poolCache.get(cacheKey);
  if (cached && Date.now() - cached.at < POOL_CACHE_MS) return cached.contacts;

  const now = Date.now();
  // Three flat queries in parallel. Per-contact sub-counts (deliveries to this user, deliveries this week)
  // made this take ~4 s for 2,000 contacts.
  const [rows, mine, weekly] = await Promise.all([
    prisma.hrContact.findMany({
      where: {
        lastSeenAt: { gte: new Date(now - CONTACT_TTL_DAYS * DAY_MS) },
        sightings: { none: { userId } },
        NOT: [{ kind: "phone", waStatus: "invalid" }, { kind: "email", emailStatus: "invalid" }],
      },
      orderBy: { lastSeenAt: "desc" },
      take: 5000,
      select: {
        id: true,
        kind: true,
        keywords: true,
        jobTitle: true,
        company: true,
        recruiterName: true,
        postUrl: true,
        workMode: true,
        jobType: true,
        expMin: true,
        expMax: true,
        location: true,
        waStatus: true,
        emailStatus: true,
        lastSeenAt: true,
        contributorCount: true,
      },
    }),
    prisma.hrContactDelivery.findMany({ where: { userId }, select: { contactId: true } }),
    prisma.hrContactDelivery.groupBy({
      by: ["contactId"],
      where: { createdAt: { gte: new Date(now - 7 * DAY_MS) } },
      _count: { _all: true },
    }),
  ]);
  const delivered = new Set(mine.map((d) => d.contactId));
  const weekCount = new Map(weekly.map((w) => [w.contactId, w._count._all]));

  const contacts: PoolContact[] = [];
  for (const r of rows) {
    const roles = rolePhrases.filter((phrase) => contactMatchesRole(r.keywords, phrase));
    if (rolePhrases.length && !roles.length) continue; // not about any of their roles
    contacts.push({ ...r, delivered: delivered.has(r.id), weekDeliveries: weekCount.get(r.id) || 0, roles });
  }
  poolCache.set(cacheKey, { at: Date.now(), contacts });
  if (poolCache.size > 500) poolCache.delete(poolCache.keys().next().value as string);
  return contacts;
}

function passesContactFilter(c: PoolContact, f: HrContactFilter) {
  if (f.role && (f.role === OTHER_ROLES ? c.roles.length > 0 : !c.roles.includes(f.role))) return false;
  if (f.exclude && titleExcluded(c.jobTitle, f.exclude)) return false;
  if (f.q && !matchesSearch(f.q, [c.jobTitle, c.company, c.recruiterName, c.location, c.keywords])) return false;
  return passesJobFilter(c, { modes: f.mode ? [f.mode] : [], types: f.type ? [f.type] : [], exp: f.exp || "", location: f.location || "" });
}

// Worked out once per loaded pool (it reads every title).
const poolTitles = new WeakMap<PoolContact[], Array<[string, number]>>();

/** Counts for every filter option over the whole pool (shown next to each option, also as a peek to free users). */
export function poolFacets(contacts: PoolContact[]): HrPoolFacets {
  const facets: HrPoolFacets = {
    total: contacts.length,
    roles: {},
    otherRoles: 0,
    modes: {},
    types: {},
    exp: {},
    locations: [],
    titles: poolTitles.get(contacts) || excludableTitles(contacts.map((c) => c.jobTitle)),
    onWhatsApp: 0,
    emails: 0,
    newThisWeek: 0,
  };
  poolTitles.set(contacts, facets.titles);
  const places = new Map<string, number>();
  const weekAgo = Date.now() - 7 * DAY_MS;
  for (const c of contacts) {
    if (c.kind === "phone" && c.waStatus === "valid") facets.onWhatsApp += 1;
    if (c.kind === "email") facets.emails += 1;
    if (c.lastSeenAt.getTime() >= weekAgo) facets.newThisWeek += 1;
    if (!c.roles.length) facets.otherRoles += 1;
    for (const r of c.roles) facets.roles[r] = (facets.roles[r] || 0) + 1;
    if (c.workMode) facets.modes[c.workMode] = (facets.modes[c.workMode] || 0) + 1;
    if (c.jobType) facets.types[c.jobType] = (facets.types[c.jobType] || 0) + 1;
    for (const b of EXP_BUCKETS) if (matchesExp(c, b.key)) facets.exp[b.key] = (facets.exp[b.key] || 0) + 1;
    for (const place of c.location.split(",").map((x) => x.trim()).filter(Boolean)) places.set(place, (places.get(place) || 0) + 1);
  }
  facets.locations = Array.from(places.entries()).sort((a, b) => b[1] - a[1]).slice(0, 30);
  return facets;
}

/** Pool contacts not yet shown to this user that pass the filter (and the weekly per-recruiter cap). */
export function unseenMatching(contacts: PoolContact[], filter: HrContactFilter = {}) {
  return contacts.filter((c) => !c.delivered && c.weekDeliveries < WEEKLY_PER_CONTACT_CAP && passesContactFilter(c, filter));
}

/**
 * Adds up to `count` more contacts to today's list (best match first, honouring the filter), never past
 * HR_DAILY_VIEW_CAP for the day. Returns how many were added.
 */
export async function assignMoreContacts(
  userId: string,
  contacts: PoolContact[],
  count: number,
  filter: HrContactFilter = {},
  day = istDay(),
  // Already known by the caller (saves a database round trip each).
  known: { shownToday?: number; wanted?: Set<string> } = {},
) {
  const already = known.shownToday ?? (await prisma.hrContactDelivery.count({ where: { userId, day } }));
  const room = Math.min(count, HR_DAILY_VIEW_CAP - already);
  if (room <= 0) return 0;
  const wanted = known.wanted ?? (await userRoleKeywords(userId));
  const now = Date.now();
  const picked = unseenMatching(contacts, filter)
    .map((c) => ({ id: c.id, score: scoreContact(c, wanted, now) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, room);
  if (!picked.length) return 0;
  const res = await prisma.hrContactDelivery.createMany({
    data: picked.map((p) => ({ userId, contactId: p.id, day })),
    skipDuplicates: true,
  });
  for (const p of picked) {
    const c = contacts.find((x) => x.id === p.id);
    if (c) c.delivered = true;
  }
  return res.count;
}

/**
 * Today's first page for a Pro Connect user (the daily job and the first page open): tops the day up to
 * HR_PAGE_SIZE matching contacts they have never received. Safe to call repeatedly.
 */
export async function assignDailyContacts(userId: string, day = istDay()) {
  const already = await prisma.hrContactDelivery.count({ where: { userId, day } });
  const need = HR_PAGE_SIZE - already;
  if (need <= 0) return 0;
  const contacts = await hrPool(userId, await userRolePhrases(userId));
  return assignMoreContacts(userId, contacts, need, {}, day);
}

/** Where a matched role was found: the job title, or only the post description. */
export function matchedWhere(jobTitle: string, roles: string[]) {
  const titleWords = roleKeywords(jobTitle).join(" ");
  return Object.fromEntries(roles.map((r) => [r, contactMatchesRole(titleWords, r) ? "title" : "description"])) as Record<string, "title" | "description">;
}

export const DELIVERY_SELECT = {
  id: true,
  day: true,
  sentAt: true,
  contact: {
    select: {
      id: true,
      kind: true,
      value: true,
      recruiterName: true,
      company: true,
      jobTitle: true,
      location: true,
      postUrl: true,
      postSnippet: true,
      workMode: true,
      jobType: true,
      expMin: true,
      expMax: true,
      waStatus: true,
      emailStatus: true,
      lastSeenAt: true,
      contributorCount: true,
      keywords: true, // used to work out which of the user's roles a contact fits; not sent to the browser
    },
  },
} as const;

/** Free plans see this many real contacts a day, so they know what Pro Connect gives. */
export const FREE_DEMO_CONTACTS = 3;

/**
 * Today's free demo contacts for a user without Pro Connect: the best role matches, verified first.
 * Not stored as deliveries, so it never eats into the 20 a day after upgrading. The pick is the same
 * all day (seeded by user + day) and differs between users, so the same recruiters are not shown to everyone.
 */
export async function pickDemoContacts(
  userId: string,
  day = istDay(),
  // The user's pool (hrPool) and role words when the caller has them: then only ~12 full rows are read
  // instead of 300 with their post text (that took ~1.4 s).
  known: { pool?: PoolContact[]; wanted?: Set<string> } = {},
) {
  const now = Date.now();
  if (known.pool) {
    const wanted = known.wanted ?? (await userRoleKeywords(userId));
    const seed = (id: string) => parseInt(crypto.createHash("md5").update(`${userId}:${day}:${id}`).digest("hex").slice(0, 6), 16) / 0xffffff;
    const ranked = known.pool
      .filter((c) => now - c.lastSeenAt.getTime() < 14 * DAY_MS)
      .map((c) => ({ id: c.id, score: scoreContact(c, wanted, now) + (c.jobTitle ? 3 : 0) + (c.postUrl ? 2 : 0) + seed(c.id) * 8 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
    if (!ranked.length) return [];
    const rows = await prisma.hrContact.findMany({ where: { id: { in: ranked.map((r) => r.id) } }, select: DELIVERY_SELECT.contact.select });
    const order = new Map(ranked.map((r, i) => [r.id, i]));
    const sorted = rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    // The demo sells the plan: complete contacts (a job title and real post text) first.
    const complete = sorted.filter((c) => c.jobTitle && c.postSnippet.length >= 80);
    return (complete.length >= FREE_DEMO_CONTACTS ? complete : sorted).slice(0, FREE_DEMO_CONTACTS);
  }
  const candidates = await prisma.hrContact.findMany({
    where: {
      lastSeenAt: { gte: new Date(now - 14 * DAY_MS) },
      sightings: { none: { userId } },
      NOT: [{ kind: "phone", waStatus: "invalid" }, { kind: "email", emailStatus: "invalid" }],
    },
    orderBy: { lastSeenAt: "desc" },
    take: 300,
    select: DELIVERY_SELECT.contact.select,
  });
  // The demo sells the plan: show complete contacts (a job title and real post text) when there are enough.
  const complete = candidates.filter((c) => c.jobTitle && c.postSnippet.length >= 80);
  const pool = complete.length >= FREE_DEMO_CONTACTS ? complete : candidates;
  if (!pool.length) return [];
  const wanted = await userRoleKeywords(userId);
  const seed = (id: string) => parseInt(crypto.createHash("md5").update(`${userId}:${day}:${id}`).digest("hex").slice(0, 6), 16) / 0xffffff;
  return pool
    .map((c) => ({ c, score: scoreContact(c, wanted, now) + (c.jobTitle ? 3 : 0) + (c.postUrl ? 2 : 0) + seed(c.id) * 8 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, FREE_DEMO_CONTACTS)
    .map(({ c }) => c);
}

// ── daily email ─────────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function contactRowHtml(c: { kind: string; value: string; recruiterName: string; company: string; jobTitle: string; postUrl: string; waStatus: string }) {
  const reach =
    c.kind === "phone"
      ? `<a href="https://wa.me/${esc(c.value)}" style="color:#059669;">+${esc(c.value)}</a>${c.waStatus === "valid" ? " ✓ WhatsApp" : ""}`
      : `<a href="mailto:${esc(c.value)}" style="color:#4f46e5;">${esc(c.value)}</a>`;
  return `<tr>
    <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;">
      <div style="font-weight:600;color:#111827;">${esc(c.jobTitle || "Hiring")}${c.company ? ` · ${esc(c.company)}` : ""}</div>
      <div style="color:#6b7280;font-size:13px;">${esc(c.recruiterName || "Recruiter")}${c.postUrl ? ` · <a href="${esc(c.postUrl)}" style="color:#6b7280;">post</a>` : ""}</div>
      <div style="font-size:14px;margin-top:2px;">${reach}</div>
    </td>
  </tr>`;
}

/** Emails today's contacts to a Pro Connect user (once per contact). Returns how many were sent. */
export async function sendDailyContactsEmail(userId: string, day = istDay()) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, name: true, plan: true, hrContactsDailyEmail: true },
  });
  if (!user || !hasHrContacts(user.plan) || !user.hrContactsDailyEmail) return 0;

  const deliveries = await prisma.hrContactDelivery.findMany({
    where: { userId, day, emailedAt: null },
    select: { id: true, contact: { select: { kind: true, value: true, recruiterName: true, company: true, jobTitle: true, postUrl: true, waStatus: true } } },
  });
  if (!deliveries.length) return 0;

  const appUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://autoapplycv.in").replace(/\/$/, "");
  const firstName = (user.name || "").split(" ")[0] || "there";
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#f8fafc;">
  <table width="100%" cellpadding="0" cellspacing="0" style="font-family:Arial,Helvetica,sans-serif;padding:24px 0;"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;padding:24px;">
      <tr><td>
        <h2 style="margin:0 0 4px;color:#111827;">Your ${deliveries.length} HR contacts for today</h2>
        <p style="margin:0 0 16px;color:#6b7280;font-size:14px;">Hi ${esc(firstName)}, these recruiters recently posted roles that match what you're looking for.</p>
        <table width="100%" cellpadding="0" cellspacing="0">${deliveries.map((d) => contactRowHtml(d.contact)).join("")}</table>
        <p style="margin:20px 0 0;"><a href="${appUrl}/dashboard/hr-contacts" style="background:#4f46e5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px;">Message them from your dashboard</a></p>
        <p style="margin:20px 0 0;color:#9ca3af;font-size:11px;">Pro Connect · Keep it personal: one short, relevant message per recruiter. Turn this email off on the HR Contacts page.</p>
      </td></tr>
    </table>
  </td></tr></table></body></html>`;
  const text = deliveries
    .map((d) => `${d.contact.jobTitle || "Hiring"}${d.contact.company ? ` at ${d.contact.company}` : ""}: ${d.contact.recruiterName || "Recruiter"}, ${d.contact.kind === "phone" ? "+" : ""}${d.contact.value}`)
    .join("\n");

  await sendMail({
    to: user.email,
    subject: `Your ${deliveries.length} HR contacts for today`,
    html,
    text: `${text}\n\nOpen your dashboard: ${appUrl}/dashboard/hr-contacts`,
    template: "hr_contacts_daily",
  });
  await prisma.hrContactDelivery.updateMany({ where: { id: { in: deliveries.map((d) => d.id) } }, data: { emailedAt: new Date() } });
  return deliveries.length;
}

/**
 * The Pro Connect offer this user can use right now (e.g. GOINDIA: ₹99 for 30 days), for the HR Contacts upgrade
 * card: an active plan_connect code that has started, has not ended, has uses left and this user has not used.
 * `endsAt` is the code's real end date (null = no end date set, so the page shows no "offer ends" timer).
 */
export async function connectOfferFor(userId: string) {
  const now = new Date();
  const codes = await prisma.discountCode.findMany({
    where: {
      active: true,
      target: { in: ["plan_connect", "all"] },
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
    },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { code: true, endsAt: true },
  });
  const baseRupees = Math.round(planAmountPaise("connect") / 100);
  for (const c of codes) {
    try {
      const applied = await evaluateDiscountForOrder({ codeInput: c.code, userId, context: "plan_connect", baseRupees, now });
      if (applied && applied.finalRupees < baseRupees) {
        return { code: applied.code, priceRupees: applied.finalRupees, baseRupees, endsAt: c.endsAt ? c.endsAt.toISOString() : null };
      }
    } catch {
      // not usable by this user (used already, limit reached...): try the next code
    }
  }
  return null;
}
