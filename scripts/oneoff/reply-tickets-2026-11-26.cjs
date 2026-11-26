// One-off: reply on the bug tickets fixed on 2026-11-26. Run AFTER the fixes are deployed.
//   node scripts/oneoff/reply-tickets-2026-11-26.cjs          -> preview only
//   node scripts/oneoff/reply-tickets-2026-11-26.cjs --send   -> send (adds an admin TicketMessage, user sees it in My Tickets + bell)
// Replies are skipped if the ticket already got an admin reply after 2026-11-26 (safe to re-run).
const path = require("path");
const root = path.resolve(__dirname, "../..");
require(path.join(root, "node_modules/dotenv")).config({ path: path.join(root, ".env") });
const { PrismaClient } = require(path.join(root, "node_modules/@prisma/client"));
const p = new PrismaClient();
const SEND = process.argv.includes("--send");
const EXTEND_DAYS = 7; // promised in the messages below

const end = `Please try it now and send a few applies, then reply here: if it works, we'll extend your plan by ${EXTEND_DAYS} days as a thank-you. If anything still goes wrong, tell us the exact step (which site, which button or message you see) and we'll fix it.`;

const replies = [
  {
    id: "cmwhdoauc0021id08mrhhftjl", // Vinothkumar: free limit on unlimited plan
    body: `Hi Vinothkumar, really sorry for the slow reply. We found the cause of the "free limit reached" message: our server sometimes failed to tell the extension that you are on an unlimited plan, so it fell back to the free limit. That is fixed now.\n\n${end}`,
  },
  {
    id: "cmwcvmwj1008rl208amvsy01g", // Vikram: exclude keywords 100+
    body: `Hi Vikram, thanks for the detailed report. You were right about the exclude keywords: long lists stopped saving after about 1000 characters, only the first 25 words reached the extension, and editing the list could drop the rest. All three are fixed, so 100+ keywords now save and sync in full.\n\nKeywords that didn't save earlier can't be recovered, so please open Jobs > Keywords, check your exclude list, add back any that are missing and sync the extension.\n\n${end}`,
  },
  {
    id: "cmwcvfynj008nl2082v9yhjma", // Vikram: suggestion ticket (same exclude-keywords glitch)
    body: `Hi Vikram, the exclude-keywords glitch from this suggestion is fixed too (details in your other ticket). We've noted the "show only submitted applications" idea as well.`,
  },
  {
    id: "cmvqi4s8c0001l2081q58eyiq", // Nishad: salary 15000 / can't set preferences
    body: `Hi Nishad, sorry this took a second round. We found why you couldn't set your preferences: the Preferences page didn't save without the extension detected, and the salary box edited a different field than the one the job filter uses. A monthly salary (like 15,000) was also being read as a yearly one, which made the Naukri salary filter hide most jobs. All fixed.\n\nPlease open Jobs > Preferences, set your expected salary (yearly, e.g. 3,00,000) and save.\n\n${end}`,
  },
  {
    id: "cmw9ayct30005lc07y8g2h73y", // Sachin: "Confusing to use", no comment
    body: `Hi Sachin, thanks for rating us. You mentioned it was confusing to use. Could you tell us which step or screen was confusing? We have just fixed a few issues (saving preferences, salary, exclude keywords, the free-limit message), so please give it another try and send a few applies. Tell us the step that needs fixing and we'll extend your plan by ${EXTEND_DAYS} days for helping us improve.`,
  },
  {
    id: "cmw8vzpzo002el208trp9ts8d", // Soham: 3 stars, no comment
    body: `Hi Soham, thanks for rating us. What could we do better? We have just fixed a few issues (saving preferences, salary, exclude keywords, the free-limit message), so please give it another try and send a few applies. Tell us which step needs fixing and we'll extend your plan by ${EXTEND_DAYS} days for helping us improve.`,
  },
];

(async () => {
  const admin = await p.user.findFirst({ where: { role: "admin" }, orderBy: { createdAt: "asc" }, select: { id: true, email: true } });
  if (!admin) throw new Error("No admin user found");
  const since = new Date("2026-11-26T00:00:00+05:30");
  for (const r of replies) {
    const t = await p.feedback.findUnique({ where: { id: r.id }, select: { ticketStatus: true, user: { select: { name: true } } } });
    if (!t) { console.log(`SKIP ${r.id}: not found`); continue; }
    const already = await p.ticketMessage.count({ where: { feedbackId: r.id, author: "admin", createdAt: { gte: since } } });
    if (already) { console.log(`SKIP ${t.user?.name}: already replied today`); continue; }
    console.log(`\n=== ${t.user?.name} (${r.id}, ${t.ticketStatus})\n${r.body}`);
    if (!SEND) continue;
    const now = new Date();
    await p.$transaction([
      p.ticketMessage.create({ data: { feedbackId: r.id, author: "admin", authorId: admin.id, body: r.body, createdAt: now } }),
      p.feedback.update({ where: { id: r.id }, data: { lastMessageBy: "admin", lastMessageAt: now, ticketStatus: t.ticketStatus || "open" } }),
    ]);
    console.log("SENT");
  }
  console.log(SEND ? "\nDone." : "\nPreview only. Re-run with --send after deploying.");
  await p.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
