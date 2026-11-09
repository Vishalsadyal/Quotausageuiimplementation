import { prisma } from "src/lib/prisma";
import { decryptText, encryptText } from "src/lib/security";

/**
 * Job site logins an agency saves for a candidate (Naukri, LinkedIn, Indeed), one per site, each with its own
 * username and password. Stored on the CANDIDATE's account in UserSecret (AES-256-GCM, ENCRYPTION_KEY), provider
 * "job_login:<site>". Passwords are never listed; they are only returned by an explicit reveal (audit logged).
 */

export const JOB_SITES = ["naukri", "linkedin", "indeed"] as const;
export type JobSite = (typeof JOB_SITES)[number];
export const JOB_SITE_LABEL: Record<JobSite, string> = { naukri: "Naukri", linkedin: "LinkedIn", indeed: "Indeed" };

const providerOf = (site: JobSite) => `job_login:${site}`;
type Stored = { username: string; password: string };

function read(encryptedValue: string): Stored | null {
  try {
    const value = JSON.parse(decryptText(encryptedValue));
    return value && typeof value.username === "string" && typeof value.password === "string" ? value : null;
  } catch {
    return null;
  }
}

/** Every site with its username and whether a password is saved (never the password itself). */
export async function listJobLogins(userId: string) {
  const rows = await prisma.userSecret.findMany({ where: { userId, provider: { in: JOB_SITES.map(providerOf) } } });
  return JOB_SITES.map((site) => {
    const row = rows.find((r) => r.provider === providerOf(site));
    const value = row ? read(row.encryptedValue) : null;
    return {
      site,
      label: JOB_SITE_LABEL[site],
      username: value?.username ?? "",
      hasPassword: Boolean(value?.password),
      updatedAt: row?.updatedAt ?? null,
    };
  });
}

/** Saves a site login. An empty password keeps the saved one (so the username can change on its own). */
export async function saveJobLogin(userId: string, site: JobSite, username: string, password: string | undefined) {
  const existing = await prisma.userSecret.findUnique({ where: { userId_provider: { userId, provider: providerOf(site) } } });
  const previous = existing ? read(existing.encryptedValue) : null;
  const nextPassword = password ? password : previous?.password;
  if (!nextPassword) throw new Error("Enter the password for this site");
  const encryptedValue = encryptText(JSON.stringify({ username, password: nextPassword }));
  await prisma.userSecret.upsert({
    where: { userId_provider: { userId, provider: providerOf(site) } },
    create: { userId, provider: providerOf(site), encryptedValue, keyVersion: 1 },
    update: { encryptedValue, keyVersion: 1 },
  });
}

export async function removeJobLogin(userId: string, site: JobSite) {
  await prisma.userSecret.deleteMany({ where: { userId, provider: providerOf(site) } });
}

export async function revealJobLogin(userId: string, site: JobSite) {
  const row = await prisma.userSecret.findUnique({ where: { userId_provider: { userId, provider: providerOf(site) } } });
  return row ? read(row.encryptedValue) : null;
}
