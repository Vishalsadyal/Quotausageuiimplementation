import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { ok, fail, handleApiError } from "src/lib/api";
import { enforceRateLimit } from "src/lib/rate-limit";
import { postUrlFromUrn, recordContactFromOutreach } from "src/lib/hr-contacts";

export const dynamic = "force-dynamic";

/**
 * POST /api/user/hr-contacts/collect
 *
 * The LinkedIn WhatsApp / Email outreach widgets send every recruiter contact they find in a hiring post here,
 * in batches, whether or not the user messages it (a post skipped by the user's own filters is still a good contact
 * for someone else). Same rules as a capture on send (src/lib/hr-contacts.ts): only for users who share their
 * outreach contacts, never a removed contact, and the job details are read from the post text.
 * Body: { leads: [{ kind: "phone" | "email", value, contact: { recruiterName, company, jobTitle, location, urn, postUrl, postSnippet } }] }
 */
const contact = z.object({
  recruiterName: z.string().max(300).optional(),
  company: z.string().max(300).optional(),
  jobTitle: z.string().max(300).optional(),
  location: z.string().max(300).optional(),
  urn: z.string().max(500).optional(),
  postUrl: z.string().max(1000).optional(),
  postSnippet: z.string().max(2000).optional(),
});
const schema = z.object({
  leads: z
    .array(z.object({ kind: z.enum(["phone", "email"]), value: z.string().min(5).max(200), contact: contact.optional() }))
    .min(1)
    .max(25),
});

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;

    const limited = await enforceRateLimit({ key: `hr-collect:${userId}`, limit: 60, windowMs: 60 * 60 * 1000 });
    if (limited) return limited;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return fail("Invalid JSON payload", 400);
    }
    const { leads } = schema.parse(body);

    let saved = 0;
    // One at a time: each is a few small queries, and a batch is at most 25.
    for (const lead of leads) {
      const meta = { ...(lead.contact || {}) };
      const id = await recordContactFromOutreach({
        userId,
        kind: lead.kind,
        rawValue: lead.value,
        meta: { ...meta, postUrl: meta.postUrl || postUrlFromUrn(meta.urn || "") },
      });
      if (id) saved++;
    }
    return ok("Collected", { received: leads.length, saved });
  } catch (error) {
    return handleApiError(error, "Could not save contacts");
  }
}
