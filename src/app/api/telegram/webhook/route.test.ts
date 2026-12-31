import { beforeEach, describe, expect, it, vi } from "vitest";

const bot = vi.hoisted(() => ({
  blockBot: vi.fn(),
  botMessage: vi.fn(async () => ({ ok: true })),
  botReply: vi.fn(),
  botWebhookAllowed: vi.fn(() => true),
  confirmBotLink: vi.fn(async () => true),
  telegramCall: vi.fn(),
}));
const commands = vi.hoisted(() => ({
  HEARD: "heard",
  botCommand: vi.fn(async (): Promise<unknown> => ({ text: "answer" })),
  botButton: vi.fn(async () => ({ toast: "ok", reply: { text: "new" } })),
}));
const store = vi.hoisted(() => ({
  findUserByTelegramId: vi.fn(async () => "u1"),
  getUserAccess: vi.fn(async () => ({ site_role: "admin" })),
  withinRateLimit: vi.fn(async () => true),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/community/bot", () => bot);
vi.mock("@/lib/community/bot-commands", () => commands);
vi.mock("@/lib/auth/store", () => store);
vi.mock("@/lib/community/notifications", () => ({
  notificationsEnabled: () => true,
}));
vi.mock("@/lib/community/sms", () => ({
  smsEnabled: () => true,
  replyFromTelegram: vi.fn(async () => false),
  telegramPromptToken: vi.fn(async () => null),
  attachTelegramPrompt: vi.fn(),
}));

import { POST } from "./route";

const send = (update: unknown) =>
  POST(
    new Request("https://x.example/api/telegram/webhook", {
      method: "POST",
      body: JSON.stringify(update),
    }),
  );
const chat = { id: 7, type: "private" };
const message = (text: string, over = {}) => ({
  message: { message_id: 1, chat, from: { id: 7 }, text, ...over },
});

beforeEach(() => vi.clearAllMocks());

describe("telegram webhook", () => {
  it("does not exist for a request without the secret", async () => {
    bot.botWebhookAllowed.mockReturnValueOnce(false);
    expect((await send(message("/help"))).status).toBe(404);
    expect(commands.botCommand).not.toHaveBeenCalled();
  });

  it("answers commands in a private chat only", async () => {
    await send(message("/events"));
    expect(commands.botCommand).toHaveBeenCalledWith(7, "/events", 1);
    expect(bot.botReply).toHaveBeenCalledWith(7, { text: "answer" });
    vi.clearAllMocks();
    await send(message("/events", { chat: { id: -5, type: "group" } }));
    await send(message("/events", { from: { id: 8 } }));
    expect(commands.botCommand).not.toHaveBeenCalled();
  });

  it("marks words that went to the common chat instead of answering them", async () => {
    commands.botCommand.mockResolvedValueOnce("heard");
    await send(message("иду!"));
    expect(bot.telegramCall).toHaveBeenCalledWith(
      "setMessageReaction",
      expect.objectContaining({ chat_id: 7, message_id: 1 }),
    );
    expect(bot.botReply).not.toHaveBeenCalled();
  });

  it("answers a button and replaces the message it was under", async () => {
    await send({
      callback_query: {
        id: "q",
        from: { id: 7 },
        data: "ev:list",
        message: { message_id: 33, chat },
      },
    });
    expect(bot.telegramCall).toHaveBeenCalledWith("answerCallbackQuery", {
      callback_query_id: "q",
      text: "ok",
    });
    expect(bot.botReply).toHaveBeenCalledWith(7, { text: "new" }, 33);
  });

  it("connects by the link from the site and says when the link is old", async () => {
    const start = `/start link_${"a".repeat(32)}`;
    await send(message(start));
    expect(commands.botButton).toHaveBeenCalledWith(7, "bot:link");
    bot.confirmBotLink.mockResolvedValueOnce(false);
    await send(message(start));
    expect(commands.botButton).toHaveBeenCalledTimes(1);
    expect(bot.botMessage).toHaveBeenCalledTimes(1);
  });

  it("keeps quiet for somebody who sends too much", async () => {
    store.withinRateLimit.mockResolvedValueOnce(false);
    expect((await send(message("/help"))).status).toBe(204);
    expect(commands.botCommand).not.toHaveBeenCalled();
  });

  it("notices a blocked bot and tells an administrator the number of a group", async () => {
    await send({
      my_chat_member: {
        chat,
        from: { id: 7 },
        new_chat_member: { status: "kicked" },
      },
    });
    expect(bot.blockBot).toHaveBeenCalledWith(7);
    const added = {
      my_chat_member: {
        chat: { id: -100123, type: "supergroup", title: "Мы" },
        from: { id: 7 },
        new_chat_member: { status: "member" },
      },
    };
    await send(added);
    expect(JSON.stringify(bot.botReply.mock.calls)).toContain("-100123");
    vi.clearAllMocks();
    store.getUserAccess.mockResolvedValueOnce({ site_role: "player" });
    await send(added);
    expect(bot.botReply).not.toHaveBeenCalled();
  });
});
