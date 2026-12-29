import {
  linkTelegramBotAction,
  unlinkTelegramBotAction,
} from "@/app/actions/notifications";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";

export type BotState = "none" | "pending" | "connected" | "blocked";

const TEXT: Record<BotState, string> = {
  connected: "Бот подключён и присылает то, что отмечено ниже.",
  blocked: "Бот заблокирован в Telegram. Откройте диалог и подключите снова.",
  pending: "Подтвердите подключение в Telegram. Код действует пять минут.",
  none: "Подключите бота, и напоминания придут, даже когда сайт закрыт.",
};

/** One line over the settings: is the bot there, and the button to it. */
export function TelegramCard({
  state,
  available,
}: {
  state: BotState;
  /** The site has a bot at all. */
  available: boolean;
}) {
  const on = state === "connected";
  return (
    <Card
      aria-labelledby="telegram"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 sm:py-3"
    >
      <h2 id="telegram" className="scroll-mt-24 text-lg">
        Telegram
      </h2>
      <p className="max-sm:w-full sm:min-w-56 sm:flex-1">
        {available ? TEXT[state] : "Бот пока не настроен."}
      </p>
      {available && (
        <form action={on ? unlinkTelegramBotAction : linkTelegramBotAction}>
          <PendingButton
            variant={on ? "ghost" : "primary"}
            pendingText="Секунду…"
          >
            {on
              ? "Отключить бота"
              : state === "blocked"
                ? "Подключить заново"
                : "Подключить бота"}
          </PendingButton>
        </form>
      )}
    </Card>
  );
}
