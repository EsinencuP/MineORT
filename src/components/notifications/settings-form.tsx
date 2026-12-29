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
import { ChannelTable } from "./channel-table";

const REMINDERS = [
  [1440, "За день"],
  [60, "За час"],
  [15, "За 15 минут"],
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

const field = "field min-h-11 w-full font-normal";
const label = "flex flex-col gap-1.5 font-medium";

/** Where to send what, and when. Everything is saved as it is shown. */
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
  )
    .filter(([category]) => staff || category !== "staff")
    .map(([id, name]) => ({ id, name, kinds: kindsOf(p, id) }));
  const zones = ZONES.some(([zone]) => zone === p.timezone)
    ? ZONES
    : [[p.timezone, p.timezone], ...ZONES];
  return (
    <form
      action={updateNotificationPreferencesAction}
      className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6"
    >
      <input type="hidden" name="return_to" value={back} />
      <Card aria-label="Куда присылать" className="py-2 sm:py-2">
        <ChannelTable
          channels={Object.entries(CHANNELS) as [Channel, string][]}
          groups={groups}
        />
      </Card>
      <div className="flex flex-col gap-4">
        <Card aria-label="Когда присылать" className="flex flex-col gap-4">
          <fieldset>
            <legend className="font-medium">Напоминать о событии</legend>
            <div className="grid grid-cols-2 gap-x-4">
              {REMINDERS.map(([minutes, text]) => (
                <label
                  key={minutes}
                  className="flex min-h-11 items-center gap-2.5"
                >
                  <input
                    type="checkbox"
                    name="reminder"
                    value={minutes}
                    defaultChecked={p.reminder_minutes.includes(minutes)}
                  />
                  {text}
                </label>
              ))}
            </div>
          </fieldset>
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
          <fieldset>
            <legend className="mb-1.5 font-medium">
              Тихие часы в Telegram
            </legend>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="time"
                aria-label="Не писать с"
                className="field min-h-11 min-w-0 flex-1 font-normal"
                name="quiet_from"
                defaultValue={p.quiet_from?.slice(0, 5)}
              />
              до
              <input
                type="time"
                aria-label="Не писать до"
                className="field min-h-11 min-w-0 flex-1 font-normal"
                name="quiet_to"
                defaultValue={p.quiet_to?.slice(0, 5)}
              />
            </div>
          </fieldset>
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
        </Card>
        <PendingButton pendingText="Сохраняем…">Сохранить</PendingButton>
      </div>
    </form>
  );
}
