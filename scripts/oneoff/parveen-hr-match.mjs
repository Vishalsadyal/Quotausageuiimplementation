import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
const RE = /\b(wordpress|word press|wp developer|woocommerce|php|laravel|joomla|shopify|drupal|cms developer|elementor)\b/i;
try {
  const total = await p.hrContact.count();
  const all = await p.hrContact.findMany({ select: { id:true, kind:true, jobTitle:true, company:true, location:true, workMode:true, jobType:true, expMin:true, expMax:true, postSnippet:true, keywords:true, postUrl:true, lastSeenAt:true } });
  const m = all.filter(c => RE.test(c.jobTitle) || RE.test(c.keywords) || RE.test(c.postSnippet));
  const byTitle = m.filter(c => RE.test(c.jobTitle) || RE.test(c.keywords));
  const expOk = c => (c.expMin == null || c.expMin <= 6) && (c.expMax == null || c.expMax >= 3);
  const remote = m.filter(c => c.workMode === 'remote');
  const remoteFit = remote.filter(c => expOk(c) && c.jobType !== 'internship');
  const modeCount = {}; for (const c of m) modeCount[c.workMode||'(unknown)'] = (modeCount[c.workMode||'(unknown)']||0)+1;
  console.log({ total, matched: m.length, matchedOnTitleOrKeywords: byTitle.length, modeCount, remote: remote.length, remoteFitExpNotIntern: remoteFit.length,
    allFitExpNotIntern: m.filter(c => expOk(c) && c.jobType !== 'internship').length });
  for (const c of remote) console.log('-', c.jobTitle, '|', c.company, '|', c.location, '|', c.jobType, '|', c.expMin, '-', c.expMax, '|', c.kind, '|', c.lastSeenAt.toISOString().slice(0,10), expOk(c) && c.jobType!=='internship' ? 'FIT' : 'no');
  const u = await p.user.findFirst({ where: { OR: [{ email: { contains: 'parveen', mode: 'insensitive' } }, { name: { contains: 'parveen', mode: 'insensitive' } }] }, select: { id:true, email:true, name:true } });
  console.log('user', u);
  if (u) console.log('deliveries', await p.hrContactDelivery.count({ where: { userId: u.id } }));
} finally { await p.$disconnect(); }
