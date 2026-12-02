// One-off: every distinct screening question (key, a label, how many users saved it) to a JSON file (argv[2]).
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
const p = new PrismaClient();
try {
  const rows = await p.$queryRaw`
    SELECT trim(a."metadataJson"->>'questionKey') k, max(a."metadataJson"->>'questionLabel') label,
      count(DISTINCT a."actorUserId")::int users
    FROM "AuditLog" a
    WHERE a."action" IN ('user.screening_answer_saved', 'user.screening_issue_detected')
      AND coalesce(trim(a."metadataJson"->>'questionKey'), '') <> ''
    GROUP BY 1`;
  fs.writeFileSync(process.argv[2], JSON.stringify(rows));
  console.log(rows.length, 'questions');
} finally {
  await p.$disconnect();
}
