import { beforeEach, expect, test, vi } from "vitest";

const rpc = vi.fn();
const removed: string[][] = [];
let stored: { id: string; server_id: string; payload: unknown }[] = [];
vi.mock("@/lib/supabase-admin", () => ({
  db: () => ({
    rpc,
    from: () => ({
      select: () => ({
        order: () => ({ limit: async () => ({ data: stored, error: null }) }),
      }),
      delete: () => ({
        in: async (_: string, ids: string[]) => {
          removed.push(ids);
          return { error: null };
        },
      }),
    }),
  }),
}));

const { keepFailures, replayFailures } = await import("./intake");

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const join = (n: number) => ({
  event_id: id(n),
  type: "player.join",
  player_uuid: id(99),
  occurred_at: new Date().toISOString(),
});

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: [], error: null });
  removed.length = 0;
  stored = [];
});

test("reads again only what the site understands now, each server on its own", async () => {
  stored = [
    { id: "a", server_id: "one", payload: join(1) },
    { id: "b", server_id: "two", payload: join(2) },
    { id: "c", server_id: "one", payload: { type: "player.unheard" } },
    { id: "d", server_id: "one", payload: join(3) },
  ];
  expect(await replayFailures()).toBe(3);
  expect(
    rpc.mock.calls.map(([, p]) => [p.p_server, p.p_events.length]),
  ).toEqual([
    ["one", 2],
    ["two", 1],
  ]);
  expect(removed).toEqual([["a", "d"], ["b"]]);
});

test("a failed reading keeps the events", async () => {
  stored = [{ id: "a", server_id: "one", payload: join(1) }];
  rpc.mockResolvedValue({ data: null, error: { message: "down" } });
  await expect(replayFailures()).rejects.toThrow("down");
  expect(removed).toEqual([]);
});

test("nothing refused means no request", async () => {
  await keepFailures("one", []);
  expect(rpc).not.toHaveBeenCalled();
});
