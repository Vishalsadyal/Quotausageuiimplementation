/**
 * Recruiter contacts written in a job description (LinkedIn, Naukri, Indeed): "WhatsApp your CV to 98765 43210",
 * "send resume to hr@acme.in". Found ones go to the HR Contacts pool through the same queue as the LinkedIn
 * WhatsApp / Email tools (CP_POOL_LEAD -> /api/user/hr-contacts/collect). Nothing is sent to the recruiter.
 *
 * Careful by design: a 10-digit number only counts as a phone with a contact word just before it ("call",
 * "WhatsApp", "mobile"...), so job IDs, salaries and dates are never taken. Site / no-reply emails are ignored.
 */
(function () {
  if (globalThis.cpReportJobContacts) return;

  const BAD_EMAIL_DOMAIN = /(^|\.)(linkedin\.com|licdn\.com|naukri\.com|naukrigulf\.com|indeed\.com|indeedmail\.com|example\.(com|org|net)|sentry\.io|email\.com|domain\.com|yourcompany\.com|company\.com)$/i;
  const BAD_EMAIL_USER = /^(no-?reply|do-?not-?reply|donotreply|mailer-daemon|privacy|abuse|support|help|feedback|unsubscribe)$/i;
  const PHONE_WORD = /(whats\s*app|wa\.me|\bwa\b|call|contact|mobile|\bmob\b|phone|\bph\b|cell|reach|\bnumber\b|\bno\b|text|ping|sms|hr\b)[^0-9a-z]{0,25}[a-z\s:.\-()]{0,25}$/i;

  function emailsIn(text) {
    const out = [];
    for (const m of String(text || "").matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)) {
      const email = m[0].replace(/\.+$/, "").toLowerCase();
      const [user, domain] = email.split("@");
      if (!user || !domain || BAD_EMAIL_DOMAIN.test(domain) || BAD_EMAIL_USER.test(user)) continue;
      if (/\.(png|jpe?g|gif|svg|webp)$/i.test(email)) continue;
      if (!out.includes(email)) out.push(email);
    }
    return out;
  }

  function phonesIn(text) {
    const out = [];
    const s = String(text || "");
    // Indian mobile: optional +91 / 91 / 0, then 6-9 and 9 more digits, spaces or dashes allowed inside.
    const re = /(?<![\d+])(?:\+?91[\s-]?|0)?([6-9]\d(?:[\s-]?\d){8})(?![\d])/g;
    for (const m of s.matchAll(re)) {
      const before = s.slice(Math.max(0, m.index - 60), m.index);
      if (!PHONE_WORD.test(before)) continue;
      const digits = m[1].replace(/\D/g, "");
      if (digits.length !== 10 || /^(\d)\1{9}$/.test(digits)) continue;
      const value = "91" + digits;
      if (!out.includes(value)) out.push(value);
    }
    return out;
  }

  const reported = new Set();

  /**
   * Finds contacts in `text` and queues them for the HR Contacts pool. Safe to call often: the same
   * description (by url + length) is only looked at once per page. Returns what was found.
   */
  function cpReportJobContacts(text, meta = {}) {
    const body = String(text || "").trim();
    if (body.length < 40) return { emails: [], phones: [] };
    const key = `${meta.url || location.href}|${body.length}`;
    if (reported.has(key)) return { emails: [], phones: [] };
    reported.add(key);
    const emails = emailsIn(body);
    const phones = phonesIn(body);
    const lead = {
      recruiterName: String(meta.recruiterName || "").slice(0, 120),
      jobTitle: String(meta.jobTitle || "").slice(0, 160),
      company: String(meta.company || "").slice(0, 160),
      location: String(meta.location || "").slice(0, 120),
      postUrl: String(meta.url || location.href).slice(0, 500),
      postSnippet: body.slice(0, 2000),
    };
    const send = (kind, value) => {
      try {
        chrome.runtime.sendMessage({ type: "CP_POOL_LEAD", payload: { kind, value, lead } })?.catch?.(() => {});
      } catch {
        // extension reloaded: nothing to do
      }
    };
    emails.forEach((e) => send("email", e));
    phones.forEach((p) => send("phone", p));
    return { emails, phones };
  }

  globalThis.cpReportJobContacts = cpReportJobContacts;
  globalThis.cpJobContactsIn = (text) => ({ emails: emailsIn(text), phones: phonesIn(text) });
})();
