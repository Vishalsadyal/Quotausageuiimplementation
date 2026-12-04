// A WhatsApp message counts as sent, and its tab closes, only after WhatsApp shows the tick (not the clock).
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
// #main with a message box: Enter sends it, the clock turns into `after` once `ms` have passed.
const PAGE = (ms, after) => `<!doctype html><html><body><div id="main"><div data-testid="conversation-panel-messages" id="chat"></div>
<footer><div contenteditable="true" role="textbox" data-tab="10" id="box"></div></footer></div><script>
box.addEventListener("keydown", (e) => { if (e.key !== "Enter" || !box.textContent.trim()) return; e.preventDefault();
  chat.insertAdjacentHTML("beforeend", '<div role="row"><div class="message-out"><span>' + box.textContent + '</span><span class="st" data-icon="msg-time" aria-label=" Pending "></span></div></div>');
  box.textContent = ""; const st = chat.querySelector(".st"); if (${ms}) setTimeout(() => { st.outerHTML = ${JSON.stringify(after)}; }, ${ms}); });
</script></body></html>`;

test("WhatsApp waits for the tick before closing", async () => {
  test.setTimeout(170000);
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-wa-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  });
  try {
    const sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    await sw.evaluate(() => new Promise((r) => setTimeout(r, 3000)));
    await sw.evaluate(() => {
      /* eslint-disable no-undef */
      chargeOutreachViaPortal = async () => ({ ok: true }); // never the live site
      reportWhatsAppStatus = async () => {};
      self.__sent = [];
      handleMessageSent = async (payload) => (self.__sent.push({ confirmed: payload.confirmed, at: Date.now() }), { success: true });
      /* eslint-enable no-undef */
    });
    let html = "";
    await context.route("https://web.whatsapp.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }));
    const send = async (ms, after) => {
      html = PAGE(ms, after);
      await sw.evaluate(() => { self.__sent = []; });
      const page = await context.newPage();
      await page.goto(`https://web.whatsapp.com/send?phone=919999999999&text=${encodeURIComponent("*Hi* Ravi, I saw your post 🙂")}&cp_auto_send=1&cp_auto_close=1`);
      await page.waitForSelector(".message-out", { timeout: 20000 });
      const start = Date.now();
      await expect.poll(() => sw.evaluate(() => self.__sent.length), { timeout: 60000 }).toBe(1);
      const result = await sw.evaluate(() => self.__sent[0]);
      await page.close().catch(() => {});
      return { confirmed: result.confirmed, seconds: (result.at - start) / 1000 };
    };
    const slow = await send(5000, '<span data-icon="msg-check" aria-label=" Sent "></span>');
    console.log("tick after 5 s:", slow);
    expect(slow.confirmed).toBe(true);
    expect(slow.seconds).toBeGreaterThan(4.5);
    const renamed = await send(1000, '<span data-icon="new-icon-name"></span>');
    console.log("unknown icon:", renamed);
    expect(renamed.confirmed).toBe(true);
    const real = await send(3000, '<div data-testid="msg-meta" role="button"><span dir="auto">12:37 pm</span><div><span aria-hidden="false" aria-label=" Delivered "><svg viewBox="0 0 24 24"><title>wds-ic-read</title></svg></span></div></div>');
    console.log("real site's tick:", real);
    expect(real.confirmed).toBe(true);
    expect(real.seconds).toBeLessThan(7); // seen as a tick, not as "no known icon"
    const stuck = await send(0, "");
    console.log("clock never ends:", stuck);
    expect(stuck.confirmed).toBe(false);
  } finally {
    await context.close();
  }
});
