// Loads a backup into a database that already has the schema (all migrations applied) and no
// players yet. Usage (see docs/operations/backup.md):
//   RESTORE_DB_URL=... npm run restore -- <backup folder> [--files] [--overwrite]
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import {
  BUCKET,
  countRows,
  localPath,
  pgEnv,
  query,
  readManifest,
  run,
} from "./backup-lib.ts";

const [folder, ...flags] = process.argv.slice(2);
const dbUrl = process.env.RESTORE_DB_URL;
if (!folder || !dbUrl) {
  console.error(
    "Usage: RESTORE_DB_URL=... npm run restore -- <backup folder> [--files] [--overwrite]",
  );
  process.exit(1);
}
const started = Date.now();
const manifest = readManifest(path.join(folder, "manifest.json"));
const dump = path.join(folder, manifest.dump);
const env = pgEnv(dbUrl, true);
console.log(
  `Backup of ${manifest.createdAt}, migration ${manifest.migration}. Target: ${env.PGHOST}/${env.PGDATABASE}`,
);

const [users] = await query(env, "select count(*) from public.users");
if (Number(users) > 0 && !flags.includes("--overwrite")) {
  console.error(
    `The target already has ${users} users. Nothing was changed. Add --overwrite to replace ALL its data.`,
  );
  process.exit(1);
}
const expected = await countRows(dump);
const present = new Set(
  await query(
    env,
    "select tablename from pg_tables where schemaname = 'public'",
  ),
);
const unknown = Object.keys(expected).filter((t) => !present.has(t));
if (unknown.length) {
  console.error(
    `The target has no table ${unknown.join(", ")}. Apply the migrations of the same version first.`,
  );
  process.exit(1);
}

// Migrations may have added rows of their own; the backup has them as well.
const list = [...present].map((t) => `public."${t}"`).join(", ");
await query(env, `truncate ${list}`);
await run(
  "pg_restore",
  [
    "--data-only",
    "--schema=public",
    "--no-owner",
    "--single-transaction",
    "--exit-on-error",
    `--dbname=${env.PGDATABASE}`,
    dump,
  ],
  env,
);

const counts = await query(
  env,
  Object.keys(expected)
    .map((t) => `select '${t}=' || count(*) from public."${t}"`)
    .join(" union all "),
);
const actual = Object.fromEntries(
  counts.map((c) => c.split("=") as [string, string]),
);
const wrong = Object.entries(expected).filter(
  ([t, n]) => Number(actual[t]) !== n,
);
if (wrong.length) {
  console.error("Row counts differ:", wrong.map(([t]) => t).join(", "));
  process.exit(1);
}
await query(env, "analyze");
console.log(
  `Database restored and checked: ${Object.keys(expected).length} tables, ${Object.values(expected).reduce((a, b) => a + b, 0)} rows.`,
);

if (flags.includes("--files")) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error("--files needs the Supabase address and service key");
  const storage = createClient(url, key, {
    auth: { persistSession: false },
  }).storage.from(BUCKET);
  const root = path.join(path.dirname(path.resolve(folder)), "storage");
  const { data: known } = await createClient(url, key, {
    auth: { persistSession: false },
  })
    .from("media")
    .select("storage_key, mime");
  const mime = new Map((known ?? []).map((m) => [m.storage_key, m.mime]));
  let done = 0;
  for (const file of manifest.files) {
    const { error } = await storage.upload(
      file,
      fs.readFileSync(localPath(root, file)),
      { upsert: true, contentType: mime.get(file) ?? "image/webp" },
    );
    if (error) throw new Error(`upload ${file}: ${error.message}`);
    done++;
  }
  console.log(`Files uploaded: ${done}.`);
}
console.log(`Finished in ${Math.round((Date.now() - started) / 1000)} s.`);
