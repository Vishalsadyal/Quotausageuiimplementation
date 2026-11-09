/**
 * One branded HTML email layout (works in Gmail, Outlook and phone mail apps: tables + inline styles only).
 * Used for team invites, staff logins and team renewal reminders. The plain-text version is always sent too.
 *
 *   heading     big line at the top
 *   paragraphs  short paragraphs (plain text; links are made clickable)
 *   details     optional label/value rows (e.g. Email / Password / Plan)
 *   button      one main action
 *   brand       sender shown at the top (an agency's white-label name/colour, else AutoApply CV)
 */
export type EmailContent = {
  preheader?: string;
  heading: string;
  paragraphs: string[];
  details?: Array<{ label: string; value: string }>;
  button?: { label: string; url: string };
  note?: string;
  brand?: { name?: string | null; color?: string | null };
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const linkify = (s: string) => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0E6B57;text-decoration:underline">$1</a>');
const safeColor = (c?: string | null) => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : "#0E6B57");

export function emailHtml(c: EmailContent) {
  const color = safeColor(c.brand?.color);
  const brand = esc(c.brand?.name || "AutoApply CV");
  const details = c.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border:1px solid #E4E9E6;border-radius:12px;background:#F7FAF8">
        ${c.details
          .map(
            (d, i) => `<tr><td style="padding:10px 14px;font-size:13px;color:#5B6B64;width:38%;${i ? "border-top:1px solid #E4E9E6;" : ""}">${esc(d.label)}</td>
            <td style="padding:10px 14px;font-size:14px;font-weight:600;color:#16201C;word-break:break-all;${i ? "border-top:1px solid #E4E9E6;" : ""}">${linkify(d.value)}</td></tr>`,
          )
          .join("")}
      </table>`
    : "";
  const button = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 8px"><tr><td style="border-radius:10px;background:${color}">
        <a href="${esc(c.button.url)}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px">${esc(c.button.label)}</a>
      </td></tr></table>
      <div style="font-size:12px;color:#7A8A83">Or open: <a href="${esc(c.button.url)}" style="color:${color}">${esc(c.button.url)}</a></div>`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.heading)}</title></head>
<body style="margin:0;padding:0;background:#F2F5F3;font-family:Arial,Helvetica,sans-serif;color:#16201C">
  ${c.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preheader)}</div>` : ""}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F5F3;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #E4E9E6">
        <tr><td style="background:${color};padding:18px 24px;font-size:18px;font-weight:700;color:#ffffff">${brand}</td></tr>
        <tr><td style="padding:26px 24px 8px">
          <h1 style="margin:0 0 14px;font-size:21px;line-height:1.3;color:#16201C">${esc(c.heading)}</h1>
          ${c.paragraphs.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#2B3833">${linkify(p)}</p>`).join("")}
          ${details}
          ${button}
          ${c.note ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5B6B64">${linkify(c.note)}</p>` : ""}
        </td></tr>
        <tr><td style="padding:18px 24px 22px;font-size:12px;line-height:1.5;color:#8A9993;border-top:1px solid #EEF2EF">
          Sent by ${brand}${c.brand?.name ? " using AutoApply CV" : ""}. Questions? Just reply to this email.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

/** Plain-text twin of emailHtml (always sent alongside it). */
export function emailText(c: EmailContent) {
  return [
    c.heading,
    "",
    ...c.paragraphs.flatMap((p) => [p, ""]),
    ...(c.details?.length ? [...c.details.map((d) => `${d.label}: ${d.value}`), ""] : []),
    ...(c.button ? [`${c.button.label}: ${c.button.url}`, ""] : []),
    ...(c.note ? [c.note, ""] : []),
    c.brand?.name ? `${c.brand.name} (via AutoApply CV)` : "AutoApply CV",
  ].join("\n");
}
