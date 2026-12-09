// Billing page (web app): monthly plans are a one-time "Pay once" payment by default, autopay is the
// "Prefer autopay? Subscribe monthly" link (2026-12-09: 40% paid with autopay as the main button vs 58% for the
// one-time ₹99 in onboarding). Runs against a local dev server: WEB_URL (default http://localhost:3101).
// Every API call and Razorpay itself are faked in the browser: nothing is charged, nothing reaches a database.
const { test, expect } = require("@playwright/test");

const WEB_URL = process.env.WEB_URL || "http://localhost:3101";

const user = {
  id: "u_test",
  email: "tester@example.com",
  name: "Test User",
  phone: "9999999999",
  role: "user",
  plan: "free",
  onboardingCompleted: true,
  createdAt: "2026-01-01T00:00:00.000Z",
};

async function openBilling(page, { quotes = {} } = {}) {
  const calls = [];
  // Fake Razorpay: records the options it was opened with.
  await page.addInitScript(() => {
    window.__rzp = [];
    window.Razorpay = class {
      constructor(options) {
        this.options = options;
        window.__rzp.push(options);
      }
      open() {}
      on() {}
    };
  });
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    calls.push({ method: req.method(), path: p, body });
    const json = (data) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, message: "ok", data }) });
    if (p === "/api/auth/me") return json({ user });
    if (p === "/api/billing/upgrade-quote") return json({ quotes, trial: null });
    if (p === "/api/billing/order" && req.method() === "POST")
      return json({ keyId: "rzp_test_x", orderId: "order_test_1", amount: (quotes[body.plan]?.finalRupees ?? 99) * 100, currency: "INR", finalRupees: quotes[body.plan]?.finalRupees ?? 99 });
    if (p === "/api/billing/order/verify") return json({ plan: body.plan });
    if (p === "/api/billing/checkout" && req.method() === "POST") return json({ keyId: "rzp_test_x", subscriptionId: "sub_test_1", amount: 9900 });
    if (p === "/api/user/checkout-attempts" && req.method() === "POST") return json({ id: "ca_test_1" });
    return json(null);
  });
  await page.goto(`${WEB_URL}/dashboard/billing`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: /Pay once ₹99 · 30 days/ })).toBeVisible({ timeout: 90000 });
  // Close the cookie banner (its backdrop blocks clicks).
  const reject = page.getByRole("button", { name: "Reject all" });
  if (await reject.isVisible().catch(() => false)) await reject.click();
  return calls;
}

const attempts = (calls) => calls.filter((c) => c.path === "/api/user/checkout-attempts" && c.method === "POST").map((c) => c.body);

test("Monthly plans: 'Pay once' is the main button and takes a one-time payment (no autopay)", async ({ page }) => {
  test.setTimeout(180000);
  const calls = await openBilling(page);
  await expect(page.getByRole("button", { name: /Pay once ₹499 · 30 days/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay once ₹1,849 · 30 days/ })).toBeVisible();
  await expect(page.getByText("One-time payment for 30 days. No autopay, nothing is charged again.").first()).toBeVisible();
  if (process.env.SHOT) {
    await page.getByRole("button", { name: /Pay once ₹99 · 30 days/ }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.SHOT });
  }

  await page.getByRole("button", { name: /Pay once ₹99 · 30 days/ }).click();
  await expect.poll(() => page.evaluate(() => window.__rzp.length)).toBe(1);
  const opts = await page.evaluate(() => ({ order_id: window.__rzp[0].order_id, subscription_id: window.__rzp[0].subscription_id, amount: window.__rzp[0].amount }));
  expect(opts).toEqual({ order_id: "order_test_1", subscription_id: undefined, amount: 9900 });
  const order = calls.find((c) => c.path === "/api/billing/order" && c.method === "POST");
  expect(order.body).toEqual({ plan: "pro" }); // plain monthly price, no coupon
  expect(calls.some((c) => c.path === "/api/billing/checkout")).toBe(false); // no subscription created
  expect(attempts(calls)).toEqual([{ source: "billing", product: "pro", mode: "one_time" }]);

  // Razorpay reports the payment: the page verifies it and marks the attempt paid.
  await page.evaluate(() => window.__rzp[0].handler({ razorpay_payment_id: "pay_test_1", razorpay_order_id: "order_test_1", razorpay_signature: "sig" }));
  await expect.poll(() => calls.find((c) => c.path === "/api/billing/order/verify")?.body?.plan).toBe("pro");
  await expect.poll(() => calls.some((c) => c.method === "PATCH" && c.body?.status === "paid")).toBe(true);
  await expect(page.getByText(/Upgrade successful|upgraded to PRO/i).first()).toBeVisible({ timeout: 15000 });
});

test("Autopay is still there: 'Prefer autopay? Subscribe monthly' creates the subscription", async ({ page }) => {
  test.setTimeout(180000);
  const calls = await openBilling(page);
  await expect(page.getByTestId("subscribe-pro")).toHaveText("Prefer autopay? Subscribe monthly");
  await expect(page.getByTestId("subscribe-connect")).toBeVisible();
  await expect(page.getByTestId("subscribe-coach")).toBeVisible();
  await page.getByTestId("subscribe-pro").click();
  await expect.poll(() => page.evaluate(() => window.__rzp.length)).toBe(1);
  expect(await page.evaluate(() => window.__rzp[0].subscription_id)).toBe("sub_test_1");
  expect(calls.find((c) => c.path === "/api/billing/checkout").body).toEqual({ plan: "pro", cycle: "monthly" });
  expect(calls.some((c) => c.path === "/api/billing/order")).toBe(false);
  expect(attempts(calls)).toEqual([{ source: "billing", product: "pro", mode: "subscription" }]);
});

test("A personal offer shows its own price and hides the autopay link for that plan only", async ({ page }) => {
  test.setTimeout(180000);
  const calls = await openBilling(page, { quotes: { connect: { listRupees: 499, finalRupees: 399 } } });
  await expect(page.getByRole("button", { name: /Pay once ₹399/ })).toBeVisible();
  await expect(page.getByTestId("subscribe-connect")).toHaveCount(0); // autopay can't carry an offer
  await expect(page.getByTestId("subscribe-pro")).toBeVisible();
  await page.getByRole("button", { name: /Pay once ₹399/ }).click();
  await expect.poll(() => page.evaluate(() => window.__rzp.length)).toBe(1);
  expect(calls.find((c) => c.path === "/api/billing/order").body).toEqual({ plan: "connect" });
  expect(await page.evaluate(() => window.__rzp[0].amount)).toBe(39900);
});
