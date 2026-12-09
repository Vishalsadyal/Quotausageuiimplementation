// After a restore: copies rows created or changed on the OLD database since the backup into the NEW one
// (insert, or update the row with the same id). Run it right after the live site points at the new database.
//   node scripts/sync-new-rows.cjs "<old database url>" "<new database url>" "<backup time, ISO>"
// Reads the old database only. Tables without an "id" column or a createdAt/updatedAt column are listed, not copied.
const { PrismaClient } = require("@prisma/client");

const [oldUrl, newUrl, since, flag] = process.argv.slice(2);
// --insert-only: add missing rows but never overwrite one (use after the site already writes to the new database).
const INSERT_ONLY = flag === "--insert-only";
if (!oldUrl || !newUrl || !since || Number.isNaN(Date.parse(since))) {
  console.error('Usage: node scripts/sync-new-rows.cjs "<old url>" "<new url>" "<backup time ISO>"');
  process.exit(1);
}
const q = (name) => `"${String(name).replace(/"/g, '""')}"`;
const replacer = (_k, v) => (typeof v === "bigint" ? v.toString() : v);

async function main() {
  const oldDb = new PrismaClient({ datasources: { db: { url: oldUrl } } });
  const newDb = new PrismaClient({ datasources: { db: { url: newUrl } } });

  const cols = await newDb.$queryRawUnsafe(
    `select table_name, column_name from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position`
  );
  const byTable = new Map();
  for (const { table_name: t, column_name: c } of cols) {
    if (!byTable.has(t)) byTable.set(t, []);
    byTable.get(t).push(c);
  }
  // Parents first (same order as the restore).
  const fks = await newDb.$queryRawUnsafe(`
    select tc.table_name as child, ccu.table_name as parent
    from information_schema.table_constraints tc
    join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
    where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'`);
  const tables = [...byTable.keys()].filter((t) => t !== "_prisma_migrations");
  const deps = new Map(tables.map((t) => [t, new Set()]));
  for (const { child, parent } of fks) if (deps.has(child) && child !== parent && deps.has(parent)) deps.get(child).add(parent);
  const order = [];
  const done = new Set();
  while (order.length < tables.length) {
    const ready = tables.filter((t) => !done.has(t) && [...deps.get(t)].every((p) => done.has(p)));
    if (!ready.length) throw new Error("Foreign key cycle");
    for (const t of ready) {
      order.push(t);
      done.add(t);
    }
  }

  const fkCols = await newDb.$queryRawUnsafe(`
    select kcu.table_name as child, kcu.column_name as ccol, ccu.table_name as parent, ccu.column_name as pcol
    from information_schema.table_constraints tc
    join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
    join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
    where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'`);
  let total = 0;
  for (const t of order) {
    const c = byTable.get(t);
    const stamps = ["updatedAt", "createdAt"].filter((x) => c.includes(x));
    if (!c.includes("id") || !stamps.length) {
      console.log(`---- ${t}: not copied (no id or no createdAt/updatedAt column)`);
      continue;
    }
    const where = stamps.map((s) => `${q(s)} > $1::timestamptz`).join(" or ");
    let rows = await oldDb.$queryRawUnsafe(`select * from "public".${q(t)} where ${where}`, since);
    if (!rows.length) continue;
    // Skip rows pointing at a parent row the new database doesn't have (the old one did not enforce every link).
    let orphans = 0;
    for (const fk of fkCols.filter((f) => f.child === t && f.parent !== t)) {
      const refs = [...new Set(rows.map((r) => r[fk.ccol]).filter((v) => v !== null && v !== undefined).map(String))];
      if (!refs.length) continue;
      const found = await newDb.$queryRawUnsafe(
        `select ${q(fk.pcol)}::text as k from "public".${q(fk.parent)} where ${q(fk.pcol)}::text = any($1::text[])`,
        refs
      );
      const ok = new Set(found.map((r) => r.k));
      const before = rows.length;
      rows = rows.filter((r) => r[fk.ccol] === null || r[fk.ccol] === undefined || ok.has(String(r[fk.ccol])));
      orphans += before - rows.length;
    }
    if (orphans) console.log(`     ${t}: skipped ${orphans} rows pointing at missing parents`);
    if (!rows.length) continue;
    const setCols = c.filter((x) => x !== "id");
    const set = setCols.length && !INSERT_ONLY ? `do update set ${setCols.map((x) => `${q(x)} = excluded.${q(x)}`).join(", ")}` : "do nothing";
    for (let i = 0; i < rows.length; i += 500) {
      await newDb.$executeRawUnsafe(
        `insert into "public".${q(t)} select * from json_populate_recordset(null::"public".${q(t)}, $1::json) ${INSERT_ONLY ? "on conflict do nothing" : `on conflict ("id") ${set}`}`,
        JSON.stringify(rows.slice(i, i + 500), replacer)
      );
    }
    total += rows.length;
    console.log(`SYNC ${t}: ${rows.length} new/changed rows`);
  }
  await oldDb.$disconnect();
  await newDb.$disconnect();
  console.log(`\nSync done: ${total} rows copied from the old database (changed after ${since}).`);
}

main().catch((e) => {
  console.error("Sync stopped:", e.message || e);
  process.exit(1);
});
