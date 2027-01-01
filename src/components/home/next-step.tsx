import Link from "next/link";
import { GameCodeForm } from "@/components/portal/game-code-form";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import { isEnabled } from "@/lib/flags";
import { ctaFor, type OnboardingStage } from "@/lib/onboarding/stage";

export type Line = { tone: BadgeTone; text: string };

export type NextStepProps = {
  stage: OnboardingStage;
  /** Where the application, the admission and the nick stand now. */
  statuses: { title: string; line: Line }[];
  rejectedReason?: string | null;
  supportContact?: string | null;
};

/** What to do now, one sentence per stage. */
const STEP: Partial<
  Record<
    OnboardingStage,
    { title: string; text?: string; button?: string; href?: string }
  >
> = {
  needs_nick: {
    title: "Укажите ник в Minecraft",
    text: "Для него откроется доступ на сервер.",
    button: "Указать ник",
  },
  needs_access: {
    title: "Получите доступ",
    text: "Подойдёт приглашение от участника или короткая заявка.",
    button: "Получить доступ",
  },
  application_pending: {
    title: "Заявка у администрации",
    text: "Ответ придёт в уведомления. Делать ничего не нужно.",
    button: "Посмотреть заявку",
    href: "/onboarding/minecraft",
  },
  application_rejected: {
    title: "Заявка отклонена",
    button: "Посмотреть заявку",
    href: "/onboarding/minecraft",
  },
  access_preparing: {
    title: "Доступ одобрен",
    text: "Сервер добавляет ваш ник. Когда закончит, здесь появится поле для кода из игры.",
    button: "Как играть",
    href: "/guide",
  },
  ready_to_install: {
    title: "Доступ готов, заходите в игру",
    text: "При первом входе игра покажет шесть цифр. Введите их здесь.",
  },
  first_login_pending: {
    title: "Введите код из игры",
    text: "Он виден в игре после входа на сервер.",
  },
  restricted: { title: "Игровой доступ ограничен" },
};

const CODE = new Set<OnboardingStage>([
  "ready_to_install",
  "first_login_pending",
]);

/** Until the administration has answered, the title already says everything. */
const FRESH = new Set<OnboardingStage>([
  "needs_nick",
  "needs_access",
  "application_pending",
]);

/** The one thing that stands between a person and the game; nothing for those who already play. */
export function NextStep({
  stage,
  statuses,
  rejectedReason,
  supportContact,
}: NextStepProps) {
  const step =
    stage === "needs_access" && !isEnabled("ff_invitations")
      ? {
          ...STEP.needs_access!,
          text: "Он откроется сразу, ждать никого не нужно.",
        }
      : STEP[stage];
  if (!step) return null;
  const cta = ctaFor(stage);
  return (
    <Card
      aria-labelledby="next-step"
      className="border-brand-600 grid items-start gap-x-8 gap-y-5 md:grid-cols-[minmax(0,1fr)_17rem]"
    >
      <div className="flex flex-col items-start gap-3">
        <h2 id="next-step">{step.title}</h2>
        {step.text && <p>{step.text}</p>}
        {rejectedReason && <p className="wrap-anywhere">{rejectedReason}</p>}
        {stage === "restricted" && supportContact && (
          <p className="wrap-anywhere">
            Связь с администрацией: {supportContact}
          </p>
        )}
        {CODE.has(stage) ? (
          <>
            <GameCodeForm />
            <Link
              href="/start"
              className="text-brand-700 inline-flex min-h-11 items-center font-semibold"
            >
              Как войти
            </Link>
          </>
        ) : (
          stage !== "restricted" && (
            <ButtonLink href={step.href ?? cta.href}>
              {step.button ?? cta.label}
            </ButtonLink>
          )
        )}
      </div>
      {!FRESH.has(stage) && (
        <dl aria-label="Мой доступ" className="grid gap-2">
          {statuses.map(({ title, line }) => (
            <div
              key={title}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
            >
              <dt className="text-ink-muted">{title}</dt>
              <dd>
                <StatusBadge tone={line.tone}>{line.text}</StatusBadge>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
