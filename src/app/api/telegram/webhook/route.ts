import { messageFor } from "@/lib/access/messages";
import {
  findUserByTelegramId,
  getUserAccess,
  withinRateLimit,
} from "@/lib/auth/store";
import {
  blockBot,
  botMessage,
  botReply,
  botWebhookAllowed,
  confirmBotLink,
  telegramCall,
} from "@/lib/community/bot";
import { botButton, botCommand, HEARD } from "@/lib/community/bot-commands";
import { esc } from "@/lib/community/bot-text";
import { notificationsEnabled } from "@/lib/community/notifications";
import {
  attachTelegramPrompt,
  replyFromTelegram,
  smsEnabled,
  telegramPromptToken,
} from "@/lib/community/sms";
import { SocialError } from "@/lib/social/errors";

export const maxDuration = 30;

type Chat = { id: number; type: string; title?: string };
type Message = {
  message_id: number;
  chat: Chat;
  from?: { id: number };
  text?: string;
  reply_to_message?: { message_id: number };
};
type Update = {
  message?: Message;
  callback_query?: {
    id: string;
    from: { id: number };
    data?: string;
    message?: Message;
  };
  my_chat_member?: {
    chat: Chat;
    from: { id: number };
    new_chat_member?: { status: string };
  };
};

/** The bot talks only in private chats, where the chat and the person are the same number. */
const privately = (chat: Chat | undefined, from: { id: number } | undefined) =>
  chat?.type === "private" && chat.id === from?.id;

/** The bot was added to a group: an administrator of the site gets the number for TELEGRAM_GROUP_ID. */
async function addedToGroup(chat: Chat, by: number) {
  const userId = await findUserByTelegramId(String(by));
  if (!userId || (await getUserAccess(userId)).site_role !== "admin") return;
  await botReply(by, {
    text: `Бот добавлен в «${esc(chat.title ?? "группу")}».\n\nЧтобы новости и открытые события появлялись там, задайте на сайте переменную\n<code>TELEGRAM_GROUP_ID=${chat.id}</code>`,
  });
}

async function smsButton(query: NonNullable<Update["callback_query"]>) {
  const token = query.data!.slice(4);
  const row = await telegramPromptToken(query.from.id, token);
  await telegramCall("answerCallbackQuery", {
    callback_query_id: query.id,
    text: row ? undefined : "Код ответа недействителен.",
  });
  if (!row) return;
  const prompt = await botMessage(
    query.from.id,
    "Напишите ответ на это сообщение.",
    { force_reply: true },
  );
  if (prompt.ok && prompt.messageId)
    await attachTelegramPrompt(row.user_id, token, prompt.messageId);
}

async function onButton(query: NonNullable<Update["callback_query"]>) {
  if (!query.data || !privately(query.message?.chat, query.from)) return;
  if (query.data.startsWith("sms:")) {
    if (smsEnabled()) await smsButton(query);
    return;
  }
  const { toast, reply } = await botButton(query.from.id, query.data);
  // the button shows a clock until it is answered
  await telegramCall("answerCallbackQuery", {
    callback_query_id: query.id,
    text: toast,
  });
  if (reply) await botReply(query.from.id, reply, query.message!.message_id);
}

async function onMessage(message: Message) {
  if (!message.text || !privately(message.chat, message.from)) return;
  const chat = message.chat.id;
  const code = /^\/start link_([\w-]{32})$/.exec(message.text)?.[1];
  if (code) {
    if (await confirmBotLink(chat, code)) {
      const { reply } = await botButton(chat, "bot:link");
      if (reply) await botReply(chat, reply);
    } else
      await botMessage(
        chat,
        "Ссылка недействительна. Откройте новую в настройках сайта MineOrt из этого аккаунта Telegram.",
      );
    return;
  }
  const answered = message.reply_to_message?.message_id;
  if (smsEnabled() && answered)
    try {
      if (await replyFromTelegram(chat, answered, message.text)) {
        await botMessage(chat, "Ответ отправлен.");
        return;
      }
    } catch (error) {
      if (!(error instanceof SocialError)) throw error;
      await botMessage(
        chat,
        messageFor(error.code) ?? "Не удалось отправить ответ.",
      );
      return;
    }
  const answer = await botCommand(chat, message.text, message.message_id);
  if (answer === HEARD)
    await telegramCall("setMessageReaction", {
      chat_id: chat,
      message_id: message.message_id,
      reaction: [{ type: "emoji", emoji: "👌" }],
    });
  else await botReply(chat, answer);
}

export async function POST(request: Request) {
  if (!notificationsEnabled() || !botWebhookAllowed(request))
    return new Response(null, { status: 404 });
  const update = (await request.json().catch(() => null)) as Update | null;
  if (!update) return new Response(null, { status: 400 });
  const done = new Response(null, { status: 204 });

  const member = update.my_chat_member;
  if (member) {
    const status = member.new_chat_member?.status;
    if (member.chat.type === "private") {
      if (status === "kicked") await blockBot(member.chat.id);
    } else if (status === "member" || status === "administrator")
      await addedToGroup(member.chat, member.from.id);
    return done;
  }
  const from = update.callback_query?.from.id ?? update.message?.from?.id;
  if (!from || !(await withinRateLimit(`bot:${from}`, 60, 30))) return done;
  if (update.callback_query) await onButton(update.callback_query);
  else if (update.message) await onMessage(update.message);
  return done;
}
