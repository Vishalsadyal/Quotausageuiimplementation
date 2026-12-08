import { NextRequest, NextResponse } from "next/server";
import { posthogCspOrigins } from "./src/lib/posthog-config";

// POST routes the Chrome extension's service worker calls from its chrome-extension:// origin.
// Each still requires the signed-in user's session.
const EXTENSION_WRITE_PATHS = new Set([
  // Applications made while no dashboard tab is open. Was missing: they were only saved (and charged) hours later.
  "/api/extension/import",
  "/api/extension/naukri-profile", // "Optimize profile" on Naukri: records which fields were filled
  "/api/ai/call-copilot",
  "/api/ai/answer", // screening-question answers while applying
  // Answers typed in the LinkedIn panel. Was missing: every save got a 404 and the extension's
  // retry queue re-sent it every 2 minutes (~2/3 of all API traffic, answers never saved).
  "/api/user/screening/answers",
  // Questions the extension couldn't answer (reported for the answer bank). Was missing: every report got a 404
  // and was re-sent (38% of ALL requests in the 2026-12-02 request logs, nothing ever saved).
  "/api/user/screening/issues",
  "/api/ai/upwork-proposal", // Upwork cover letter + fit (src/upwork)
  "/api/user/outreach/charge", // 1 Hire per WhatsApp / email / comment
  "/api/user/hr-contacts/sent", // ids of HR contacts messaged by the one-click queue
  "/api/user/hr-contacts/wa-status", // "on WhatsApp" result of a real send
  "/api/user/hr-contacts/collect", // leads the outreach widgets found (sent or not) for the HR Contacts pool
  "/api/extension/tester-report", // tester mode: applied / failed results with the step log
  "/api/extension/campaign-worker", // campaign automatic mode: claim / heartbeat / release a task
]);

// Vulnerability scanners probe thousands of WordPress / PHP / secret-file paths. Without this they fall
// through to app/[...slug], which renders on the server for every unknown path (Fluid CPU on Vercel).
const BOT_PROBE_RE =
  /\.(php\d?|aspx?|jsp|cgi|env|ini|bak|old|sql|sqlite|log|yml|yaml|swp)$|^\/(wp-|wordpress|xmlrpc|phpmyadmin|pma|cgi-bin|vendor\/|\.git|\.env|\.aws|\.ssh|\.svn|\.ds_store|actuator|boaform|owa\/|autodiscover)/i;

