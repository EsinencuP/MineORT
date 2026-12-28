import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  listFiles,
  localPath,
  mirrorFiles,
  pgEnv,
  prune,
  selectKept,
  type StorageApi,
} from "./backup-lib";

/** The parts of the Storage API the backup uses, over a plain list of keys. */
const fakeStorage = (keys: string[]) => {
  const downloads: string[] = [];
  const api: StorageApi = {
    list: async (prefix, { limit, offset }) => {
      const inside = keys
        .filter((k) => !prefix || k.startsWith(`${prefix}/`))
        .map((k) => (prefix ? k.slice(prefix.length + 1) : k));
      const names = [...new Set(inside.map((k) => k.split("/")[0]))];
      return {
        data: names.slice(offset, offset + limit).map((name) => ({
          name,
          id: inside.includes(name) ? "id" : null,
        })),
        error: null,
      };
    },
    download: async (key) => {
      downloads.push(key);
      return key.includes("broken")
        ? { data: null, error: { message: "gone" } }
        : { data: new Blob([key]), error: null };
    },
  };
  return { api, downloads };
};

let dir: string;
beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), "backup-"))));
afterEach(() => fs.rmSync(dir, { recursive: true }));

const day = (n: number, month = "12") =>
  `2026-${month}-${String(n).padStart(2, "0")}T030000Z`;
const makeBackup = (name: string, files: string[]) => {
  fs.mkdirSync(path.join(dir, name));
  fs.writeFileSync(
    path.join(dir, name, "manifest.json"),
    JSON.stringify({ files }),
  );
};

describe("backup", () => {
  it("lists nested folders and more than one page", async () => {
    const keys = [
      "a/1.webp",
      "a/b/2.webp",
      ...Array.from({ length: 1500 }, (_, i) => `many/${i}.webp`),
    ];
    expect((await listFiles(fakeStorage(keys).api)).sort()).toEqual(
      keys.sort(),
    );
  });

  it("downloads only new files and leaves nothing half written", async () => {
    const { api, downloads } = fakeStorage([]);
    expect(await mirrorFiles(api, ["a/1", "a/2"], dir)).toBe(2);
    expect(await mirrorFiles(api, ["a/1", "a/2", "a/3"], dir)).toBe(1);
    expect(downloads).toEqual(["a/1", "a/2", "a/3"]);
    await expect(mirrorFiles(api, ["a/broken"], dir)).rejects.toThrow("gone");
    expect(fs.readdirSync(path.join(dir, "a")).sort()).toEqual(["1", "2", "3"]);
  });

  it("refuses a key that leads out of the folder", () => {
    expect(() => localPath(dir, "../evil")).toThrow("unsafe");
    expect(() => localPath(dir, "a/../../evil")).toThrow("unsafe");
  });

  it("keeps 14 daily copies and the first of each of 3 months", () => {
    const names = [
      ...Array.from({ length: 28 }, (_, i) => day(i + 1)),
      day(5, "11"),
      day(20, "11"),
      day(3, "10"),
      day(3, "09"),
    ];
    const kept = selectKept(names);
    expect(kept.size).toBe(17);
    for (const n of [day(28), day(15), day(1), day(5, "11"), day(3, "10")])
      expect(kept.has(n), n).toBe(true);
    for (const n of [day(14), day(20, "11"), day(3, "09")])
      expect(kept.has(n), n).toBe(false);
  });

  it("prunes old copies and unreferenced files, and never touches anything else", async () => {
    const { api } = fakeStorage([]);
    await mirrorFiles(api, ["x/old", "x/new"], path.join(dir, "storage"));
    for (let i = 2; i <= 17; i++)
      makeBackup(day(i), i < 4 ? ["x/old"] : ["x/new"]);
    fs.mkdirSync(path.join(dir, day(1))); // unfinished: no manifest
    fs.writeFileSync(path.join(dir, "notes.txt"), "mine");
    expect(prune(dir)).toEqual({ backups: 1, files: 0 }); // day 2 is the first of the month
    makeBackup(day(18), ["x/new"]);
    fs.rmSync(path.join(dir, day(2)), { recursive: true });
    makeBackup(day(1, "11"), ["x/new"]);
    expect(prune(dir).files).toBe(1);
    expect(fs.existsSync(path.join(dir, "storage/x/new"))).toBe(true);
    expect(fs.existsSync(path.join(dir, "notes.txt"))).toBe(true);
    expect(fs.existsSync(path.join(dir, day(1)))).toBe(true);
  });

  it("does not delete files when no complete copy exists", async () => {
    await mirrorFiles(fakeStorage([]).api, ["x/1"], path.join(dir, "storage"));
    expect(prune(dir)).toEqual({ backups: 0, files: 0 });
  });

  it("asks for TLS on a remote database and reads escaped passwords", () => {
    const env = pgEnv("postgresql://u.ref:p%40ss@db.example:6543/postgres");
    expect(env).toMatchObject({
      PGSSLMODE: "require",
      PGPASSWORD: "p@ss",
      PGPORT: "6543",
      PGUSER: "u.ref",
    });
    expect(env.PGOPTIONS).toBe(process.env.PGOPTIONS);
  });
});
