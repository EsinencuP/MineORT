import { updateNotificationPreferencesAction } from "@/app/actions/notifications";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import {
  CHANNELS,
  kindsOf,
  NOTIFICATION_CATEGORIES,
  type Category,
  type Channel,
  type Preferences,
} from "@/lib/community/preferences";

const REMINDERS = [
  [15, "За 15 минут"],
  [60, "За час"],
  [1440, "За день"],
  [5, "За 5 минут"],
] as const;
const ZONES = [
  ["Europe/Chisinau", "Кишинёв"],
  ["Europe/Kaliningrad", "Калининград"],
  ["Europe/Moscow", "Москва, Минск"],
  ["Europe/Samara", "Самара"],
  ["Asia/Yekaterinburg", "Екатеринбург"],
  ["Asia/Almaty", "Алматы"],
  ["Asia/Novosibirsk", "Новосибирск"],
  ["Asia/Vladivostok", "Владивосток"],
  ["Europe/Warsaw", "Варшава, Берлин"],
  ["Europe/London", "Лондон"],
];

const channels = Object.entries(CHANNELS) as [Channel, string][];
const field =
  "bg-paper text-ink border-line min-h-11 w-full rounded-xl border px-3 text-base";
const box = "size-5.5 cursor-pointer accent-[color:var(--brand-600)]";
const label = "flex flex-col gap-1.5 font-medium";

/** One table: what to tell about and where. Every box is saved as it is shown. */
export function NotificationSettingsForm({
  value: p,
  staff,
  back,
}: {
  value: Preferences;
  staff: boolean;
  back: string;
}) {
  const groups = (
    Object.entries(NOTIFICATION_CATEGORIES) as [Category, string][]
  ).filter(([category]) => staff || category !== "staff");
  const zones = ZONES.some(([zone]) => zone === p.timezone)
    ? ZONES
    : [[p.timezone, p.timezone], ...ZONES];
  return (
    <form
      action={updateNotificationPreferencesAction}
      className="flex min-w-0 flex-col gap-4"
    >
      <input type="hidden" name="return_to" value={back} />
      <Card className="sm:p-5">
        <table className="w-full border-collapse">
          <caption className="sr-only">
            Отметьте, куда присылать каждое уведомление
          </caption>
          <thead>
            <tr className="text-ink-muted text-sm max-sm:text-xs">
              <th scope="col">
                <span className="sr-only">О чём</span>
              </th>
              {channels.map(([channel, name]) => (
                <th
                  key={channel}
                  scope="col"
                  className="h-8 w-20 font-medium max-sm:w-15"
                >
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map(([category, name]) => (
            <tbody key={category}>
              <tr>
                <th
                  colSpan={4}
                  scope="colgroup"
                  className="pt-5 pb-1 text-left text-lg font-semibold"
                >
                  {name}
                </th>
              </tr>
              {kindsOf(p, category).map(({ kind, title, on }) => (
                <tr key={kind}>
                  <th
                    scope="row"
                    className="border-line border-b pr-2 text-left font-normal"
                  >
                    {title}
                  </th>
                  {channels.map(([channel, where]) => (
                    <td key={channel} className="border-line border-b">
                      <label className="flex min-h-12 cursor-pointer items-center justify-center">
                        <input
                          type="checkbox"
                          name={`${kind}:${channel}`}
                          defaultChecked={on[channel]}
                          aria-label={`${title}: ${where}`}
                          className={box}
                        />
                      </label>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </Card>
      <Card className="flex flex-col gap-5 sm:p-5">
        <fieldset>
          <legend className="mb-1 font-medium">
            Когда напоминать о событии
          </legend>
          <div className="flex flex-wrap gap-x-6">
            {REMINDERS.toSorted(([a], [b]) => b - a).map(([minutes, text]) => (
              <label key={minutes} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  name="reminder"
                  value={minutes}
                  defaultChecked={p.reminder_minutes.includes(minutes)}
                  className={box}
                />
                {text}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            В Telegram присылать
            <select
              className={field}
              name="telegram_mode"
              defaultValue={p.telegram_mode}
            >
              <option value="instant">Сразу</option>
              <option value="digest">Раз в день, в 18:00</option>
            </select>
          </label>
          <label className={label}>
            Ваше время
            <select className={field} name="timezone" defaultValue={p.timezone}>
              {zones.map(([zone, city]) => (
                <option key={zone} value={zone}>
                  {city}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Не писать с
            <input
              type="time"
              className={field}
              name="quiet_from"
              defaultValue={p.quiet_from?.slice(0, 5)}
            />
          </label>
          <label className={label}>
            до
            <input
              type="time"
              className={field}
              name="quiet_to"
              defaultValue={p.quiet_to?.slice(0, 5)}
            />
          </label>
        </div>
        <p className="text-ink-muted text-sm">
          В тихие часы бот молчит, а сообщения придут после них. Оставьте оба
          поля пустыми, чтобы бот писал в любое время.
        </p>
        <PendingButton className="self-start" pendingText="Сохраняем…">
          Сохранить
        </PendingButton>
      </Card>
    </form>
  );
}
