// Shared by backup.ts and restore.ts. Needs the PostgreSQL 17 tools (pg_dump, pg_restore, psql) on PATH.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

export const BUCKET = "media";
export const KEEP_DAILY = 14;
export const KEEP_MONTHLY = 3;

export type Manifest = {
  createdAt: string;
  migration: string;
  dump: string;
  bytes: number;
  rows: Record<string, number>;
  files: string[];
};

/** The connection string goes through the environment: arguments are visible in the process list. */
export function pgEnv(url: string, replica = false): NodeJS.ProcessEnv {
  const u = new URL(url);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)) || "postgres",
    PGCLIENTENCODING: "UTF8",
    PGCONNECT_TIMEOUT: "20",
  };
  const local = ["localhost", "127.0.0.1"].includes(u.hostname);
  env.PGSSLMODE =
    u.searchParams.get("sslmode") ?? (local ? "prefer" : "require");
  // Foreign keys and the append-only triggers must not fire while old rows are loaded.
  if (replica) env.PGOPTIONS = "-c session_replication_role=replica";
  return env;
}

export function run(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  onLine?: (line: string) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env,
      stdio: ["ignore", onLine ? "pipe" : "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr!.on("data", (d) => (stderr = (stderr + d).slice(-2000)));
    const lines = onLine
      ? new Promise<void>((done) => {
          const rl = readline.createInterface({ input: child.stdout! });
          rl.on("line", onLine);
          rl.on("close", done);
        })
      : Promise.resolve();
    child.on("error", reject);
    child.on("close", async (code) => {
      await lines;
      if (code === 0) resolve();
      else
        reject(new Error(`${command} exited with ${code}: ${stderr.trim()}`));
    });
  });
}

export async function query(
  env: NodeJS.ProcessEnv,
  sql: string,
): Promise<string[]> {
  const out: string[] = [];
  await run("psql", ["-XAtq", "-v", "ON_ERROR_STOP=1", "-c", sql], env, (l) =>
    out.push(l),
  );
  return out.filter(Boolean);
}

/** Reads the whole dump back: proves that it can be read and says how many rows each table has. */
export async function countRows(dump: string): Promise<Record<string, number>> {
  const rows: Record<string, number> = {};
  let table: string | null = null;
  await run(
    "pg_restore",
    ["--data-only", "--file=-", dump],
    process.env,
    (line) => {
      if (table !== null) {
        if (line === "\\.") table = null;
        else rows[table]++;
        return;
      }
      const m = /^COPY public\.("?)([\w]+)\1 .*FROM stdin;$/.exec(line);
      if (m) {
        table = m[2];
        rows[table] = 0;
      }
    },
  );
  if (!Object.keys(rows).length) throw new Error("the dump has no tables");
  return rows;
}

export type StorageApi = {
  list: (
    prefix: string,
    options: { limit: number; offset: number },
  ) => Promise<{
    data: { name: string; id: string | null }[] | null;
    error: { message: string } | null;
  }>;
  download: (
    key: string,
  ) => Promise<{ data: Blob | null; error: { message: string } | null }>;
};

/** Every object of the bucket. Folders come back from the API as entries without an id. */
export async function listFiles(
  storage: StorageApi,
  prefix = "",
): Promise<string[]> {
  const out: string[] = [];
  const page = 1000;
  for (let offset = 0; ; offset += page) {
    const { data, error } = await storage.list(prefix, { limit: page, offset });
    if (error) throw new Error(`storage list "${prefix}": ${error.message}`);
    for (const item of data ?? []) {
      const key = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) out.push(...(await listFiles(storage, key)));
      else out.push(key);
    }
    if ((data ?? []).length < page) return out;
  }
}

/** A key from the outside must stay inside the backup folder. */
export function localPath(root: string, key: string): string {
  const full = path.resolve(root, key);
  if (!full.startsWith(path.resolve(root) + path.sep))
    throw new Error(`unsafe storage key: ${key}`);
  return full;
}

/** Downloads what is not in the mirror yet. Keys are never reused, so an existing file is current. */
export async function mirrorFiles(
  storage: StorageApi,
  keys: string[],
  root: string,
  parallel = 6,
): Promise<number> {
  const missing = keys.filter((k) => !fs.existsSync(localPath(root, k)));
  let next = 0;
  await Promise.all(
    Array.from({ length: parallel }, async () => {
      while (next < missing.length) {
        const key = missing[next++];
        const { data, error } = await storage.download(key);
        if (error || !data)
          throw new Error(`storage download ${key}: ${error?.message}`);
        const target = localPath(root, key);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        // Rename at the end: an interrupted download never looks like a finished one.
        fs.writeFileSync(
          `${target}.part`,
          Buffer.from(await data.arrayBuffer()),
        );
        fs.renameSync(`${target}.part`, target);
      }
    }),
  );
  return missing.length;
}

export const readManifest = (file: string) =>
  JSON.parse(fs.readFileSync(file, "utf8")) as Manifest;

/** Which backups to keep: the newest daily ones and the first one of each recent month. */
export function selectKept(names: string[]): Set<string> {
  const sorted = [...names].sort().reverse();
  const kept = new Set(sorted.slice(0, KEEP_DAILY));
  const firstOfMonth = new Map<string, string>();
  for (const n of sorted) firstOfMonth.set(n.slice(0, 7), n);
  for (const n of [...firstOfMonth.values()].slice(0, KEEP_MONTHLY))
    kept.add(n);
  return kept;
}

/** Removes old backups and the files that no remaining backup mentions. */
export function prune(dir: string): { backups: number; files: number } {
  const names = fs
    .readdirSync(dir)
    .filter((n) => /^\d{4}-\d{2}-\d{2}T\d{6}Z$/.test(n));
  const complete = names.filter((n) =>
    fs.existsSync(path.join(dir, n, "manifest.json")),
  );
  const kept = selectKept(complete);
  let backups = 0;
  for (const n of complete)
    if (!kept.has(n)) {
      fs.rmSync(path.join(dir, n), { recursive: true });
      backups++;
    }
  const wanted = new Set(
    [...kept].flatMap(
      (n) => readManifest(path.join(dir, n, "manifest.json")).files,
    ),
  );
  const root = path.join(dir, "storage");
  let files = 0;
  if (kept.size && fs.existsSync(root))
    for (const entry of fs.readdirSync(root, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (!entry.isFile()) continue;
      const full = path.join(entry.parentPath, entry.name);
      const key = path.relative(root, full).split(path.sep).join("/");
      if (!wanted.has(key)) {
        fs.rmSync(full);
        files++;
      }
    }
  return { backups, files };
}
