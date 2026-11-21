import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handleApiError, ok } from "src/lib/api";
import { emailSchema } from "src/lib/schemas";
import { addTeamCandidate, requireTeamAccess, TeamInputError } from "src/lib/team";
import { prisma } from "src/lib/prisma";

export const dynamic = "force-dynamic";

const addSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: emailSchema,
  phone: z.string().trim().min(10, "WhatsApp number is required").max(20),
  city: z.string().trim().max(120).default(""),
  targetRoles: z.string().trim().min(1, "Job titles are required").max(500),
  experienceYears: z.string().trim().min(1, "Experience is required").max(20),
  note: z.string().trim().max(1000).default(""),
  // Optional onboarding details (Add candidates > Details / CSV columns).
  noticePeriod: z.string().trim().min(1, "Notice period is required").max(60),
  currentCtc: z.string().trim().min(1, "Current CTC is required (0 for freshers)").max(40),
  expectedCtc: z.string().trim().min(1, "Expected CTC is required").max(40),
  workMode: z.string().trim().min(1, "Work mode is required").max(40),
  preferredCities: z.string().trim().min(1, "Preferred cities are required").max(300),
  consent: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
});
const FIELDS = ["name", "email", "phone", "city", "targetRoles", "experienceYears", "note", "noticePeriod", "currentCtc", "expectedCtc", "workMode", "preferredCities", "consent"] as const;

/** POST /api/team/candidates (multipart: fields above + resume?) : adds one candidate with a new account. */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const form = await req.formData();
    const input = addSchema.parse(
      Object.fromEntries(FIELDS.map((k) => [k, String(form.get(k) ?? "")] as const).filter(([, v]) => v !== "")),
    );
    const file = form.get("resume");
    const resume = file instanceof File && file.size > 0 ? file : null;

    if (!input.email) return fail("Email is required", 400, "EMAIL_REQUIRED");
    // Recruiters' new candidates are theirs; the owner / a manager may pick a staff member (assignedMemberId).
    let assignTo: string | null = result.role === "recruiter" ? result.memberId : null;
    const wanted = String(form.get("assignedMemberId") || "");
    if (result.role !== "recruiter" && wanted) {
      const member = await prisma.teamMember.findFirst({ where: { id: wanted, teamId: result.team.id, status: "active" }, select: { id: true } });
      if (!member) return fail("That staff member is not in your team", 400, "BAD_MEMBER");
      assignTo = member.id;
    }
    const { candidate } = await addTeamCandidate(result.team, result.auth.user.id, { ...input, email: input.email, consent: Boolean(input.consent) }, resume, assignTo);
    return ok("Candidate added", { candidate: { id: candidate.id } }, 201);
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to add candidate");
  }
}
