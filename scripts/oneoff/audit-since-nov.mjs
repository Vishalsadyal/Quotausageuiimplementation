// One-off: all users' apply / screening / feedback issues since 1 Nov 2026. Writes a JSON summary to argv[2].
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
const p = new PrismaClient();
const since = new Date('2026-11-01T00:00:00Z');
const OUT = process.argv[2];
const out = {};
const plat = (m) => {
  const u = String(m?.jobUrl || m?.pageUrl || '');
  if (u.includes('naukri')) return 'naukri';
  if (u.includes('indeed')) return 'indeed';
  if (u.includes('linkedin')) return 'linkedin';
  if (u.includes('upwork')) return 'upwork';
  return String(m?.provider || m?.source || '?');
};
try {
  const apps = await p.application.findMany({ where: { submittedAt: { gte: since } }, select: { userId: true, title: true, status: true, metadataJson: true } });
  out.appsTotal = apps.length;
  const byPS = {}, reasons = {}, users = new Set();
  for (const a of apps) {
    users.add(a.userId);
    const m = a.metadataJson || {};
    const k = plat(m) + '|' + a.status;
    byPS[k] = (byPS[k] || 0) + 1;
    if (a.status !== 'submitted') {
      const r = (m.reasonCode || '') + ' :: ' + String(m.reason || '').replace(/\d+/g, '#').replace(/\(.*?\)/g, '()').replace(/".*?"/g, '"x"').slice(0, 90);
      const rk = plat(m) + '|' + a.status + '|' + r;
      reasons[rk] = (reasons[rk] || 0) + 1;
    }
  }
  out.applyUsers = users.size;
  out.byPlatformStatus = byPS;
  out.topReasons = Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 70);
  const seen = {};
  let dup = 0;
  for (const a of apps) {
    const m = a.metadataJson || {};
    if (!m.jobUrl) continue;
    const id = m.jobUrl + a.userId + a.status;
    if (seen[id]) dup++;
    seen[id] = 1;
  }
  out.duplicateRows = dup;

  const rows = await p.$queryRaw`
    SELECT DISTINCT ON (a."actorUserId", trim(a."metadataJson"->>'questionKey')) a."actorUserId" uid, trim(a."metadataJson"->>'questionKey') k,
      a."metadataJson"->>'answer' answer
    FROM "AuditLog" a WHERE a."action" = 'user.screening_answer_saved' AND coalesce(trim(a."metadataJson"->>'questionKey'),'') <> ''
    ORDER BY a."actorUserId", trim(a."metadataJson"->>'questionKey'), a."createdAt" DESC`;
  const prefs = {};
  for (const r of rows) (prefs[r.uid] ||= {})[r.k] = r.answer || '';

  const STOP = new Set('engineer developer intern internship trainee fresher fresh junior senior sr jr lead associate i ii iii iv the and of for to in with a an remote hybrid onsite job jobs role hiring urgent immediate joiner graduate executive specialist analyst manager consultant officer assistant'.split(' '));
  const words = (s) => String(s || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/full-?stack/g, 'full stack').replace(/back-?end/g, 'backend').replace(/front-?end/g, 'frontend')
    .split(/[^a-z0-9+#.]+/)
    .map((w) => w.replace(/\.js$/, 'js').replace(/\.$/, ''))
    .filter((w) => w && !STOP.has(w));
  const SENIOR = /\b(senior|sr\.?|lead|principal|staff|architect|manager|head|director|vp)\b/i;
  const off = {}, offTot = {}, offEx = {}, sen = {}, senEx = {}, offUsers = {};
  for (const a of apps) {
    if (a.status !== 'submitted') continue;
    const pf = prefs[a.userId] || {};
    const pl = plat(a.metadataJson);
    const terms = String(pf.cp_pref_search_terms || pf.preferred_job_titles || pf.preferred_job_titles_search_terms || '');
    if (terms) {
      offTot[pl] = (offTot[pl] || 0) + 1;
      const tw = new Set(words(terms));
      if (!words(a.title).some((w) => tw.has(w))) {
        off[pl] = (off[pl] || 0) + 1;
        (offUsers[pl] ||= new Set()).add(a.userId);
        if ((offEx[pl] ||= []).length < 25) offEx[pl].push(`${a.title}  <- wants: ${terms.slice(0, 70)}`);
      }
    }
    const yrs = parseFloat(pf.cp_pref_years_of_experience || pf.years_of_experience || '');
    if (Number.isFinite(yrs) && yrs < 3 && SENIOR.test(a.title || '')) {
      sen[pl] = (sen[pl] || 0) + 1;
      if ((senEx[pl] ||= []).length < 10) senEx[pl].push(`${yrs}y -> ${a.title}`);
    }
  }
  out.offTarget = { submittedWithTerms: offTot, noTitleOverlap: off, usersAffected: Object.fromEntries(Object.entries(offUsers).map(([k, v]) => [k, v.size])), examples: offEx };
  out.seniorForJuniors = { counts: sen, examples: senEx };

  const saves = await p.auditLog.findMany({ where: { action: 'user.screening_answer_saved', createdAt: { gte: since } }, select: { actorUserId: true, metadataJson: true } });
  out.answerSaves = saves.length;
  const sources = {};
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const cats = { echo: [], ctcBad: [], unitAsAnswer: [], skip: [], numericLong: [], yesNoMismatch: [], expKeyClobber: [] };
  const uCats = {};
  const add = (c, u, line) => { cats[c].push(line); (uCats[c] ||= new Set()).add(u); };
  for (const s of saves) {
    const m = s.metadataJson || {};
    const q = String(m.questionLabel || ''), a = String(m.answer || ''), k = String(m.questionKey || ''), src = String(m.source || '');
    sources[src] = (sources[src] || 0) + 1;
    const line = `[${src}] ${q.slice(0, 90)} => ${a.slice(0, 90)}`;
    const nq = norm(q), na = norm(a);
    if (na.length > 12 && (na === nq || nq.includes(na) || (na.includes(nq) && nq.length > 15))) { add('echo', s.actorUserId, line); continue; }
    if (/\bctc\b|salary|compensation|package|lpa|stipend/i.test(q) && !/comfortable|okay|ok with|agree|accept|align/i.test(q)) {
      if (!/\d/.test(a) || /^(annually|monthly|yearly|per annum|negotiable)$/i.test(a.trim())) { add('ctcBad', s.actorUserId, line); continue; }
    }
    if (/^(annually|monthly|yearly|weekly|hourly|lakhs?|lacs?|inr|rupees|days?|months?|years?)$/i.test(a.trim())) { add('unitAsAnswer', s.actorUserId, line); continue; }
    if (/^skip$/i.test(a.trim())) { add('skip', s.actorUserId, line); continue; }
    if (/^(how many|years of|total experience|notice period in days|current ctc in)/i.test(q) && a.length > 40) { add('numericLong', s.actorUserId, line); continue; }
    if (/^(do|are|have|is|can|will|would)\b/i.test(q) && /^(do|are|have|is|can|will|would|did)\b/i.test(a)) { add('yesNoMismatch', s.actorUserId, line); continue; }
    if (k === 'years_of_experience' && /\b(in|with)\b/i.test(q) && q.length > 30) add('expKeyClobber', s.actorUserId, line);
  }
  out.answerSources = sources;
  out.answerIssues = Object.fromEntries(Object.entries(cats).map(([c, l]) => [c, { count: l.length, users: uCats[c]?.size || 0, examples: l.slice(0, 18) }]));

  const need = { current_ctc: /current_ctc/, expected_ctc: /expected_ctc|salary_range_min|cp_pref_salary_min/, notice: /notice/, experience: /years_of_experience/ };
  const miss = {};
  for (const u of users) {
    const keys = Object.keys(prefs[u] || {});
    for (const [n, re] of Object.entries(need)) if (!keys.some((k) => re.test(k))) miss[n] = (miss[n] || 0) + 1;
  }
  out.activeUsersMissing = miss;

  const issues = await p.auditLog.findMany({ where: { action: 'user.screening_issue_detected', createdAt: { gte: since } }, select: { metadataJson: true } });
  const ic = {};
  for (const i of issues) {
    const m = i.metadataJson || {};
    const k = String(m.reason || m.issueType || m.type || JSON.stringify(m).slice(0, 80));
    ic[k] = (ic[k] || 0) + 1;
  }
  out.screeningIssues = { total: issues.length, sample: issues.slice(0, 3).map((i) => i.metadataJson), top: Object.entries(ic).sort((a, b) => b[1] - a[1]).slice(0, 20) };

  const fb = await p.feedback.findMany({ where: { createdAt: { gte: since } }, include: { messages: true }, orderBy: { createdAt: 'asc' } });
  out.feedbackCount = fb.length;
  out.feedback = fb
    .filter((f) => f.comment || f.rating <= 3 || f.messages.length)
    .map((f) => `${f.createdAt.toISOString().slice(0, 10)} r${f.rating} ${f.ticketStatus || ''} [${f.tags.join(',')}] ${f.comment.slice(0, 220)} ${f.messages.filter((m) => m.author === 'user').map((m) => '| ' + m.body.slice(0, 160)).join(' ')}`);
  const sup = await p.supportMessage
    .findMany({ where: { createdAt: { gte: since }, sender: { not: 'admin' } }, select: { content: true, createdAt: true, sender: true }, orderBy: { createdAt: 'asc' } })
    .catch((e) => [{ content: 'ERR ' + e.message, createdAt: new Date(), sender: '' }]);
  out.supportMessages = sup.map((s) => `${s.createdAt.toISOString().slice(0, 10)} ${s.sender} ${s.content.slice(0, 200)}`);
  const tr = await p.testerReport.findMany({ where: { createdAt: { gte: since }, outcome: { not: 'applied' } }, select: { provider: true, outcome: true, reason: true } });
  const tc = {};
  for (const t of tr) {
    const k = `${t.provider}|${t.outcome}|${t.reason.replace(/\d+/g, '#').slice(0, 100)}`;
    tc[k] = (tc[k] || 0) + 1;
  }
  out.testerFailures = Object.entries(tc).sort((a, b) => b[1] - a[1]).slice(0, 30);
  const sg = await p.featureSuggestion.findMany({ where: { createdAt: { gte: since } }, select: { title: true, details: true } });
  out.suggestions = sg.map((s) => `${s.title} — ${s.details.slice(0, 140)}`);
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log('ok', Object.keys(out).join(','));
} finally {
  await p.$disconnect();
}
