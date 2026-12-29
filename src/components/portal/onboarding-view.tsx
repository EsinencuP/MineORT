import Link from "next/link";
import {
  redeemInvitationAction,
  reserveNickAction,
  submitApplicationAction,
  withdrawApplicationAction,
} from "@/app/actions/access";
import { Button, ButtonLink } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { DialogButton } from "@/components/ui/menu";
import { Tabs } from "@/components/ui/tabs";
import { messageFor } from "@/lib/access/messages";
import { MinecraftAvatar } from "./minecraft-avatar";
import { NickField } from "./nick-field";
import { StepIndicator, StepMark, type StepState } from "./step-indicator";

export type OnboardingProps = {
  nick: string | null;
  nickLocked: boolean;
  rulesAccepted: boolean;
  invitePrefill: string | null;
  application: {
    status: "pending" | "approved" | "rejected" | "withdrawn";
    reason?: string | null;
    retryOn?: string | null;
  } | null;
  viaInvitation: boolean;
  membershipApproved: boolean;
  whitelistApplied: boolean;
  error: string | null;
  ok: string | null;
  supportContact?: string | null;
  /** Design preview: buttons are disabled, nothing is submitted. */
  preview?: boolean;
  /** Design preview only: pre-typed nickname. */
  previewNick?: string;
  /** Bridge server state; "unknown" = no game server is registered with the site yet. */
  serverState?: "online" | "offline" | "paused" | "unknown";
};

const NICK_ERRORS = new Set([
  "nick_invalid_format",
  "nick_taken",
  "nick_quarantined",
  "nick_locked",
]);
const OK_TEXT: Record<string, string> = {
  nick: "Ник сохранён.",
  invite: "Приглашение принято.",
  applied: "Заявка отправлена.",
  withdrawn: "Заявка отозвана.",
  rules: "Правила приняты.",
};

const LABEL = "flex flex-col gap-1.5 font-medium";
const FIELD = "field min-h-11 w-full font-normal";
const HERE = (
  <input type="hidden" name="return_to" value="/onboarding/minecraft" />
);

function RulesCheckbox() {
  return (
    <label className="flex min-h-11 items-start gap-3 py-2.5">
      <input
        type="checkbox"
        name="rules"
        required
        className="mt-0.5 shrink-0"
      />
      <span>
        Я ознакомился с{" "}
        <Link
          href="/rules"
          target="_blank"
          className="text-brand-700 font-semibold underline underline-offset-4"
        >
          правилами сервера
        </Link>
      </span>
    </label>
  );
}

