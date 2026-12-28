// Backup of the database and of the uploaded files. Usage (see docs/operations/backup.md):
//   BACKUP_DB_URL=... BACKUP_DIR=... npm run backup
// Each run makes one folder with the database dump; files are kept once, in a shared mirror.
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import {
  BUCKET,
  countRows,
  listFiles,
  mirrorFiles,
  pgEnv,
  prune,
  query,
  run,
  type Manifest,
} from "./backup-lib.ts";

const dbUrl = process.env.BACKUP_DB_URL;
const dir = process.env.BACKUP_DIR;
if (!dbUrl || !dir) {
  console.error("BACKUP_DB_URL and BACKUP_DIR are required.");
  process.exit(1);
}
const started = Date.now();
const siteUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const siteKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const env = pgEnv(dbUrl);

async function report(error: string | null, details: object) {
  // Tells the site that a fresh copy exists; /admin/system and the alerts look at this record.
  const text = (v: string) => `'${v.replaceAll("'", "''")}'`;
  await query(
    env,
    `select public.record_job_run('backup', ${error ? text(error) : "null"}, ${text(JSON.stringify(details))}::jsonb)`,
  );
}

try {
  const now = new Date().toISOString();
  const name = now.slice(0, 19).replaceAll(":", "") + "Z"; // 2026-12-28T031500Z
  const target = path.join(dir, name);
  fs.mkdirSync(target, { recursive: true });
  const dump = path.join(target, "database.dump");

  // The file list comes first: a file uploaded meanwhile is only missing from this copy, while a
  // row that points to a file is never newer than the dump.
  const storage =
    siteUrl && siteKey
      ? createClient(siteUrl, siteKey, {
          auth: { persistSession: false },
        }).storage.from(BUCKET)
      : null;
  await run(
    "pg_dump",
    ["--format=custom", "--schema=public", "--no-owner", `--file=${dump}`],
    env,
  );
  const files = storage
    ? (await listFiles(storage)).filter((k) => !k.startsWith("incoming/"))
    : [];
  const downloaded = storage
    ? await mirrorFiles(storage, files, path.join(dir, "storage"))
    : 0;

  const [known] = await query(
    env,
    "select to_regclass('supabase_migrations.schema_migrations') is not null",
  );
  const [migration] =
    known === "t"
      ? await query(
          env,
          "select max(version) from supabase_migrations.schema_migrations",
        )
      : ["unknown"];
  const rows = await countRows(dump);
  const manifest: Manifest = {
    createdAt: now,
    migration: migration ?? "unknown",
    dump: "database.dump",
    bytes: fs.statSync(dump).size,
    rows,
    files,
  };
  // Written last: a folder without a manifest is an unfinished copy and is never counted.
  fs.writeFileSync(
    path.join(target, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );
  const pruned = prune(dir);
  const summary = {
    seconds: Math.round((Date.now() - started) / 1000),
    megabytes: Math.round(manifest.bytes / 1e4) / 100,
    tables: Object.keys(rows).length,
    rows: Object.values(rows).reduce((a, b) => a + b, 0),
    files: files.length,
    downloaded,
    pruned: pruned.backups,
  };
  await report(null, summary);
  console.log(`Backup ${target} is complete.`, summary);
  if (!storage)
    console.warn("Uploaded files are NOT included: Supabase keys are not set.");
} catch (e) {
  const message = e instanceof Error ? e.message : String(e);
  console.error("Backup failed:", message);
  await report(message.slice(0, 300), {}).catch(() => {});
  process.exit(1);
}
