import Link from "next/link";
import { LocalTime } from "@/components/social/local-time";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { ProgressBar } from "@/components/ui/progress-bar";
import { RowLink, RowList } from "@/components/ui/row";
import { StatLine } from "@/components/ui/stat-line";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import {
  GuildCard,
  GuildInvitations,
  type GuildInvitation,
  type MyGuild,
} from "@/components/guilds/dashboard-guild";
import { ctaFor, type OnboardingStage } from "@/lib/onboarding/stage";
import { CopyButton } from "./copy-button";
import { GameCodeForm } from "./game-code-form";
import { MinecraftAvatar } from "./minecraft-avatar";

export type Line = { tone: BadgeTone; text: string };

export type DashboardProps = {
  nick: string | null;
  stage: OnboardingStage;
  profileHref?: string;
  /** Only for those who may connect. */
  address?: string | null;
  statuses: { title: string; line: Line }[];
  rejectedReason?: string | null;
  supportContact?: string | null;
  stats: { label: string; value: string | null }[];
  events: { title: string; href: string; startsAt: string }[];
  /** Null when they could not be read. */
  projects:
    | {
        title: string;
        href: string;
        role: string;
        next: string | null;
        progress: number;
      }[]
    | null;
  invitations?: GuildInvitation[];
  guild?: MyGuild | null;
  /** The parts of the site that are open here. */
  has: { events: boolean; projects: boolean; guilds: boolean };
};

/** What to do now, one sentence per stage. */
const STEP: Partial<
  Record<OnboardingStage, { title: string; text?: string; button?: string }>
