import { fail, ok } from "src/lib/api";
import { getAuthUserFromRequest, getImpersonator, toClientUser } from "src/lib/auth";
import { managingTeam, ownsTeam, staffTeamBrand } from "src/lib/team-core";
import { ensureHireWindow } from "src/lib/hires";

// Called on every dashboard page load, so it keeps database round trips to a minimum: it used to read the
// same user row three times one after another (auth check, here, ensureHireWindow). Now ensureHireWindow
// does the one full read, and the impersonation check runs alongside it.
export async function GET() {
  const auth = await getAuthUserFromRequest();
  if (!auth) return fail("Unauthorized", 401, "UNAUTHORIZED");

  const [hireAwareUser, impersonatedBy, isTeamOwner, managedTeam, staffTeam] = await Promise.all([
    ensureHireWindow(auth.user.id).catch((error) => {
      if (error instanceof Error && error.message === "User not found") return null;
      throw error;
    }),
    auth.user.role === "user" ? getImpersonator() : Promise.resolve(null),
    // Agency owners: the app opens their team dashboard (/team) instead of the candidate dashboard.
    auth.user.role === "user" ? ownsTeam(auth.user.id) : Promise.resolve(false),
    // Candidate of an agency team: the dashboard shows the team's name and "Team Pro".
    auth.user.role === "user" ? managingTeam(auth.user.id) : Promise.resolve(null),
    // Agency staff of a white-label team: their dashboard shows the team's brand (not "Team Pro").
    auth.user.role === "user" ? staffTeamBrand(auth.user.id) : Promise.resolve(null),
  ]);
  if (!hireAwareUser) return fail("User not found", 404, "USER_NOT_FOUND");
  return ok("Current user", { user: { ...toClientUser(hireAwareUser), ownsTeam: isTeamOwner, managedTeam, staffTeam, impersonatedBy: impersonatedBy ?? undefined } });
}