function createRequestId() {
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function middleware(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || createRequestId();
  const path = req.nextUrl.pathname;
  const isProd = process.env.NODE_ENV === "production";
  const hasGoogleAnalytics = Boolean(String(process.env.NEXT_PUBLIC_GOOGLE_TAG_ID || "").trim());
  const hasGoogleTagManager = Boolean(String(process.env.NEXT_PUBLIC_GTM_ID || "").trim());
  // In development, allow GTM/GA endpoints so debugging tools (e.g. Tag Assistant)
  // don't spam the console when GA isn't configured.
  const allowGoogleAnalyticsEndpoints = hasGoogleAnalytics || hasGoogleTagManager || !isProd;

  if (!path.startsWith("/api/") && BOT_PROBE_RE.test(path)) {
    return new NextResponse(null, { status: 404, headers: { "cache-control": "public, max-age=86400" } });
  }

  // One canonical URL per page: /Pricing -> /pricing (301). Skip API routes and
  // anything that looks like a file so asset names keep their exact case.
  if (!path.startsWith("/api/") && !/\.[a-z0-9]+$/i.test(path) && path !== path.toLowerCase()) {
    const url = req.nextUrl.clone();
    url.pathname = path.toLowerCase();
    return NextResponse.redirect(url, 301);
  }

  if (isProd && path.startsWith("/downloads/")) {
    return NextResponse.json({ success: false, message: "Not found" }, { status: 404 });
  }

  if (path.startsWith("/api/")) {
    const method = req.method.toUpperCase();
    const isWriteMethod = method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE";
    if (isWriteMethod) {
      const origin = req.headers.get("origin");
      const host = req.headers.get("host");
      let sameOrigin = false;
      if (origin && host) {
        try {
          sameOrigin = new URL(origin).host === host;
        } catch {
          sameOrigin = false;
        }
      }
      const allowNoOrigin =
        path === "/api/billing/webhook/razorpay" ||
        path === "/api/integrations/telegram/webhook" ||
        path === "/api/internal/worker/run";
      // The Chrome extension's service worker calls these with its own
      // chrome-extension:// origin; they still require the user's auth.
      const allowExtensionOrigin =
        EXTENSION_WRITE_PATHS.has(path) && Boolean(origin?.startsWith("chrome-extension://"));
      if (!sameOrigin && !allowExtensionOrigin && !(allowNoOrigin && !origin)) {
        return NextResponse.json({ success: false, message: "Not found" }, { status: 404 });
      }
    }

    // Every /api/user/* route needs a login (bearer header, or the access / refresh cookie: src/lib/auth.ts).
    // With none of them the answer is always 401, so give it here and skip the function: logged-out extensions
    // polling /api/user/outreach and /api/user/quota were ~22% of all requests (2026-12-02 request logs).
    if (path.startsWith("/api/user/")) {
      const hasLogin =
        /^Bearer\s+\S+/i.test(req.headers.get("authorization") || "") ||
        req.cookies.has("cp_access_token") ||
        req.cookies.has("cp_refresh_token");
      if (!hasLogin) {
        return NextResponse.json(
          { success: false, message: "Unauthorized", errorCode: "UNAUTHORIZED" },
          { status: 401, headers: { "cache-control": "no-store" } },
        );
      }
    }
  }

  // Same fallback publisher ID as app/layout.tsx, so the CSP allows the script the layout loads.
  const hasAdSense = Boolean(String(process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "ca-pub-5625706421007973").trim());
  const allowAdSense = hasAdSense || !isProd;

  // PostHog (session replay): ingestion host + recorder assets; empty when PostHog is not configured.
  const posthogOrigins = posthogCspOrigins();
  const posthogSources = posthogOrigins.length ? ` ${posthogOrigins.join(" ")}` : "";

  const res = NextResponse.next();

  // Referral links (/?ref=CODE on any page): remember the code for 30 days so signup can credit
  // the referrer. Format-checked here; the code itself is validated at signup.
  const ref = req.nextUrl.searchParams.get("ref");
  if (ref && !path.startsWith("/api/") && /^[A-Za-z2-9]{6,12}$/.test(ref)) {
    res.cookies.set("cp_ref", ref.toUpperCase(), {
      maxAge: 30 * 24 * 60 * 60,
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/",
    });
  }

  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `img-src 'self' data: blob: https: https://www.googletagmanager.com${allowGoogleAnalyticsEndpoints ? " https://www.google-analytics.com" : ""}${allowAdSense ? " https://pagead2.googlesyndication.com https://*.google.com https://*.doubleclick.net" : ""}`,
    "font-src 'self' data: https://fonts.gstatic.com",
    "style-src 'self' 'unsafe-inline'",
    `style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com https://www.clarity.ms https://c.clarity.ms https://scripts.clarity.ms https://www.googletagmanager.com${allowGoogleAnalyticsEndpoints ? " https://www.google-analytics.com" : ""}`,
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://www.clarity.ms https://c.clarity.ms https://scripts.clarity.ms https://www.googletagmanager.com${allowGoogleAnalyticsEndpoints ? " https://www.google-analytics.com" : ""}${allowAdSense ? " https://pagead2.googlesyndication.com https://*.google.com https://*.doubleclick.net https://*.googleadservices.com https://*.adtrafficquality.google" : ""}${posthogSources}`,
    `connect-src 'self' https://api.razorpay.com https://*.razorpay.com https://db.prisma.io https://*.upstash.io https://www.clarity.ms https://c.clarity.ms https://l.clarity.ms https://scripts.clarity.ms https://www.googletagmanager.com${allowGoogleAnalyticsEndpoints ? " https://www.google-analytics.com" : ""}${allowAdSense ? " https://pagead2.googlesyndication.com https://*.google.com https://*.doubleclick.net https://*.googleadservices.com https://*.adtrafficquality.google" : ""}${posthogSources}`,
    `frame-src https://api.razorpay.com https://checkout.razorpay.com https://www.instagram.com https://www.googletagmanager.com${allowGoogleAnalyticsEndpoints ? " https://www.google-analytics.com" : ""}${allowAdSense ? " https://googleads.g.doubleclick.net https://*.google.com https://*.adtrafficquality.google" : ""}`,
    "form-action 'self' https://api.razorpay.com https://checkout.razorpay.com",
    ...(posthogOrigins.length ? ["worker-src 'self' blob:"] : []),
    ...(isProd ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

  res.headers.set("x-request-id", requestId);
  res.headers.set("x-content-type-options", "nosniff");
  res.headers.set("x-frame-options", "DENY");
  res.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  res.headers.set("permissions-policy", "camera=(), microphone=(self), geolocation=()");
  res.headers.set("x-dns-prefetch-control", "off");
  res.headers.set("cross-origin-opener-policy", "same-origin");
  res.headers.set("cross-origin-resource-policy", "same-origin");
  res.headers.set("origin-agent-cluster", "?1");
  if (isProd) {
    res.headers.set("strict-transport-security", "max-age=31536000; includeSubDomains; preload");
  }
  // Resume PDFs: a page policy can stop the browser's own PDF viewer from drawing.
  if (!path.startsWith("/r/") && path !== "/api/user/resume/pdf") res.headers.set("content-security-policy", csp);

  if (path.startsWith("/api/")) {
    res.headers.set("x-robots-tag", "noindex, nofollow, noarchive");

    // Public GET endpoints that serve non-user-specific, cacheable content at the Vercel Edge CDN.
    // Their route handlers define their own Cache-Control headers (with s-maxage / stale-while-revalidate).
    const isPublicCacheableGet =
      req.method === "GET" &&
      (path === "/api/public/announcement" ||
        path === "/api/public/extension-selectors" ||
        path === "/api/public/extension-config" ||
        path === "/api/public/instagram-reels" ||
        path === "/api/public/reviews" ||
        path.startsWith("/api/public/blogs"));

    if (!isPublicCacheableGet) {
      // All authenticated, sensitive, user-specific, or state-mutating API routes
      // must strictly never be cached by any intermediary proxy or CDN.
      res.headers.set("cache-control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.headers.set("pragma", "no-cache");
    }
  }

  return res;
}

export const config = {
  // Skip images, video, fonts and other static files: they need none of this and each match is a
  // middleware run. .zip / .pdf are NOT skipped so the /downloads/ block above still applies.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|\\.well-known/|.*\\.(?:png|jpe?g|gif|webp|avif|svg|ico|mp4|webm|mp3|woff2?|ttf|otf|css|js|map)$).*)",
  ],
};
