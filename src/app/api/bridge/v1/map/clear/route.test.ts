import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() =>
  vi.fn(async (): Promise<unknown> => ({ data: 13, error: null })),
);
const auth = vi.hoisted(() => ({
  authenticateBridge: vi.fn(async (): Promise<unknown> => ({ serverId: "s" })),
  isAuthError: (x: unknown) => x instanceof Response,
  bridgeJson: (body: unknown, status = 200) => Response.json(body, { status }),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase-admin", () => ({ db: () => ({ rpc }) }));
vi.mock("@/lib/bridge/auth", () => auth);
vi.mock("@/lib/community/player", () => ({
  communityPlayer: async (uuid: unknown) =>
    uuid === "known" ? { userId: "u1", nickname: "Kai" } : null,
}));

import { POST } from "./route";

const send = (body: string) =>
  POST(
    new Request("https://x.example/api/bridge/v1/map/clear", {
      method: "POST",
      body,
    }) as never,
  );

beforeEach(() => vi.clearAllMocks());

describe("clearing the map from the game", () => {
  it("clears only for a signed request that says what to clear", async () => {
    auth.authenticateBridge.mockResolvedValueOnce(
      new Response(null, { status: 401 }),
    );
    expect((await send('{"drawing":true}')).status).toBe(401);
    for (const body of ["{", "null", "{}", '{"drawing":"yes"}'])
      expect((await send(body)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("names the player, or nobody for the console", async () => {
    const res = await send('{"drawing":false,"player_uuid":"known"}');
    expect(await res.json()).toEqual({ markers: 13 });
    await send('{"drawing":true}');
    expect(rpc.mock.calls).toEqual([
      ["map_clear", { p_server: "s", p_actor: "u1", p_drawing: false }],
      ["map_clear", { p_server: "s", p_actor: null, p_drawing: true }],
    ]);
  });

  it("does not report a failure as done", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "down" } });
    await expect(send('{"drawing":true}')).rejects.toThrow("down");
  });
});