/** The way to the server: only the step that is open now, never the ones behind or ahead. */
export function OnboardingView(p: OnboardingProps) {
  const err = p.error;
  const nickError = err && NICK_ERRORS.has(err) ? messageFor(err) : null;
  const globalError = err && !NICK_ERRORS.has(err) ? messageFor(err) : null;
  const hasNick = !!p.nick;
  const pending = p.application?.status === "pending";
  const rejected =
    p.application?.status === "rejected" && !p.membershipApproved;
  const approved = p.membershipApproved;
  const ready = approved && p.whitelistApplied;
  const disabled = !!p.preview;

  const steps: { label: string; state: StepState }[] = [
    { label: "Telegram", state: "done" },
    { label: "Minecraft", state: hasNick ? "done" : "current" },
    { label: "Доступ", state: ready ? "done" : hasNick ? "current" : "todo" },
  ];

  const [heading, sub] = !hasNick
    ? [
        "Теперь подключим Minecraft",
        "Укажите ник, с которым будете играть. Доступ на сервер откроется для него.",
      ]
    : ready
      ? [
          "Можно подключаться",
          "Сервер подтвердил ваш доступ. Заходите под этим ником.",
        ]
      : approved
        ? [
            "Доступ одобрен",
            p.serverState === "unknown"
              ? "Игровой сервер ещё не подключён к сайту. Как только он заработает, вас добавят сами. Сайтом можно пользоваться уже сейчас."
              : "Сервер применяет ваш доступ, обычно это пара минут. Сайтом можно пользоваться уже сейчас.",
          ]
        : pending
          ? [
              "Заявка на рассмотрении",
              "Администрация посмотрит её и напишет вам о решении.",
            ]
          : rejected
            ? [
                "Заявка отклонена",
                [
                  p.application?.reason && `Причина: ${p.application.reason}.`,
                  p.application?.retryOn &&
                    `Новую можно подать с ${p.application.retryOn}.`,
                  p.supportContact &&
                    `Связь с администрацией: ${p.supportContact}.`,
                ]
                  .filter(Boolean)
                  .join(" "),
              ]
            : [
                "Осталось получить доступ",
                "По приглашению это сразу, по заявке после ответа администрации.",
              ];

  // what is left before the player can join
  const timeline: { label: string; state: StepState }[] = [
    {
      label: p.viaInvitation ? "Приглашение принято" : "Заявка отправлена",
      state: "done",
    },
    {
      label: "Доступ одобрен",
      state: approved ? "done" : "current",
    },
    {
      label: "Сервер добавил ваш ник",
      state: approved ? (p.whitelistApplied ? "done" : "current") : "todo",
    },
  ];

  const invitation = (
    <form
      action={redeemInvitationAction}
      className="flex flex-col items-start gap-3"
    >
      {HERE}
      <label className={`${LABEL} w-full`}>
        Код приглашения
        <input
          name="token"
          defaultValue={p.invitePrefill ?? ""}
          autoComplete="off"
          required
          className={`${FIELD} font-mono`}
        />
        <span className="text-ink-muted text-sm font-normal">
          Его присылает участник сервера вместе со ссылкой.
        </span>
      </label>
      {!p.rulesAccepted && <RulesCheckbox />}
      <Button type="submit" disabled={disabled}>
        Использовать приглашение
      </Button>
    </form>
  );
  const application = (
    <form
      action={submitApplicationAction}
      className="flex flex-col items-start gap-3"
    >
      {HERE}
      <label className={`${LABEL} w-full`}>
        Почему вы хотите присоединиться к MineOrt?
        <textarea
          name="why"
          rows={3}
          maxLength={600}
          required
          className={FIELD}
        />
      </label>
      <label className={`${LABEL} w-full`}>
        Откуда узнали о сервере, по желанию
        <input name="referrer" maxLength={200} className={FIELD} />
      </label>
      {!p.rulesAccepted && <RulesCheckbox />}
      <Button type="submit" disabled={disabled}>
        Отправить заявку
      </Button>
    </form>
  );

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-8 sm:py-8">
      <StepIndicator steps={steps} />

      <header className="mt-6 mb-5">
        <h1>{heading}</h1>
        {sub && <p className="mt-1">{sub}</p>}
      </header>

      {globalError && (
        <p
          role="alert"
          className="bg-danger-bg text-danger rounded-btn mb-4 px-4 py-3 font-medium"
        >
          {globalError}
        </p>
      )}
      {!err && p.ok && (
        <p
          role="status"
          className="bg-ok-bg text-ok rounded-btn mb-4 px-4 py-3 font-medium"
        >
          {OK_TEXT[p.ok] ?? "Готово."}
        </p>
      )}

      {!hasNick ? (
        <Card>
          <form action={reserveNickAction} className="flex flex-col gap-4">
            <input
              type="hidden"
              name="return_to"
              value={
                p.invitePrefill
                  ? `/onboarding/minecraft?code=${encodeURIComponent(p.invitePrefill)}`
                  : "/onboarding/minecraft"
              }
            />
            <NickField
              defaultValue={p.previewNick ?? ""}
              serverError={nickError}
            />
            <Button type="submit" disabled={disabled} className="self-start">
              Продолжить
            </Button>
          </form>
        </Card>
      ) : (
        <Card aria-label="Доступ на сервер" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <MinecraftAvatar nick={p.nick} size={48} />
            <div className="min-w-0 flex-1">
              <p className="text-ink-muted text-sm">Ник в Minecraft</p>
              <p className="truncate text-xl font-semibold">{p.nick}</p>
            </div>
            {!p.nickLocked && !pending && (
              <DialogButton
                label="Изменить ник"
                className={buttonClass("ghost")}
              >
                <form
                  action={reserveNickAction}
                  className="flex flex-col gap-3"
                >
                  {HERE}
                  <NickField defaultValue={p.nick ?? ""} />
                  <Button
                    type="submit"
                    disabled={disabled}
                    className="self-start"
                  >
                    Сохранить ник
                  </Button>
                </form>
              </DialogButton>
            )}
          </div>
          {nickError && (
            <p role="alert" className="text-danger font-medium">
              {nickError}
            </p>
          )}
          <div className="border-line border-t pt-3">
            {!approved && !pending ? (
              <Tabs
                label="Как получить доступ"
                tabs={[
                  {
                    id: "invitation",
                    label: "У меня приглашение",
                    content: invitation,
                  },
                  {
                    id: "application",
                    label: "Подать заявку",
                    content: application,
                  },
                ]}
              />
            ) : (
              <>
                <ol className="flex flex-col gap-3 py-1" aria-label="Статус">
                  {timeline.map((t, n) => (
                    <li key={t.label} className="flex items-center gap-3">
                      <StepMark state={t.state} n={n + 1} />
                      <span
                        className={
                          t.state === "todo" ? "text-ink-muted" : "font-medium"
                        }
                      >
                        {t.label}
                        {t.state === "current" && (
                          <span className="text-ink-muted font-normal">
                            , ждём
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="mt-4 flex flex-wrap gap-2">
                  {ready && (
                    <ButtonLink href="/start">Как зайти на сервер</ButtonLink>
                  )}
                  <ButtonLink
                    href="/dashboard"
                    variant={ready ? "secondary" : "primary"}
                  >
                    Перейти в кабинет
                  </ButtonLink>
                  {pending && (
                    <form action={withdrawApplicationAction}>
                      {HERE}
                      <Button type="submit" variant="ghost" disabled={disabled}>
                        Отозвать заявку
                      </Button>
                    </form>
                  )}
                </div>
              </>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
