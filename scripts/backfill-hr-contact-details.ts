/**
 * One-off: fills workMode / jobType / experience / location (and fixes made-up job titles) on HR
 * contacts saved before the job-detail filters existed. Post links cannot be recovered: older
 * extension versions never sent them. Dry run by default; pass --apply to write.
 *   npx tsx -r dotenv/config scripts/backfill-hr-contact-details.ts [--apply]
 */
import { PrismaClient } from "@prisma/client";
import { extractJobDetails, stripPostHeader } from "../src/lib/hr-job-details";

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");

async function main() {
  const rows = await prisma.hrContact.findMany({ select: { id: true, jobTitle: true, location: true, postSnippet: true } });
  const stats = { rows: rows.length, changed: 0, workMode: 0, jobType: 0, exp: 0, location: 0, title: 0 };
  const examples: unknown[] = [];
  for (const row of rows) {
    const snippet = stripPostHeader(row.postSnippet);
    const job = extractJobDetails({ jobTitle: row.jobTitle, postText: snippet, location: row.location });
    const data: Record<string, unknown> = {};
    if (job.workMode) (data.workMode = job.workMode), stats.workMode++;
    if (job.jobType) (data.jobType = job.jobType), stats.jobType++;
    if (job.expMin !== null) (data.expMin = job.expMin), (data.expMax = job.expMax), stats.exp++;
    if (job.location && job.location !== row.location) (data.location = job.location), stats.location++;
    if (job.jobTitle !== row.jobTitle) (data.jobTitle = job.jobTitle), stats.title++;
    if (snippet && snippet !== row.postSnippet) data.postSnippet = snippet;
    if (!Object.keys(data).length) continue;
    stats.changed++;
    if (examples.length < 12) examples.push({ before: row.jobTitle, after: job.jobTitle, ...job, snippet: snippet.slice(0, 100) });
    if (apply) await prisma.hrContact.update({ where: { id: row.id }, data });
  }
  console.log(JSON.stringify(examples, null, 1));
  console.log(apply ? "APPLIED" : "DRY RUN", stats);
}

main().finally(() => prisma.$disconnect());
