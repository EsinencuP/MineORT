import { beforeEach, describe, expect, it, vi } from "vitest";
import { SocialError } from "@/lib/social/errors";

const chat = vi.hoisted(() => ({
  chatEnabled: vi.fn(() => true),
  chatForGame: vi.fn(async () => ({
    last: 9,
    interval_ms: 2000,
    messages: [],
  })),
  say: vi.fn(),
}));
const auth = vi.hoisted(() => ({
  authenticateBridge: vi.fn(async (): Promise<unknown> => ({ serverId: "s" })),
  isAuthError: (x: unknown) => x instanceof Response,
  bridgeJson: (body: unknown, status = 200) => Response.json(body, { status }),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/community/chat", () => chat);
vi.mock("@/lib/bridge/auth", () => auth);
vi.mock("@/lib/community/player", () => ({
  communityPlayer: vi.fn(async (uuid: unknown) =>
    uuid === "known" ? { userId: "u1", nickname: "Kai" } : null,
  ),
}));

import { POST } from "./route";

const send = (body: unknown) =>
  POST(
    new Request("https://x.example/api/bridge/v1/community/chat", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }) as never,
  );
const line = (text: string, player_uuid = "known") => ({
  player_uuid,
  text,
  operation_id: `op-${text}`,
});

beforeEach(() => vi.clearAllMocks());

describe("the chat exchange with the game", () => {
  it("does not exist while the chat is off, and asks for the signature", async () => {
    chat.chatEnabled.mockReturnValueOnce(false);
    expect((await send({})).status).toBe(404);
    auth.authenticateBridge.mockResolvedValueOnce(
      new Response(null, { status: 401 }),
    );
    expect((await send({ messages: [line("a")] })).status).toBe(401);
    expect(chat.say).not.toHaveBeenCalled();
  });

  it("keeps the words of known players in their order and answers with the news", async () => {
    const res = await send({
      messages: [line("a"), line("b", "stranger"), line("c")],
      after: 7,
    });
    expect(chat.say.mock.calls).toEqual([
      ["u1", "game", "a", "op-a"],
      ["u1", "game", "c", "op-c"],
    ]);
    expect(chat.chatForGame).toHaveBeenCalledWith(7);
    expect(await res.json()).toEqual({
      last: 9,
      interval_ms: 2000,
      messages: [],
    });
  });

  it("goes on after a refused line and starts from the newest without a number", async () => {
    chat.say.mockRejectedValueOnce(new SocialError("chat_rate_limited"));
    expect((await send({ messages: [line("a"), line("b")] })).status).toBe(200);
    expect(chat.say).toHaveBeenCalledTimes(2);
    expect(chat.chatForGame).toHaveBeenCalledWith(null);
  });

  it("does not hide a failure: the server sends the same lines again", async () => {
    chat.say.mockRejectedValueOnce(new Error("no database"));
    await expect(send({ messages: [line("a")] })).rejects.toThrow(
      "no database",
    );
  });

  it("refuses what is not an exchange", async () => {
    const many = Array.from({ length: 21 }, (_, i) => line(String(i)));
    for (const body of [
      "{",
      { messages: {} },
      { messages: many },
      { after: -1 },
      { after: "7" },
    ])
      expect((await send(body)).status).toBe(400);
    expect(chat.say).not.toHaveBeenCalled();
  });
});
