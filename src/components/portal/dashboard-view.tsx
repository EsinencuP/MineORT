import Link from "next/link";
import type { ReactNode } from "react";
import { unlinkGameAction } from "@/app/actions/access";
import { PendingButton } from "@/components/social/pending-button";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import { ctaFor, type OnboardingStage } from "@/lib/onboarding/stage";
import { NotifyCard, ProjectCard, type ProjectCardProps } from "./cards";
import { GameCodeForm } from "./game-code-form";
import { MinecraftAvatar } from "./minecraft-avatar";

export type Line = { tone: BadgeTone; text: string };
export type DashboardTab = "overview" | "projects" | "settings";
type PersonalLink = { label: string; href: string };

export type DashboardProps = {
  tab?: DashboardTab;
  baseHref?: string;
  nick: string | null;
  stage: OnboardingStage;
  telegramUsername: string | null;
  telegramLinked: boolean;
  minecraftConfirmed: boolean;
  profileHref?: string;
  statuses: { title: string; line: Line }[];
  rejectedReason?: string | null;
  stats: { label: string; value: string | null; href?: string }[];
  projectsEnabled: boolean;
  projects: ProjectCardProps[] | null;
  canCreateProject?: boolean;
  personalLinks?: PersonalLink[];
  nextEvent?: PersonalLink & { when: string };
  supportContact?: string | null;
  rulesAccepted: boolean;
  accountActions?: ReactNode;
  guildBlock?: ReactNode;
  bot?: "on" | "off" | null;
  canUnlink?: boolean;
};

const FIRST_STEPS: Partial<Record<OnboardingStage, string>> = {
  needs_rules: "Примите правила, чтобы продолжить регистрацию.",
  needs_nick: "Укажите ник Minecraft, чтобы получить доступ.",
  needs_access: "Получите приглашение или подайте заявку на доступ.",
  application_pending: "Заявка на рассмотрении.",
  application_rejected: "Заявка отклонена.",
  access_preparing: "Доступ одобрен. Ожидаем подтверждения от сервера.",
  ready_to_install: "Доступ готов. Можно установить сборку и подключиться.",
  first_login_pending: "Подтвердите владение ником после первого входа.",
  restricted: "Игровой доступ ограничен.",
};

const TABS = [
  { key: "overview", label: "Обзор" },
  { key: "projects", label: "Мои проекты" },
  { key: "settings", label: "Настройки" },
] as const;

const textLink = "text-brand-700 font-semibold underline underline-offset-4";

function AccessCard({
  stage,
  statuses,
  rejectedReason,
  supportContact,
}: Pick<
  DashboardProps,
  "stage" | "statuses" | "rejectedReason" | "supportContact"
>) {
  const next = FIRST_STEPS[stage];
  const cta = ctaFor(stage);
  const canContinue = stage !== "restricted" && stage !== "guest";
  return (
    <Card aria-labelledby="my-access" className="min-w-0">
      <h2 id="my-access" className="text-xl">
        Мой доступ
      </h2>
      <dl className="mt-3 grid gap-2.5 text-sm">
        {statuses.map(({ title, line }) => (
          <div
            key={title}
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
          >
            <dt className="text-ink-muted">{title}</dt>
            <dd>
              <StatusBadge tone={line.tone}>{line.text}</StatusBadge>
            </dd>
          </div>
        ))}
      </dl>
      {next && (
        <div className="border-line mt-4 space-y-2 border-t pt-3 text-sm">
          <p>{next}</p>
          {rejectedReason && (
            <p className="text-ink-muted wrap-anywhere">{rejectedReason}</p>
          )}
          {stage === "restricted" && supportContact && (
            <p className="text-ink-muted wrap-anywhere">
              Связь с администрацией: {supportContact}
            </p>
          )}
          {canContinue && (
            <Link
              href={
                cta.href === "/dashboard" ? "/onboarding/minecraft" : cta.href
              }
              className={textLink}
            >
              {cta.href === "/dashboard" ? "Посмотреть заявку" : cta.label}
            </Link>
          )}
        </div>
      )}
      {stage === "active" && (
        <Link href="/start" className={`${textLink} mt-3 inline-block text-sm`}>
          Подключение к серверу
        </Link>
      )}
      {(stage === "ready_to_install" || stage === "first_login_pending") && (
        <div className="mt-3">
          <GameCodeForm />
        </div>
      )}
    </Card>
  );
}