> = {
  needs_rules: {
    title: "Примите правила",
    text: "После этого можно будет указать ник и получить доступ.",
  },
  needs_nick: {
    title: "Укажите ник в Minecraft",
    button: "Указать ник",
  },
  needs_access: {
    title: "Получите доступ",
    text: "Подойдёт приглашение от участника или короткая заявка.",
    button: "Получить доступ",
  },
  application_pending: {
    title: "Заявка на рассмотрении",
    text: "Ответ придёт сюда. Делать ничего не нужно.",
    button: "Посмотреть заявку",
  },
  application_rejected: {
    title: "Заявка отклонена",
    button: "Посмотреть заявку",
  },
  access_preparing: {
    title: "Доступ одобрен",
    text: "Сервер добавляет ваш ник. Обычно это занимает минуту.",
    button: "Как играть",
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
/** On these stages the button of the site leads to the cabinet itself. */
const BUTTON_TO: Partial<Record<OnboardingStage, string>> = {
  application_pending: "/onboarding/minecraft",
  application_rejected: "/onboarding/minecraft",
  access_preparing: "/guide",
};

function NextStep({
  stage,
  rejectedReason,
  supportContact,
}: Pick<DashboardProps, "stage" | "rejectedReason" | "supportContact">) {
  const step = STEP[stage];
  if (!step) return null;
  const cta = ctaFor(stage);
  return (
    <Card
      aria-labelledby="next-step"
      className="border-brand-600 flex flex-col items-start gap-3"
    >
      <h2 id="next-step">{step.title}</h2>
      {step.text && <p>{step.text}</p>}
      {rejectedReason && <p className="wrap-anywhere">{rejectedReason}</p>}
      {stage === "restricted" && supportContact && (
        <p className="wrap-anywhere">
          Связь с администрацией: {supportContact}
        </p>
      )}
      {CODE.has(stage) ? (
        <GameCodeForm />
      ) : (
        stage !== "restricted" && (
          <ButtonLink href={BUTTON_TO[stage] ?? cta.href}>
            {step.button ?? cta.label}
          </ButtonLink>
        )
      )}
    </Card>
  );
}

function Statuses({ statuses }: Pick<DashboardProps, "statuses">) {
  return (
    <dl className="grid gap-2">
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
  );
}

/** The cabinet: what to do now, the address, own things. Everything else is in the menu. */
export function DashboardView(p: DashboardProps) {
  const active = p.stage === "active";
  const things = p.events.length + (p.projects?.length ?? 0);
  return (
    <>
      <header className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <MinecraftAvatar nick={p.nick} size={56} />
        <h1 className="min-w-0 flex-1 wrap-anywhere">
          {p.nick ?? "Мой кабинет"}
        </h1>
        {p.profileHref && (
          <ButtonLink href={p.profileHref} variant="secondary">
            Мой профиль
          </ButtonLink>
        )}
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6">
        <div className="grid min-w-0 gap-4">
          <NextStep
            stage={p.stage}
            rejectedReason={p.rejectedReason}
            supportContact={p.supportContact}
          />
          {!!p.invitations?.length && (
            <GuildInvitations invitations={p.invitations} />
          )}
          {(p.has.events || p.has.projects) && (active || things > 0) && (
            <section aria-labelledby="my-plans">
              <h2 id="my-plans" className="mb-2">
                Мои планы
              </h2>
              <RowList>
                {p.events.map((event) => (
                  <li key={event.href}>
                    <RowLink
                      href={event.href}
                      icon="calendar"
                      title={event.title}
                      note={<LocalTime iso={event.startsAt} short />}
                    />
                  </li>
                ))}
                {p.projects?.map((project) => (
                  <li key={project.href}>
                    <RowLink
                      href={project.href}
                      icon="hammer"
                      title={project.title}
                      note={project.next ?? project.role}
                      end={
                        <ProgressBar
                          value={project.progress}
                          label={`Готовность: ${project.title}`}
                          className="w-28 max-sm:hidden"
                        />
                      }
                    />
                  </li>
                ))}
                {p.has.events && !p.events.length && (
                  <li>
                    <RowLink
                      href="/social/calendar"
                      icon="calendar"
                      title="Записаться на событие"
                    />
                  </li>
                )}
                {p.has.projects && p.projects && !p.projects.length && (
                  <li>
                    <RowLink
                      href="/social/projects"
                      icon="hammer"
                      title="Помочь проекту или начать свой"
                    />
                  </li>
                )}
                {!!p.projects?.length && (
                  <li>
                    <RowLink
                      href="/social/projects?mine=1"
                      icon="layers"
                      title="Все мои проекты"
                    />
                  </li>
                )}
              </RowList>
              {p.projects === null && (
                <p className="text-ink-muted mt-2">
                  Проекты сейчас не читаются. Обновите страницу позже.
                </p>
              )}
            </section>
          )}
        </div>
        <div className="grid min-w-0 gap-4">
          <Card aria-labelledby="my-access" className="flex flex-col gap-3">
            <h2 id="my-access" className="text-lg">
              {p.address ? "Адрес сервера" : "Мой доступ"}
            </h2>
            {p.address && (
              <>
                <p className="font-mono break-all select-all">{p.address}</p>
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={p.address} label="Копировать" />
                  <ButtonLink href="/start" variant="ghost">
                    Как войти
                  </ButtonLink>
                </div>
              </>
            )}
            {active ? (
              <Disclosure label="Доступ открыт" className="-my-1">
                <Statuses statuses={p.statuses} />
              </Disclosure>
            ) : (
              <Statuses statuses={p.statuses} />
            )}
          </Card>
          {p.has.guilds &&
            (p.guild ? (
              <GuildCard guild={p.guild} />
            ) : (
              active &&
              !p.invitations?.length && (
                <RowList>
                  <li>
                    <RowLink
                      href="/players?tab=guilds"
                      icon="shield"
                      title="Найти гильдию"
                    />
                  </li>
                </RowList>
              )
            ))}
          {p.stats.some((s) => s.value) && (
            <Card aria-labelledby="stats">
              <h2 id="stats" className="mb-3 text-lg">
                <Link
                  href="/dashboard/progress"
                  className="underline-offset-4 hover:underline"
                >
                  Моя игра
                </Link>
              </h2>
              <StatLine items={p.stats} className="gap-x-6" />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
