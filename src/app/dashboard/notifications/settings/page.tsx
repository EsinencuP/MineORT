import { notFound, redirect } from "next/navigation";
import { toggleNotificationMuteAction } from "@/app/actions/notifications";
import { NotificationSettingsForm } from "@/components/notifications/settings-form";
import { TelegramCard } from "@/components/notifications/telegram-card";
import { PendingButton } from "@/components/social/pending-button";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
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
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <Breadcrumbs
        items={[
          { label: "Личный кабинет", href: "/dashboard" },
          { label: "Уведомления", href: "/dashboard/notifications" },
          { label: "Настройка" },
        ]}
      />
      <h1 className="mt-3 mb-5 text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
        Что и куда присылать
      </h1>
      <div className="mb-4 empty:hidden">
        <Notice
          error={sp.error}
          ok={sp.ok}
          okTexts={{ saved: "Настройки сохранены.", unlinked: "Бот отключён." }}
        />
      </div>
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_316px]">
        <NotificationSettingsForm
          value={preferences}
          staff={staff}
          back={HERE}
        />
        <div className="flex flex-col gap-4 max-lg:order-first">
          <TelegramCard state={state ?? "none"} available={!!botUsername()} />
          {muted.size > 0 && (
            <Card className="sm:p-5">
              <h2 className="text-lg">Не присылаем</h2>
              <ul className="mt-1">
                {[...muted].map((scope) => (
                  <li
                    key={scope}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    {mutedName(scope)}
                    <form action={toggleNotificationMuteAction}>
                      <input type="hidden" name="return_to" value={HERE} />
                      <input type="hidden" name="scope" value={scope} />
                      <input type="hidden" name="unmute" value="1" />
                      <PendingButton
                        variant="ghost"
                        className="min-h-11 px-3 text-sm"
                        pendingText="…"
                      >
                        Вернуть
                      </PendingButton>
                    </form>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