function StatsCard({ stats }: { stats: DashboardProps["stats"] }) {
  return (
    <Card aria-labelledby="stats" className="min-w-0">
      <h2 id="stats" className="text-xl">
        Моя статистика
      </h2>
      {stats.length ? (
        <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2.5">
          {stats.map(({ label, value, href }) => (
            <div
              key={label}
              className="bg-paper border-line rounded-xl border p-2.5 sm:p-3"
            >
              <dt className="text-ink-muted text-xs">
                {href ? (
                  <Link href={href} className={textLink}>
                    {label}
                  </Link>
                ) : (
                  label
                )}
              </dt>
              <dd className="mt-1 font-semibold break-words tabular-nums">
                {value ?? "—"}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-ink-muted mt-2 text-sm">
          Игровая статистика пока недоступна.
        </p>
      )}
    </Card>
  );
}

export function DashboardView({
  tab = "overview",
  baseHref = "/dashboard",
  ...p
}: DashboardProps) {
  const telegram = p.telegramUsername
    ? `@${p.telegramUsername}`
    : p.telegramLinked
      ? "Привязан"
      : "Не привязан";
  const tabHref = (key: DashboardTab) =>
    key === "overview" ? baseHref : `${baseHref}?tab=${key}`;

  return (
    <div className="@container mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <header className="flex flex-wrap items-center gap-3.5">
        <MinecraftAvatar nick={p.nick} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[clamp(1.65rem,4vw,2.5rem)] leading-tight">
            Мой кабинет
          </h1>
          {p.nick && (
            <p className="text-ink-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm wrap-anywhere">
              {p.nick}
              <StatusBadge tone={p.minecraftConfirmed ? "ok" : "neutral"}>
                {p.minecraftConfirmed
                  ? "Ник подтверждён"
                  : "Ожидает подтверждения"}
              </StatusBadge>
            </p>
          )}
        </div>
        {p.profileHref && (
          <Link href={p.profileHref} className={`${textLink} text-sm`}>
            Мой профиль
          </Link>
        )}
      </header>

      <nav className="mt-5 flex flex-wrap gap-2" aria-label="Разделы кабинета">
        {TABS.filter(({ key }) => key !== "projects" || p.projectsEnabled).map(
          ({ key, label }) => (
            <Link
              key={key}
              id={
                key === "settings" && tab !== "settings"
                  ? "settings"
                  : undefined
              }
              href={tabHref(key)}
              aria-current={tab === key ? "page" : undefined}
              className="border-line hover:bg-brand-50 aria-[current=page]:bg-brand-100 aria-[current=page]:text-brand-700 inline-flex min-h-11 items-center rounded-xl border px-3.5 text-sm font-semibold"
            >
              {label}
            </Link>
          ),
        )}
      </nav>

      {tab === "overview" && (
        <div className="mt-5 grid items-start gap-4 @min-[46rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid min-w-0 gap-4">
            <StatsCard stats={p.stats} />
            {p.projectsEnabled && (
              <Card aria-labelledby="projects">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h2 id="projects" className="text-xl">
                    Мои проекты
                  </h2>
                  <Link
                    href={tabHref("projects")}
                    className={`${textLink} text-sm`}
                  >
                    Открыть проекты
                  </Link>
                </div>
                {p.projects?.length ? (
                  <ul className="divide-line mt-2 divide-y">
                    {p.projects.slice(0, 2).map((project) => (
                      <li
                        key={project.href ?? project.title}
                        className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 text-sm"
                      >
                        {project.href ? (
                          <Link
                            href={project.href}
                            className="min-w-0 font-semibold wrap-anywhere underline-offset-4 hover:underline"
                          >
                            {project.title}
                          </Link>
                        ) : (
                          <span className="font-semibold">{project.title}</span>
                        )}
                        <span className="text-ink-muted">{project.role}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-ink-muted mt-2 text-sm">
                    {p.projects
                      ? "Активных проектов пока нет."
                      : "Проекты пока недоступны."}
                  </p>
                )}
              </Card>
            )}
            {p.nextEvent && (
              <Card aria-labelledby="my-event">
                <h2 id="my-event" className="text-xl">
                  Моё ближайшее событие
                </h2>
                <p className="mt-2 text-sm">
                  <Link href={p.nextEvent.href} className={textLink}>
                    {p.nextEvent.label}
                  </Link>
                  <span className="text-ink-muted"> · {p.nextEvent.when}</span>
                </p>
              </Card>
            )}
          </div>
          <div className="grid min-w-0 gap-4">
            <AccessCard
              stage={p.stage}
              statuses={p.statuses}
              rejectedReason={p.rejectedReason}
              supportContact={p.supportContact}
            />
            {p.guildBlock && (
              <section aria-labelledby="my-guild">
                <h2 id="my-guild" className="mb-2 text-xl">
                  Моя гильдия
                </h2>
                {p.guildBlock}
              </section>
            )}
          </div>
        </div>
      )}

      {tab === "projects" && (
        <section aria-labelledby="projects" className="mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id="projects" className="text-xl">
              Мои активные проекты
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/social/projects?mine=1"
                className={`${textLink} text-sm`}
              >
                Все мои проекты
              </Link>
              {p.canCreateProject && (
                <ButtonLink href="/social/projects/new" className="text-sm">
                  Создать проект
                </ButtonLink>
              )}
            </div>
          </div>
          {p.projects?.length ? (
            <div className="grid gap-3 @min-[48rem]:grid-cols-2">
              {p.projects.map((project) => (
                <ProjectCard key={project.href ?? project.title} {...project} />
              ))}
            </div>
          ) : (
            <Card className="text-ink-muted text-sm">
              {p.projects
                ? "Здесь появятся проекты, которые вы создали или поддерживаете."
                : "Не удалось загрузить проекты."}
            </Card>
          )}
        </section>
      )}

      {tab === "settings" && (
        <section
          id="settings"
          aria-labelledby="settings-title"
          className="mt-5"
        >
          <h2 id="settings-title" className="mb-3 text-xl">
            Настройки и привязки
          </h2>
          <div className="grid items-start gap-4 @min-[44rem]:grid-cols-2">
            <div className="grid min-w-0 gap-4">
              <Card aria-label="Мой аккаунт">
                <h3 className="text-lg">Мой аккаунт</h3>
                <dl className="mt-3 grid gap-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-x-3">
                    <dt className="text-ink-muted">Telegram</dt>
                    <dd className="font-medium wrap-anywhere">{telegram}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-3">
                    <dt className="text-ink-muted">Ник в Minecraft</dt>
                    <dd className="font-medium wrap-anywhere">
                      {p.nick ?? "Не указан"}
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-3">
                    <dt className="text-ink-muted">Правила</dt>
                    <dd className="font-medium">
                      {p.rulesAccepted ? "Приняты" : "Ожидают принятия"}
                    </dd>
                  </div>
                </dl>
                {p.canUnlink && (
                  <details className="mt-2 text-sm">
                    <summary
                      className={`${textLink} min-h-11 cursor-pointer py-3`}
                    >
                      Отвязать Minecraft
                    </summary>
                    <form
                      action={unlinkGameAction}
                      className="flex flex-col items-start gap-2 pb-2"
                    >
                      <input
                        type="hidden"
                        name="return_to"
                        value="/dashboard?tab=settings"
                      />
                      <p className="text-ink-muted">
                        Ник и доступ сохранятся. Получение статистики и точек
                        смерти возобновится после ввода нового кода из игры.
                      </p>
                      <PendingButton variant="secondary">
                        Отвязать
                      </PendingButton>
                    </form>
                  </details>
                )}
                {p.accountActions && (
                  <div className="border-line mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t pt-2">
                    {p.accountActions}
                  </div>
                )}
              </Card>
              {!!p.personalLinks?.length && (
                <Card aria-label="Личные разделы">
                  <h3 className="text-lg">Личные разделы</h3>
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                    {p.personalLinks.map(({ href, label }) => (
                      <li key={href}>
                        <Link href={href} className={textLink}>
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
            {p.bot && <NotifyCard connected={p.bot === "on"} />}
          </div>
        </section>
      )}
    </div>
  );
}
