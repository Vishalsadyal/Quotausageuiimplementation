import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { getRequiredEnv } from "src/lib/env";

// ---------------------------------------------------------------- signed CV links
// A link to one candidate's CV file (served from Drive by /api/cv/<token>), for the extension to upload the CV on
// Naukri during profile optimization (1 hour) or for the agency to share (7 days). Anyone with the link can open
// the CV until it expires, so links are short-lived and never stored.
const cvSign = (body: string) => createHmac("sha256", `${getRequiredEnv("JWT_SECRET", { minLength: 24 })}:cv-link`).update(body).digest("base64url");

export function createCvLink(origin: string, userId: string, ttlSeconds: number) {
  const body = Buffer.from(JSON.stringify({ u: userId, e: Date.now() + ttlSeconds * 1000 })).toString("base64url");
  return `${origin}/api/cv/${body}.${cvSign(body)}`;
}

/** The user id in a valid, unexpired CV link token, else null. */
export function readCvLink(token: string): string | null {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(cvSign(body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { u?: string; e?: number };
    return p.u && typeof p.e === "number" && p.e > Date.now() ? p.u : null;
  } catch {
    return null;
  }
}

/**
 * Candidate CV files in the COMPANY Google Drive (the site itself never keeps the file, only the text the AI reads).
 *
 * Agency uploads (Team > Candidates, one row or bulk matched by email / phone) go to:
 *   "AutoApply CV - Candidate CVs" / <agency name> / "<candidate name> - CV.<ext>"
 * A new upload for the same candidate REPLACES that file's content (same Drive file, same link).
 *
 * Auth: one Google account's OAuth refresh token (scope drive.file = only files this app creates; it can't see the
 * rest of that Drive). GOOGLE_DRIVE_REFRESH_TOKEN (get it once with scripts/google-drive-auth.cjs), with the site's
 * Google login client (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) unless GOOGLE_DRIVE_CLIENT_ID / _SECRET are set.
 * No refresh token: uploads still work, the file just isn't kept.
 *
 * Where each file is: AuditLog rows (no migration) - "drive.root_folder", "drive.team_folder" (targetId teamId),
 * "drive.candidate_cv" (targetId candidate userId, latest wins).
 */

const ROOT_NAME = "AutoApply CV - Candidate CVs";
const FOLDER_MIME = "application/vnd.google-apps.folder";

const clientId = () => process.env.GOOGLE_DRIVE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "";
const clientSecret = () => process.env.GOOGLE_DRIVE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";

export function driveConfigured() {
  return Boolean(clientId() && clientSecret() && process.env.GOOGLE_DRIVE_REFRESH_TOKEN);
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function accessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: clientId(),
      client_secret: clientSecret(),
      refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN || "",
    }),
  });
  const body = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number; error?: string } | null;
  if (!res.ok || !body?.access_token) throw new Error(`Google Drive login failed (${body?.error || res.status})`);
  cachedToken = { value: body.access_token, expiresAt: Date.now() + (body.expires_in || 3600) * 1000 };
  return cachedToken.value;
}

async function driveFetch(url: string, init: RequestInit = {}) {
  const token = await accessToken();
  return fetch(url, { ...init, headers: { ...(init.headers || {}), authorization: `Bearer ${token}` } });
}

async function createFolder(name: string, parentId?: string) {
  const res = await driveFetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parentId ? { parents: [parentId] } : {}) }),
  });
  const body = (await res.json().catch(() => null)) as { id?: string } | null;
  if (!res.ok || !body?.id) throw new Error(`Could not create the Drive folder "${name}" (${res.status})`);
  return body.id;
}

