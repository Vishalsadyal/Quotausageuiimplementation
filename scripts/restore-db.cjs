// Loads a backup made by scripts/backup-db.cjs into a NEW, EMPTY database.
//   1. Create the tables on the new database first:
//        set DATABASE_URL to the new database, then: npx prisma migrate deploy
//   2. node scripts/restore-db.cjs "<backup folder>" "<new database url>"
// Refuses to write into a table that already has rows (so it can never mix data into a live database).
// Tables are filled parents-first (foreign keys), then the row counts are compared with _summary.json.
const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");

const [dir, targetUrl] = process.argv.slice(2);
if (!dir || !targetUrl) {
  console.error('Usage: node scripts/restore-db.cjs "<backup folder>" "<new database url>"');
  process.exit(1);
}
const BATCH = 500;
const q = (name) => `"${String(name).replace(/"/g, '""')}"`;

async function main() {
  const summary = JSON.parse(fs.readFileSync(path.join(dir, "_summary.json"), "utf8"));
  const prisma = new PrismaClient({ datasources: { db: { url: targetUrl } } });

  const existing = new Set(
    (await prisma.$queryRawUnsafe(`select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'`)).map((r) => r.table_name)
  );
  const tables = Object.keys(summary.tables).filter((t) => t !== "_prisma_migrations");
  const missing = tables.filter((t) => !existing.has(t));
  if (missing.length) throw new Error(`Run "npx prisma migrate deploy" on the new database first. Missing tables: ${missing.join(", ")}`);
  for (const t of tables) {
    const [{ n }] = await prisma.$queryRawUnsafe(`select count(*)::int as n from "public".${q(t)}`);
    if (n > 0) throw new Error(`Table ${t} already has ${n} rows on the new database. Restore only into an empty database.`);
  }

  // Parents first: a table waits until every table it points to (other than itself) is loaded.
  const fks = await prisma.$queryRawUnsafe(`
    select tc.table_name as child, ccu.table_name as parent
    from information_schema.table_constraints tc
    join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
    where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'`);
  const deps = new Map(tables.map((t) => [t, new Set()]));
  for (const { child, parent } of fks) if (deps.has(child) && child !== parent && deps.has(parent)) deps.get(child).add(parent);
  const order = [];
  const done = new Set();
  while (order.length < tables.length) {
    const ready = tables.filter((t) => !done.has(t) && [...deps.get(t)].every((p) => done.has(p)));
    if (!ready.length) throw new Error("Foreign key cycle between: " + tables.filter((t) => !done.has(t)).join(", "));
    for (const t of ready) {
      order.push(t);
      done.add(t);
    }
  }

  for (const t of order) {
    const rows = JSON.parse(fs.readFileSync(path.join(dir, `${t}.json`), "utf8"));
    for (let i = 0; i < rows.length; i += BATCH) {
      const chunk = JSON.stringify(rows.slice(i, i + BATCH));
      await prisma.$executeRawUnsafe(`insert into "public".${q(t)} select * from json_populate_recordset(null::"public".${q(t)}, $1::json)`, chunk);
    }
    const [{ n }] = await prisma.$queryRawUnsafe(`select count(*)::int as n from "public".${q(t)}`);
    const want = summary.tables[t];
    console.log(`${n === want ? "OK  " : "DIFF"} ${t}: ${n} / ${want}`);
    if (n !== want) throw new Error(`Row count mismatch in ${t}`);
  }
  await prisma.$disconnect();
  console.log(`\nRestore done: ${order.length} tables, all row counts match the backup.`);
}

main().catch((e) => {
  console.error("Restore stopped:", e.message || e);
  process.exit(1);
});
