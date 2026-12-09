// Full database backup to JSON files (no pg_dump needed): one file per table in
// D:/Vishal/Autoapply/db-backups/<date-time>/, plus _summary.json with row counts.
// Run from the project root:  node scripts/backup-db.cjs
// Uses DATABASE_URL from .env (the same database the site uses). Read-only: it only runs SELECTs.
const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");

const BATCH = 2000;
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const outDir = path.resolve(__dirname, "..", "..", "db-backups", stamp);

// BigInt / Decimal / Buffer values in JSON.
const replacer = (_k, v) => {
  if (typeof v === "bigint") return v.toString();
  if (v && typeof v === "object" && v.type === "Buffer" && Array.isArray(v.data)) return { $base64: Buffer.from(v.data).toString("base64") };
  if (v && typeof v === "object" && typeof v.toFixed === "function" && typeof v.d !== "undefined") return v.toString(); // Prisma Decimal
  return v;
};

async function main() {
  const prisma = new PrismaClient();
  try {
    await prisma.$queryRawUnsafe("select 1");
  } catch (e) {
    console.error("Database not reachable yet:", String(e.message || e).split("\n").filter(Boolean).slice(-2).join(" "));
    process.exit(1);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const tables = await prisma.$queryRawUnsafe(
    `select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`
  );
  const summary = { takenAt: new Date().toISOString(), tables: {} };
  for (const { table_name: table } of tables) {
    const file = path.join(outDir, `${table}.json`);
    const out = fs.createWriteStream(file);
    out.write("[\n");
    let offset = 0;
    let total = 0;
    for (;;) {
      const rows = await prisma.$queryRawUnsafe(`select * from "public"."${table.replace(/"/g, '""')}" order by 1 limit ${BATCH} offset ${offset}`);
      for (const row of rows) {
        out.write((total ? ",\n" : "") + JSON.stringify(row, replacer));
        total++;
      }
      if (rows.length < BATCH) break;
      offset += BATCH;
    }
    out.write("\n]\n");
    await new Promise((r) => out.end(r));
    summary.tables[table] = total;
    console.log(`${table}: ${total} rows`);
  }
  fs.writeFileSync(path.join(outDir, "_summary.json"), JSON.stringify(summary, null, 2));
  await prisma.$disconnect();
  console.log(`\nBackup done: ${Object.keys(summary.tables).length} tables -> ${outDir}`);
}

main().catch((e) => {
  console.error("Backup failed:", e);
  process.exit(1);
});
