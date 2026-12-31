/**
 * Commands of the bot. No imports here: scripts/telegram-webhook.ts reads this file without a build
 * and sends the same list to Telegram.
 */
export const BOT_COMMANDS = [
  { command: "server", description: "Сервер: работает ли и кто играет" },
  { command: "chat", description: "Общий чат с игрой и сайтом" },
  { command: "events", description: "Ближайшие события и запись" },
  { command: "profile", description: "Ваш профиль" },
  { command: "stats", description: "Ваша статистика в игре" },
  { command: "projects", description: "Общие проекты" },
  { command: "atlas", description: "Карта мира" },
  { command: "settings", description: "Какие уведомления присылать" },
  { command: "link", description: "Код для команды /mineort link" },
  { command: "help", description: "Что умеет бот" },
];
