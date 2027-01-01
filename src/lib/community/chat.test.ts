import { beforeEach, describe, expect, it, vi } from "vitest";

/** Answers of the database in the order of the questions. */
const answers = vi.hoisted(() => [] as unknown[]);
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/map/realtime", () => ({ broadcast: vi.fn() }));
vi.mock("@/lib/supabase-admin", () => ({
  db: () => {
    const query: unknown = new Proxy(
      {},
      {
        get: (_, step) =>
          step === "then"
            ? (done: (v: unknown) => void) =>
                done({ data: answers.shift(), error: null })
            : () => query,
      },
    );
    return query;
  },
}));
vi.mock("@/lib/social/authors", () => ({
  authorsOf: async () =>
    new Map([
      [
        "u1",
        {
          name: "Kai_Stone",
          look: { title: "feat_dragon", color: "feat_fish" },
        },
      ],
      ["u2", { name: "Noor_K", look: { title: null, color: null } }],
    ]),
}));

import { chatForGame } from "./chat";

const at = new Date().toISOString();
const row = (id: number, user_id: string, body: string) => ({
  id,
  user_id,
  source: "site",
  body,
  created_at: at,
});

beforeEach(() => void answers.splice(0));

describe("the chat for the game", () => {
  it("brings the tag and the colour of each author with the words", async () => {
    answers.push({ id: 9, created_at: at }, [
      row(9, "u2", "и я"),
      row(8, "u1", "иду"),
    ]);
    expect(await chatForGame(7)).toMatchObject({
      last: 9,
      messages: [
        {
          from: "Kai_Stone",
          source: "site",
          text: "иду",
          look: { tag: "Dragonborn", tag_color: "#c9a2ff", color: "#7db4ff" },
        },
        { from: "Noor_K", text: "и я", look: null },
      ],
    });
  });

  it("begins with the next message after the start of the server", async () => {
    answers.push({ id: 9, created_at: at });
    expect(await chatForGame(null)).toMatchObject({ last: 9, messages: [] });
  });

  it("is asked more often while people talk", async () => {
    answers.push({ id: 9, created_at: at });
    expect(await chatForGame(9)).toMatchObject({ interval_ms: 2_000 });
    answers.push({ id: 9, created_at: "2026-12-31T12:00:00Z" });
    expect(await chatForGame(9)).toMatchObject({ interval_ms: 8_000 });
  });
});
