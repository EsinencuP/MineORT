import { beforeEach, describe, expect, it, vi } from "vitest";
import { SocialError } from "@/lib/social/errors";

const bot = vi.hoisted(() => ({
  beginGameBotLink: vi.fn(),
  botStatus: vi.fn(async () => "connected"),
  connectBot: vi.fn(),
  unlinkBot: vi.fn(),
  setBotChat: vi.fn(async () => true),
  inBotChat: vi.fn(async () => false),
}));
const chat = vi.hoisted(() => ({
  chatEnabled: vi.fn(() => true),
  canReadChat: vi.fn(() => true),
  readChat: vi.fn(async () => [
    {
      id: 1,
      name: "Kai_Stone",
      look: { title: "feat_dragon", color: null },
      source: "game",
      text: "Кто <у> портала?",
      at: "2026-12-31T12:00:00Z",
    },
  ]),
  say: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./bot", () => bot);
vi.mock("./chat", () => chat);
vi.mock("@/lib/auth/store", () => ({
  findUserByTelegramId: async (id: string) => (id === "7" ? "u1" : null),
  getUserAccess: async () => ({
    account_status: "active",
    site_role: "player",
  }),
}));
vi.mock("@/lib/social/authors", () => ({
  authorsOf: async () => new Map([["u1", { name: "Kai", nick: "Kai" }]]),
}));
vi.mock("@/lib/social/viewer", () => ({ playerViewer: async () => ({}) }));

import { botButton, botCommand, HEARD } from "./bot-commands";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/;

beforeEach(() => vi.clearAllMocks());

describe("the common chat in the bot", () => {
  it("shows the last words and begins to listen", async () => {
    const answer = await botCommand(7, "/chat", 1);
    expect(bot.setBotChat).toHaveBeenCalledWith("u1", true);
    expect(answer).toMatchObject({
      text: expect.stringContaining(
        "[Dragonborn] <b>Kai_Stone</b>: Кто &lt;у&gt; портала?",
      ),
    });
    expect(chat.say).not.toHaveBeenCalled();
  });

  it("says words written after the command, once for a repeated update", async () => {
    expect(await botCommand(7, "/chat@my_bot иду к вам", 5)).toBe(HEARD);
    await botCommand(7, "/chat@my_bot иду к вам", 5);
    await botCommand(7, "/chat иду", 6);
    const [first, again, next] = chat.say.mock.calls;
    expect(first.slice(0, 3)).toEqual(["u1", "telegram", "иду к вам"]);
    expect(first[3]).toMatch(UUID);
    expect(again[3]).toBe(first[3]);
    expect(next[3]).not.toBe(first[3]);
  });

  it("sends plain words only while the player is in the chat", async () => {
    expect(await botCommand(7, "привет", 1)).toMatchObject({
      text: expect.stringContaining("/chat"),
    });
    expect(chat.say).not.toHaveBeenCalled();
    bot.inBotChat.mockResolvedValueOnce(true);
    expect(await botCommand(7, "привет", 2)).toBe(HEARD);
    await botCommand(7, "/stop", 3);
    expect(bot.setBotChat).toHaveBeenLastCalledWith("u1", false);
  });

  it("explains a refusal and keeps strangers out", async () => {
    chat.say.mockRejectedValueOnce(new SocialError("chat_forbidden"));
    expect(await botCommand(7, "/chat привет", 1)).toMatchObject({
      text: expect.stringContaining("после первого входа"),
    });
    await botCommand(8, "/chat привет", 1);
    expect(chat.say).toHaveBeenCalledTimes(1);
    chat.canReadChat.mockReturnValue(false);
    await botCommand(7, "/chat", 1);
    await botButton(7, "chat:show");
    expect(chat.readChat).not.toHaveBeenCalled();
    chat.canReadChat.mockReturnValue(true);
  });
});
