// The three outreach panels ask for the balance together: one request, to the live site only.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");

test("Balance checks share one request and skip vercel.app", async () => {
  test.setTimeout(60000);
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-calls-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    const calls = await sw.evaluate(async () => {
      const urls = [];
      self.fetch = async (url) => {
        urls.push(String(url));
        return new Response(JSON.stringify({ success: false }), { status: 401, headers: { "Content-Type": "application/json" } });
      };
      await Promise.all([outreachStatusShared(), outreachStatusShared(), outreachStatusShared()]);
      return urls.filter((u) => u.includes("/api/user/outreach"));
    });
    expect(calls.filter((u) => u.includes("autoapplycv.in"))).toHaveLength(1);
    expect(calls.filter((u) => u.includes("vercel.app"))).toHaveLength(0);
  } finally {
    await context.close();
  }
});
