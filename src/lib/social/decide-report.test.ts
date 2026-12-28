import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "./viewer";

type Result = { data?: unknown; error: { message: string } | null };

/** Answers for "table.operation"; every call made is kept in `calls`. */
const fake = vi.hoisted(() => ({
  answers: {} as Record<string, unknown>,
  calls: [] as string[],
}));

vi.mock("@/lib/supabase-admin", () => ({
  db: () => ({
    from: (table: string) => {
      let op = "select";
      const answer = () => {
        const key = `${table}.${op}`;
        fake.calls.push(key);
        return Promise.resolve(
          (fake.answers[key] as Result | undefined) ?? {
            data: [],
            error: null,
          },
        );
      };
      const chain: Record<string, unknown> = {
        maybeSingle: answer,
        then: (ok: never, bad: never) => answer().then(ok, bad),
      };
      for (const name of ["eq", "is", "in", "order", "limit"])
        chain[name] = () => chain;
      chain.select = () => chain;
      for (const name of ["update", "delete", "insert"])
        chain[name] = () => {
          op = name;
          return chain;
        };
      return chain;
    },
    rpc: (name: string) => {
      fake.calls.push(`rpc.${name}`);
      return Promise.resolve(
        (fake.answers[`rpc.${name}`] as Result | undefined) ?? {
          data: null,
          error: null,
        },
      );
    },
  }),
}));

const { decideReport } = await import("./store");
const moderator = { userId: "mod", canModerate: true } as Viewer;
const broken = { data: null, error: { message: "database is down" } };
const report = (target_type: string) => ({
  data: { id: "r", target_type, target_id: "t", status: "open" },
  error: null,
});

describe("a report is closed only after its target was dealt with", () => {
  beforeEach(() => {
    fake.answers = {};
    fake.calls = [];
  });

  it.each([
    ["post", "hide", "posts.update"],
    ["post", "delete", "posts.update"],
    ["marker", "hide", "map_markers.update"],
    ["marker", "delete", "map_markers.update"],
    ["media", "hide", "media.update"],
    ["media", "delete", "rpc.media_soft_delete_everywhere"],
    ["comment", "hide", "community_comments.update"],
  ] as const)("%s, %s: a failed change keeps it open", async (type, d, key) => {
    fake.answers = {
      "moderation_reports.select": report(type),
      "posts.select": { data: { id: "t", author_id: "x" }, error: null },
      "media.select": { data: { id: "t" }, error: null },
      [key]: broken,
    };
    await expect(decideReport(moderator, "r", d, "spam")).rejects.toThrow(
      "database is down",
    );
    expect(fake.calls).toContain(key);
    expect(fake.calls).not.toContain("moderation_reports.update");
    expect(fake.calls).not.toContain("rpc.write_audit");
  });

  it("does not mistake a failed lookup for content that is already gone", async () => {
    fake.answers = {
      "moderation_reports.select": report("media"),
      "media.select": broken,
    };
    await expect(decideReport(moderator, "r", "hide", "spam")).rejects.toThrow(
      "database is down",
    );
    expect(fake.calls).not.toContain("moderation_reports.update");
  });

  it("closes the report and writes the audit entry when all went well", async () => {
    fake.answers = { "moderation_reports.select": report("post") };
    await decideReport(moderator, "r", "hide", "spam");
    expect(fake.calls).toEqual([
      "moderation_reports.select",
      "posts.update",
      "moderation_reports.update",
      "rpc.write_audit",
    ]);
  });
});
