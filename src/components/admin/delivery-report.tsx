import { EmptyState } from "@/components/ui/states";
import type { DeliveryRow } from "@/lib/community/notifications";
import {
  CHANNELS,
  NOTIFICATION_TYPES,
  type NotificationKind,
} from "@/lib/community/preferences";

const COLUMNS = [
  ["delivered", "Доставлено"],
  ["waiting", "Ждёт"],
  ["late", "Не уходит"],
  ["stopped", "Отменено"],
] as const;

/** What became of the messages to Telegram and the game: a stuck queue is visible at once. */
export function DeliveryReport({ rows }: { rows: DeliveryRow[] }) {
  if (!rows.length)
    return <EmptyState title="Сообщений в Telegram и игру не было" />;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-line border-b">
              <th className="p-2">Уведомление</th>
              <th className="p-2">Куда</th>
              {COLUMNS.map(([key, title]) => (
                <th key={key} className="p-2 text-right">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={`${r.channel}:${r.kind}`}
                className="border-line border-b"
              >
                <td className="p-2">
                  {NOTIFICATION_TYPES[r.kind as NotificationKind]?.[1] ??
                    r.kind}
                </td>
                <td className="p-2">{CHANNELS[r.channel]}</td>
                {COLUMNS.map(([key]) => (
                  <td
                    key={key}
                    className={`p-2 text-right tabular-nums ${key === "late" && r.late ? "text-danger font-semibold" : ""}`}
                  >
                    {r[key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-ink-muted mt-3 max-w-prose text-sm">
        «Ждёт»: время ещё не пришло или игрок не в игре. «Не уходит»: Telegram
        не принимает сообщение дольше 15 минут. «Отменено»: игрок выключил
        уведомление, закрыл доступ или событие изменилось.
      </p>
    </>
  );
}
