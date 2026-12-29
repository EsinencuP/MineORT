import { notFound, redirect } from "next/navigation";
import { toggleNotificationMuteAction } from "@/app/actions/notifications";
import { NotificationSettingsForm } from "@/components/notifications/settings-form";
import { TelegramCard } from "@/components/notifications/telegram-card";
import { SettingsFrame } from "@/components/portal/settings-frame";
import { PendingButton } from "@/components/social/pending-button";
import { Disclosure } from "@/components/ui/disclosure";
import { RowList } from "@/components/ui/row";
import { isStaff } from "@/lib/auth/store";
import { botStatus, botUsername } from "@/lib/community/bot";
import {
  mutedScopes,
  notificationPreferences,
  notificationsEnabled,
} from "@/lib/community/notifications";
import {
  NOTIFICATION_CATEGORIES,
  type Category,
} from "@/lib/community/preferences";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Настройка уведомлений" };

const HERE = "/dashboard/notifications/settings";
const MUTED: Record<string, string> = {
  event: "Событие",
  post: "Публикация",
  project: "Проект",
  build: "Постройка",
  guild: "Доска гильдии",
  marker: "Книга гостей",
  dialog: "Переписка с игроком",
};
const mutedName = (scope: string) => {
  const [type, id] = scope.split(":");
  return type === "category"
    ? `Всё из раздела «${NOTIFICATION_CATEGORIES[id as Category] ?? id}»`
    : (MUTED[type] ?? "Обсуждение");
};

export default async function NotificationSettingsPage({
  searchParams,
}: PageProps<"/dashboard/notifications/settings">) {
  if (!notificationsEnabled()) notFound();
  const { userId } = await getViewer();
  if (!userId) redirect(`/login?return_to=${encodeURIComponent(HERE)}`);
  const [preferences, muted, state, staff, sp] = await Promise.all([
    notificationPreferences(userId),
    mutedScopes(userId),
    botStatus(userId),
    isStaff(userId),
    searchParams,
  ]);
  return (
    <SettingsFrame
      current="notifications"
      feedback={sp}
      okTexts={{ saved: "Настройки сохранены.", unlinked: "Бот отключён." }}
    >
      <div className="flex flex-col gap-4">
        <TelegramCard state={state ?? "none"} available={!!botUsername()} />
        <NotificationSettingsForm
          value={preferences}
          staff={staff}
          back={HERE}
        />
        {muted.size > 0 && (
          <Disclosure label={`Об этом не присылаем, ${muted.size}`}>
            <RowList className="max-w-xl">
              {[...muted].map((scope) => (
                <li
                  key={scope}
                  className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-4"
                >
                  {mutedName(scope)}
                  <form action={toggleNotificationMuteAction}>
                    <input type="hidden" name="return_to" value={HERE} />
                    <input type="hidden" name="scope" value={scope} />
                    <input type="hidden" name="unmute" value="1" />
                    <PendingButton variant="ghost" pendingText="…">
                      Вернуть
                    </PendingButton>
                  </form>
                </li>
              ))}
            </RowList>
          </Disclosure>
        )}
      </div>
    </SettingsFrame>
  );
}
