import {
  linkTelegramBotAction,
  unlinkTelegramBotAction,
} from "@/app/actions/notifications";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";

export type BotState = "none" | "pending" | "connected" | "blocked";

const TEXT: Record<BotState, string> = {
  connected:
    "Бот подключён. Он присылает то, что отмечено в столбце «Telegram».",
  blocked:
    "Бот заблокирован в Telegram. Снова откройте диалог и подключите его.",
  pending: "Подтвердите подключение в Telegram. Код действует пять минут.",
  none: "Подключите бота, и напоминания придут в Telegram, даже когда сайт закрыт.",
};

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
    <Card className="flex flex-col items-start gap-3 sm:p-5">
      <h2 id="telegram" className="scroll-mt-24 text-lg">
        Telegram
      </h2>
      <p>{available ? TEXT[state] : "Бот пока не настроен."}</p>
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
