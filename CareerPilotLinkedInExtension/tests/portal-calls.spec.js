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

// Before each message in a batch: one balance call is reused while there's room (the charge itself still checks on
// the server); a charge that leaves 1 Hire or less makes the next send ask again.
test("Sends in a batch reuse a fresh balance and re-check when it runs low", async () => {
  test.setTimeout(60000);
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-calls2-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    const result = await sw.evaluate(async () => {
      let balance = 5;
      let calls = 0;
      self.fetch = async (url) => {
        if (String(url).includes("/api/user/outreach")) calls += 1;
        return new Response(JSON.stringify({ success: true, data: { spendable: balance, unlimited: false, sent: {} } }), { status: 200, headers: { "Content-Type": "application/json" } });
      };
      const first = await outreachAllowanceForSend();
      await outreachAllowanceForSend();
      await outreachAllowanceForSend();
      const afterThree = calls;
      balance = 1;
      noteChargedBalance(1); // a charge left 1 Hire
      const low = await outreachAllowanceForSend();
      const afterLow = calls;
      balance = 0;
      noteChargedBalance(0);
      const empty = await outreachAllowanceForSend();
      return { firstAllowed: first.allowed, afterThree, afterLow, lowAllowed: low.allowed, emptyAllowed: empty.allowed, emptyReason: empty.reason, total: calls };
    });
    expect(result).toEqual({ firstAllowed: true, afterThree: 1, afterLow: 2, lowAllowed: true, emptyAllowed: false, emptyReason: "INSUFFICIENT_HIRES", total: 3 });
  } finally {
    await context.close();
  }
});
