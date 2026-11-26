// One-time setup: gets GOOGLE_DRIVE_REFRESH_TOKEN for the company Google account that holds candidate CVs.
//
// Uses the site's Google login client from .env (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) unless you pass others:
//   node scripts/google-drive-auth.cjs                      (reads .env)
//   node scripts/google-drive-auth.cjs <CLIENT_ID> <SECRET>
//
// Before running, in Google Cloud console (project of that client):
//   1. APIs & Services > Library > "Google Drive API" > Enable.
//   2. APIs & Services > Credentials > that OAuth client > Authorized redirect URIs > add  http://localhost:53682
//   3. OAuth consent screen must be "In production" (it already is if the site's Google login works for everyone);
//      in "Testing" Google expires this token after 7 days.
// Then open the printed link, sign in with the COMPANY Google account and allow. The script catches the answer and
// prints the line to add to .env and Vercel.
//
// Scope drive.file: the app only sees the files and folders it creates, nothing else in that Drive.
const fs = require("fs");
const path = require("path");
const http = require("http");

function fromEnv(name) {
  try {
    const text = fs.readFileSync(path.resolve(__dirname, "..", ".env"), "utf8");
    const line = text.split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
    return line ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, "") : "";
  } catch {
    return "";
  }
}

const clientId = process.argv[2] || fromEnv("GOOGLE_DRIVE_CLIENT_ID") || fromEnv("GOOGLE_CLIENT_ID");
const clientSecret = process.argv[3] || fromEnv("GOOGLE_DRIVE_CLIENT_SECRET") || fromEnv("GOOGLE_CLIENT_SECRET");
if (!clientId || !clientSecret) {
  console.error("No Google client found. Put GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env or pass them: node scripts/google-drive-auth.cjs <CLIENT_ID> <SECRET>");
  process.exit(1);
}
const PORT = 53682;
const redirectUri = `http://localhost:${PORT}`;

(async () => {
  const code = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, redirectUri);
      const c = url.searchParams.get("code");
      const err = url.searchParams.get("error");
      if (!c && !err) return res.end(); // favicon etc.
      res.end(c ? "Done. You can close this tab and go back to the terminal." : `Google said: ${err}`);
      server.close();
      c ? resolve(c) : reject(new Error(err));
    });
    server.listen(PORT, "localhost", () => {
      const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      auth.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "https://www.googleapis.com/auth/drive.file",
        access_type: "offline",
        prompt: "consent",
      }).toString();
      console.log("\nOpen this link, sign in with the COMPANY Google account and allow:\n\n" + auth.toString() + "\n");
    });
  }).catch((e) => {
    console.error(`Stopped: ${e.message}. (redirect_uri_mismatch = add ${redirectUri} to the client's Authorized redirect URIs)`);
    process.exit(1);
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
  });
  const body = await res.json();
  if (!body.refresh_token) {
    console.error("No refresh token returned:", body.error || body);
    process.exit(1);
  }
  // Quick check: the token can reach Drive (fails clearly if the Drive API is still disabled).
  const check = await fetch("https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id)", { headers: { authorization: `Bearer ${body.access_token}` } });
  if (!check.ok) {
    const e = await check.json().catch(() => ({}));
    console.error(`\nToken OK, but Drive answered ${check.status}: ${e?.error?.message || ""}\n(Enable "Google Drive API" for this project, then it works; the token below is still valid.)`);
  } else {
    console.log("\nDrive check: OK.");
  }
  console.log("\nAdd this to .env and Vercel:\n");
  if (process.argv[2]) {
    console.log(`GOOGLE_DRIVE_CLIENT_ID=${clientId}`);
    console.log(`GOOGLE_DRIVE_CLIENT_SECRET=${clientSecret}`);
  }
  console.log(`GOOGLE_DRIVE_REFRESH_TOKEN=${body.refresh_token}\n`);
})();
