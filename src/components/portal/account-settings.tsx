import Link from "next/link";
import { unlinkGameAction } from "@/app/actions/access";
import { PendingButton } from "@/components/social/pending-button";
import { Button } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { DialogButton } from "@/components/ui/menu";

/** What is linked to the account, and the ways out of it. */
export function AccountSettings({
  nick,
  telegram,
  rulesAccepted,
  canUnlink,
}: {
  nick: string | null;
  /** The name in Telegram, or just that it is linked. */
  telegram: string;
  rulesAccepted: boolean;
  canUnlink: boolean;
}) {
  const row = "flex min-h-14 flex-wrap items-center gap-x-6 gap-y-1 py-2";
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card aria-label="Мой аккаунт" className="py-2 sm:py-2">
        <dl className="divide-line divide-y">
          <div className={row}>
            <dt className="text-ink-muted w-40">Telegram</dt>
            <dd className="font-medium wrap-anywhere">{telegram}</dd>
          </div>
          <div className={row}>
            <dt className="text-ink-muted w-40">Ник в Minecraft</dt>
            <dd className="flex flex-1 flex-wrap items-center justify-between gap-x-4 font-medium wrap-anywhere">
              {nick ?? "Не указан"}
              {canUnlink && (
                <DialogButton
                  label="Отвязать Minecraft"
                  className={buttonClass("secondary")}
                >
                  <form
                    action={unlinkGameAction}
                    className="flex flex-col items-start gap-4"
                  >
                    <input
                      type="hidden"
                      name="return_to"
                      value="/dashboard?tab=settings"
                    />
                    <p>
                      Ник и доступ останутся. Статистика и точки смерти снова
                      появятся, когда вы введёте новый код из игры.
                    </p>
                    <PendingButton>Отвязать</PendingButton>
                  </form>
                </DialogButton>
              )}
            </dd>
          </div>
          <div className={row}>
            <dt className="text-ink-muted w-40">Правила</dt>
            <dd className="font-medium">
              {rulesAccepted ? (
                "Приняты"
              ) : (
                <Link
                  href="/onboarding/minecraft"
                  className="text-brand-700 font-semibold underline underline-offset-4"
                >
                  Прочитать и принять
                </Link>
              )}
            </dd>
          </div>
        </dl>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form action="/api/auth/logout" method="post">
          <Button type="submit" variant="secondary">
            Выйти
          </Button>
        </form>
        <Link
          href="/dashboard/delete"
          className="text-danger hover:bg-danger-bg rounded-btn inline-flex min-h-11 items-center px-4 font-semibold"
        >
          Удалить аккаунт
        </Link>
      </div>
    </div>
  );
}
