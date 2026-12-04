// HR Contacts queue: an unconfirmed WhatsApp message is looked up in its chat before anything is sent again, and a
// Gmail tab that closes itself after Send counts as sent.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { test, expect, chromium } = require("@playwright/test");

const EXTENSION_PATH = path.resolve(__dirname, "..");
// Message markup copied from the real site on 4 Dec 2026.
// `late`: an earlier message that shows up after 3 s. window.sends counts what is sent on this page.
const CHAT = (late) => `<!doctype html><html><body><div id="main"><div data-testid="conversation-panel-messages" id="chat"></div>
<footer><div contenteditable="true" role="textbox" data-tab="10" id="box"></div></footer></div><script>
const add = (t) => chat.insertAdjacentHTML("beforeend", '<div role="row"><div><span>' + t + '</span><div data-testid="msg-meta" role="button"><span dir="auto">12:37 pm</span><div><span aria-hidden="false" aria-label=" Delivered "><svg viewBox="0 0 24 24"><title>wds-ic-read</title></svg></span></div></div></div></div>');
if (${late}) setTimeout(() => add("Hi Ravi, I saw your post about the PHP role"), 3000);
box.addEventListener("keydown", (e) => { if (e.key !== "Enter" || !box.textContent.trim()) return; e.preventDefault(); fetch("/sent-now"); add(box.textContent); box.textContent = ""; });
</script></body></html>`;
const GMAIL = `<!doctype html><html><body><div role="textbox" contenteditable="true" aria-label="Message Body">Hello</div>
<div role="button" aria-label="Send" onclick="setTimeout(() => fetch('/bye'), 700)">Send</div></body></html>`;

test("unconfirmed messages are checked, not asked about", async () => {
  test.setTimeout(240000);
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cp-hrq-")), {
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
      // The first load of a tab made by the extension escapes context.route: open it blank, then go there.
      const create = chrome.tabs.create.bind(chrome.tabs);
      chrome.tabs.create = async ({ url, ...rest }) => {
        const tab = await create({ ...rest, url: "about:blank" });
        setTimeout(() => chrome.tabs.update(tab.id, { url }), 1000);
        return tab;
      };
      HRQ_GAP_MS.phone = [1000, 1500];
      HRQ_GAP_MS.email = [1000, 1500];
      /* eslint-enable no-undef */
    });
    let late = false;
    let sends = 0;
    await context.route("https://web.whatsapp.com/**", (route) => {
      if (route.request().url().includes("/sent-now")) {
        sends += 1;
        return route.fulfill({ status: 204 });
      }
      return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: CHAT(late) });
    });
    // Gmail closes its tab after sending; a page opened blank first may not close itself, so the test does it.
    await context.route("https://mail.google.com/**", (route) => route.request().url().endsWith("/bye") ? route.request().frame().page().close() : route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: GMAIL }));

    const item = (kind, value, extra) => ({ id: `${kind}-${value}`, kind, value, text: "Hi Ravi, I saw your post about the PHP role", subject: "PHP", name: "Ravi", company: "", jobTitle: "PHP", status: "waiting", ...extra });
    const run = async (first, startAs) => {
      await sw.evaluate(async ({ first, startAs }) => {
        /* eslint-disable no-undef */
        await hrqSave({ userId: "u", origin: "", status: "running", reason: "", current: startAs ? { id: first.id, tabId: 999999, startedAt: Date.now(), started: true } : null, nextAt: 0, items: [first] });
        if (startAs) await hrqResult(999999, startAs);
        else await hrqRun(hrqTick);
        /* eslint-enable no-undef */
      }, { first, startAs });
      const read = () => sw.evaluate(async () => (await hrqGet()).items[0].status); // eslint-disable-line no-undef
      await expect.poll(read, { timeout: 80000 }).not.toMatch(/waiting|sending/);
      return read();
    };

    late = true;
    expect(await run(item("phone", "919999999991"), "unsure")).toBe("sent");
    expect(sends).toBe(0); // it was in the chat: not sent twice

    late = false;
    expect(await run(item("phone", "919999999992"), "unsure")).toBe("sent");
    expect(sends).toBe(1); // it was not in the chat: sent now

    // WhatsApp's own kind of editor: filled from the link, the address cleaned at once, older messages shown late.
    // Nothing may be sent and no copy of the message may stay in the box.
    const lexical = fs.readFileSync(path.join(__dirname, "fixtures", "lexical-editor.js"), "utf8");
    const left = [];
    await context.route("https://web.whatsapp.com/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/left") { left.push(url.searchParams.get("t")); return route.fulfill({ status: 204 }); }
      if (url.pathname === "/sent-now") { sends += 1; return route.fulfill({ status: 204 }); }
      const text = JSON.stringify(url.searchParams.get("text") || "");
      return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: CHAT(true).replace("</body>", () => "<script>" + lexical + ";fill(" + text + ");history.replaceState(null, '', '/');setInterval(() => fetch('/left?t=' + encodeURIComponent(state())), 300)</script></body>") });
    });
    expect(await run(item("phone", "919999999993"))).toBe("already");
    expect(sends).toBe(1);
    expect(left[0]).toContain("Ravi");
    expect(left[left.length - 1]).toBe("");

    expect(await run(item("email", "ravi@example.com"))).toBe("sent");
  } finally {
    await context.close();
  }
});
