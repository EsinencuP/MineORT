import { notFound, redirect } from "next/navigation";
import { updateCalendarSubscriptionAction } from "@/app/actions/notifications";
import { CopyButton } from "@/components/portal/copy-button";
import { SettingsFrame } from "@/components/portal/settings-frame";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import {
  calendarSubscriptionConfigured,
  calendarSubscriptionPath,
} from "@/lib/social/calendar-token";
import { calendarEnabled } from "@/lib/social/events";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "События в вашем календаре" };

export default async function CalendarSubscriptionPage() {
  if (!calendarEnabled()) notFound();
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login?return_to=%2Fdashboard%2Fcalendar");
  const path = await calendarSubscriptionPath(viewer.userId);
  const url = path
    ? new URL(path, process.env.APP_URL || "http://localhost:3000").href
    : null;
  return (
    <SettingsFrame current="calendar">
      <Card
        aria-label="События в вашем календаре"
        className="flex max-w-3xl flex-col items-start gap-4"
      >
        <p>
          Ваши события MineOrt появятся в календаре телефона или компьютера.
          Переносы и отмены он подхватит сам.
        </p>
        {url && (
          <div className="flex w-full flex-wrap gap-2">
            <input
              aria-label="Личная ссылка календаря"
              value={url}
              readOnly
              className="field min-h-11 min-w-0 flex-1"
            />
            <CopyButton text={url} label="Копировать" />
          </div>
        )}
        {calendarSubscriptionConfigured() ? (
          <form
            action={updateCalendarSubscriptionAction}
            className="flex flex-wrap gap-2"
          >
            <PendingButton
              variant={url ? "secondary" : "primary"}
              name="operation"
              value="issue"
            >
              {url ? "Заменить ссылку" : "Получить ссылку"}
            </PendingButton>
            {url && (
              <PendingButton variant="ghost" name="operation" value="revoke">
                Отключить
              </PendingButton>
            )}
          </form>
        ) : (
          <p>Подписка пока недоступна.</p>
        )}
        {url && (
          <p className="text-ink-muted text-sm">
            Ссылка личная, не показывайте её другим. После замены старая
            перестанет работать.
          </p>
        )}
      </Card>
    </SettingsFrame>
  );
}
