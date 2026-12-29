import type { Metadata } from "next";
import Link from "next/link";
import { DashboardGuild } from "@/components/guilds/dashboard-guild";
import {
  DashboardView,
  type DashboardProps,
} from "@/components/portal/dashboard-view";
import { formatWhen } from "@/components/portal/cards";
import { coverOf } from "@/components/projects/project-card";
import { Notice } from "@/components/ui/notice";
import { getAccessOverview, getTelegramBinding } from "@/lib/access/store";
import { requireUser } from "@/lib/auth/guards";
import { getWhitelistState } from "@/lib/bridge/whitelist";
import { dashboardStats } from "@/lib/community/activity";
import { botStatus, botUsername } from "@/lib/community/bot";
import { notificationsEnabled } from "@/lib/community/notifications";
import { progressEnabled } from "@/lib/community/progress";
import {
  applicationLine,
  identityLine,
  membershipLine,
  whitelistLine,
} from "@/lib/dashboard/lines";
import { isEnabled } from "@/lib/flags";
import { getMyGuild } from "@/lib/guilds/store";
import { getSettings } from "@/lib/guides/store";
import { visibleMenu } from "@/lib/menu";
import { getStageForUser } from "@/lib/onboarding/server";
import { myActiveProjects } from "@/lib/projects/store";
import { safely } from "@/lib/safe";
import {
  calendarEnabled,
  eventPath,
  listJoinedEvents,
} from "@/lib/social/events";
import { getViewer } from "@/lib/social/viewer";

export const metadata: Metadata = { title: "Мой кабинет" };
export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: PageProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const sp = await searchParams;
  const p1a = isEnabled("ff_p1a");
  const tab =
    sp.tab === "settings"
      ? "settings"
      : sp.tab === "projects" && p1a
        ? "projects"
        : "overview";
  const overview = tab === "overview";
  const [
    access,
    whitelist,
    telegram,
    { stage },
    projects,
    activity,
    guild,
    events,
    viewer,
    bot,
  ] = await Promise.all([
    getAccessOverview(user.userId),
    overview ? getWhitelistState(user.userId) : null,
    tab === "settings" ? getTelegramBinding(user.userId) : null,
    getStageForUser(user.userId),
    p1a && tab !== "settings"
      ? safely("my projects", () => myActiveProjects(user.userId), null)
      : null,
    overview
      ? safely("dashboard statistics", () => dashboardStats(user.userId), null)
      : null,
    overview && isEnabled("ff_p1b_guilds")
      ? safely("my guild", () => getMyGuild(user.userId), null)
      : null,
    overview && calendarEnabled()
      ? safely("my events", () => listJoinedEvents(user.userId), [])
      : [],
    tab === "projects" ? getViewer() : null,
    tab === "settings" && notificationsEnabled() && botUsername()
      ? safely<"on" | "off" | null>(
          "bot status",
          async () =>
            (await botStatus(user.userId)) === "connected" ? "on" : "off",
          null,
        )
      : null,
  ]);

  const nick = access.identity?.nickname ?? null;
  const confirmed = access.identity?.binding_status === "confirmed";
  const nextEvent = events.find(
    (event) => !event.past && !event.cancelled && event.joined,
  );
  const settings =
    stage === "restricted" && overview
      ? await safely("support contact", getSettings, null)
      : null;
  const stats: DashboardProps["stats"] = [
    { label: "Время в игре", value: activity?.playTime ?? null },
    { label: "Последняя активность", value: activity?.lastLogin ?? null },
    { label: "Прошедшие события", value: activity?.events ?? null },
    {
      label: "Достижения",
      value: activity?.achievements ?? null,
      href: progressEnabled() ? "/dashboard/progress" : undefined,
    },
  ];
  const cabinet =
    tab === "settings"
      ? visibleMenu().find(({ href }) => href === "/dashboard")
      : undefined;
  const personalLinks = [
    ...(cabinet?.children?.filter(
      ({ href }) => href !== "/dashboard" && href !== "/dashboard?tab=settings",
    ) ?? []),
    ...(p1a
      ? [{ label: "Мой профиль: кто что видит", href: "/dashboard/privacy" }]
      : []),
    ...(calendarEnabled()
      ? [{ label: "Мой календарь", href: "/dashboard/calendar" }]
      : []),
    ...(user.site_role === "admin"
      ? [{ label: "Пригласить друга", href: "/admin/invitations" }]
      : []),
  ];

  return (
    <>
      {(sp.error || sp.ok) && (
        <div className="mx-4 pt-3 sm:mx-8">
          <Notice
            error={sp.error}
            ok={sp.ok}
            okTexts={{
              game_confirmed: "Ник подтверждён. Возвращайтесь в игру!",
              game_unlinked:
                "Minecraft отвязан. При следующем входе игра покажет новый код.",
              joined: "Вы вступили в гильдию.",
              declined: "Приглашение отклонено.",
              left: "Вы покинули гильдию.",
              approved: "Игрок принят в гильдию.",
              rejected: "Заявка отклонена.",
              rank: "Ранг изменён.",
              kicked: "Участник исключён.",
              invited: "Приглашение отправлено.",
            }}
          />
        </div>
      )}
      <DashboardView
        tab={tab}
        nick={nick}
        stage={stage}
        telegramUsername={telegram?.username ?? null}
        telegramLinked={!!telegram}
        minecraftConfirmed={confirmed}
        profileHref={
          p1a && confirmed && nick && access.membership?.status === "approved"
            ? `/players/${nick}`
            : undefined
        }
        statuses={[
          {
            title: "Заявка",
            line: applicationLine(access.application?.status),
          },
          { title: "Допуск", line: membershipLine(access.membership?.status) },
          { title: "Доступ на сервере", line: whitelistLine(whitelist) },
          { title: "Личность в игре", line: identityLine(confirmed) },
        ]}
        rejectedReason={
          access.application?.status === "rejected"
            ? access.application.decision_reason
            : null
        }
        stats={stats}
        projectsEnabled={p1a}
        projects={
          projects?.map((project) => ({
            title: project.title,
            description:
              project.description.length > 110
                ? `${project.description.slice(0, 110)}…`
                : project.description || project.place || "Без описания",
            progress: project.progress,
            progressLabel: `Готовность: ${project.title}`,
            role: project.role,
            next: project.next,
            coverSrc: coverOf(project),
            href: `/social/projects/${project.id}`,
          })) ?? null
        }
        canCreateProject={viewer?.canPublish}
        personalLinks={personalLinks}
        nextEvent={
          nextEvent && {
            label: nextEvent.title,
            href: eventPath(nextEvent.id),
            when: formatWhen(nextEvent.startsAt),
          }
        }
        guildBlock={
          guild && (
            <DashboardGuild
              guild={guild.guild}
              invitations={guild.invitations}
            />
          )
        }
        bot={bot}
        canUnlink={confirmed}
        supportContact={settings?.support_contact}
        rulesAccepted={access.rulesAccepted}
        accountActions={
          <>
            <form action="/api/auth/logout" method="post">
              <button
                type="submit"
                className="text-brand-700 min-h-11 underline underline-offset-4"
              >
                Выйти
              </button>
            </form>
            <Link
              href="/dashboard/delete"
              className="text-danger inline-flex min-h-11 items-center underline underline-offset-4"
            >
              Удалить аккаунт
            </Link>
          </>
        }
      />
    </>
  );
}