/** The folder still exists and isn't in the bin. */
async function folderAlive(id: string) {
  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,trashed`);
  if (!res.ok) return false;
  const body = (await res.json().catch(() => null)) as { trashed?: boolean } | null;
  return !body?.trashed;
}

async function savedId(action: string, targetId: string) {
  const row = await prisma.auditLog.findFirst({ where: { action, targetId }, orderBy: { createdAt: "desc" }, select: { metadataJson: true } });
  return ((row?.metadataJson as { id?: string } | null)?.id as string | undefined) || null;
}

async function rootFolder(actorUserId: string) {
  const known = await savedId("drive.root_folder", "root");
  if (known && (await folderAlive(known))) return known;
  const id = await createFolder(ROOT_NAME);
  await writeAuditLog({ actorUserId, action: "drive.root_folder", targetType: "drive", targetId: "root", metadataJson: { id } });
  return id;
}

async function teamFolder(teamId: string, teamName: string, actorUserId: string) {
  const known = await savedId("drive.team_folder", teamId);
  if (known && (await folderAlive(known))) return known;
  const id = await createFolder(teamName.trim() || `Agency ${teamId}`, await rootFolder(actorUserId));
  await writeAuditLog({ actorUserId, action: "drive.team_folder", targetType: "team", targetId: teamId, metadataJson: { id } });
  return id;
}

function multipart(metadata: Record<string, unknown>, bytes: Buffer, mime: string) {
  const boundary = `cp${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const head = Buffer.from(
    `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\ncontent-type: ${mime}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--`);
  return { body: Buffer.concat([head, bytes, tail]), type: `multipart/related; boundary=${boundary}` };
}

export type DriveCv = { fileId: string; name: string; mime: string; size: number; teamId: string; savedAt: string };

/** The candidate's CV in Drive (latest upload), or null. */
export async function getCandidateCv(userId: string): Promise<DriveCv | null> {
  const row = await prisma.auditLog.findFirst({ where: { action: "drive.candidate_cv", targetId: userId }, orderBy: { createdAt: "desc" }, select: { metadataJson: true, createdAt: true } });
  const m = row?.metadataJson as Partial<DriveCv> | null;
  return m?.fileId ? { fileId: m.fileId, name: m.name || "CV", mime: m.mime || "application/octet-stream", size: m.size || 0, teamId: m.teamId || "", savedAt: row!.createdAt.toISOString() } : null;
}

const safeName = (t: string) => t.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

/**
 * Saves (or replaces) the candidate's CV file in the company Drive. Never throws: a Drive problem must not fail the
 * agency's upload (the CV text is already saved); returns what happened.
 */
export async function saveCandidateCvToDrive(input: {
  userId: string;
  candidateName: string;
  teamId: string;
  teamName: string;
  file: File;
  actorUserId: string;
}): Promise<{ saved: boolean; replaced?: boolean; error?: string }> {
  if (!driveConfigured()) return { saved: false, error: "Google Drive is not connected" };
  try {
    const ext = (input.file.name.match(/\.[a-z0-9]{2,5}$/i)?.[0] || "").toLowerCase();
    const name = `${safeName(input.candidateName) || "Candidate"} - CV${ext}`;
    const mime = input.file.type || "application/octet-stream";
    const bytes = Buffer.from(await input.file.arrayBuffer());
    const existing = await getCandidateCv(input.userId);

    let fileId = "";
    let replaced = false;
    if (existing?.fileId) {
      // Same file, new content and name: links people already have keep working.
      const { body, type } = multipart({ name }, bytes, mime);
      const res = await driveFetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.fileId)}?uploadType=multipart&fields=id`, {
        method: "PATCH",
        headers: { "content-type": type },
        body,
      });
      if (res.ok) {
        fileId = existing.fileId;
        replaced = true;
      }
      // Deleted / moved out of reach in Drive: make a new one below.
    }
    if (!fileId) {
      const parent = await teamFolder(input.teamId, input.teamName, input.actorUserId);
      const { body, type } = multipart({ name, parents: [parent] }, bytes, mime);
      const res = await driveFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
        method: "POST",
        headers: { "content-type": type },
        body,
      });
      const json = (await res.json().catch(() => null)) as { id?: string } | null;
      if (!res.ok || !json?.id) throw new Error(`Drive upload failed (${res.status})`);
      fileId = json.id;
    }
    await writeAuditLog({
      actorUserId: input.actorUserId,
      action: "drive.candidate_cv",
      targetType: "user",
      targetId: input.userId,
      metadataJson: { fileId, name, mime, size: bytes.length, teamId: input.teamId, replaced },
    });
    return { saved: true, replaced };
  } catch (error) {
    console.warn("[google-drive] CV not saved", error instanceof Error ? error.message : error);
    return { saved: false, error: error instanceof Error ? error.message : "Drive error" };
  }
}

/**
 * Any other CV upload (the user's own dashboard upload, the homepage quick start, Admin > Agency): saves the file
 * in Drive too. An agency candidate's CV goes to their agency's folder, everyone else's to "Individual users".
 * Never throws.
 */
export async function saveUserCvToDrive(input: { userId: string; file: File; actorUserId?: string; folder?: { id: string; name: string } }) {
  if (!driveConfigured()) return { saved: false, error: "Google Drive is not connected" };
  try {
    const [user, membership] = await Promise.all([
      prisma.user.findUnique({ where: { id: input.userId }, select: { name: true } }),
      prisma.teamCandidate.findUnique({ where: { userId: input.userId }, select: { team: { select: { id: true, name: true } } } }),
    ]);
    const folder = membership?.team ? { id: membership.team.id, name: membership.team.name } : input.folder || { id: "individual-users", name: "Individual users" };
    return await saveCandidateCvToDrive({
      userId: input.userId,
      candidateName: user?.name || "",
      teamId: folder.id,
      teamName: folder.name,
      file: input.file,
      actorUserId: input.actorUserId || input.userId,
    });
  } catch (error) {
    return { saved: false, error: error instanceof Error ? error.message : "Drive error" };
  }
}

/** Which of these candidates have their CV file in the company Drive (Team > Candidates "Setup" chip). */
export async function cvInDriveUserIds(userIds: string[]) {
  if (!userIds.length) return new Set<string>();
  const rows = await prisma.auditLog.findMany({
    where: { action: "drive.candidate_cv", targetId: { in: userIds } },
    distinct: ["targetId"],
    select: { targetId: true },
  });
  return new Set(rows.map((r) => r.targetId).filter((id): id is string => Boolean(id)));
}

/** Downloads the candidate's CV from Drive (for the agency's Download button). */
export async function downloadCandidateCv(userId: string) {
  const cv = await getCandidateCv(userId);
  if (!cv || !driveConfigured()) return null;
  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cv.fileId)}?alt=media`);
  if (!res.ok) return null;
  return { cv, bytes: Buffer.from(await res.arrayBuffer()) };
}
