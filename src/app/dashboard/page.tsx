import type { Metadata } from "next";
import Link from "next/link";
import { getAccessOverview, getTelegramBinding } from "@/lib/access/store";
import { requireUser } from "@/lib/auth/guards";
import { dashboardStats } from "@/lib/community/activity";
import { getWhitelistState } from "@/lib/bridge/whitelist";
import {
  applicationLine,
  identityLine,
  membershipLine,
  whitelistLine,
} from "@/lib/dashboard/lines";
import { getSettings } from "@/lib/guides/store";
import { CAN_CONNECT } from "@/lib/onboarding/stage";
import { getStageForUser } from "@/lib/onboarding/server";
import { safely } from "@/lib/safe";
import { isEnabled } from "@/lib/flags";
import { getPublicServerInfo } from "@/lib/site/server-status";
import { coverOf } from "@/components/projects/project-card";
import { DashboardGuild } from "@/components/guilds/dashboard-guild";
import { PrivacyForm } from "@/components/guilds/privacy-form";
import { getMyGuild, getPrivacy } from "@/lib/guilds/store";
import { nextEvent } from "@/lib/social/events";
import { nextOpenPoll } from "@/lib/social/polls";
import { myActiveProjects } from "@/lib/projects/store";
import { latestNews } from "@/lib/social/store";
import { getViewer } from "@/lib/social/viewer";
import { DashboardView } from "@/components/portal/dashboard-view";
import { botStatus, botUsername } from "@/lib/community/bot";
import { notificationsEnabled } from "@/lib/community/notifications";
import { Notice } from "@/components/ui/notice";

export const metadata: Metadata = { title: "Личный кабинет" };
export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: PageProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const sp = await searchParams;
  const social = isEnabled("ff_p1b_social");
  const guildsOn = isEnabled("ff_p1b_guilds");
  const p1a = isEnabled("ff_p1a");

  // Every block is independent, so they all start together and the page waits for the slowest
  // one instead of the sum (audit N-06). Optional blocks fall back to "nothing" on their own.
  const [
    event,
    poll,
    myGuild,
    privacy,
    projects,
    news,
    o,
    wl,
    tg,
    settings,
    st,
    stats,
    info,
  ] = await Promise.all([
    social
      ? safely(
          "dashboard event",
          async () => nextEvent(await getViewer()),
          null,
        )
      : null,
    social
      ? safely("dashboard poll", () => nextOpenPoll(user.userId), null)
      : null,
    guildsOn ? safely("my guild", () => getMyGuild(user.userId), null) : null,
    p1a ? safely("privacy", () => getPrivacy(user.userId), null) : null,
    p1a ? safely("my projects", () => myActiveProjects(user.userId), []) : [],
    p1a ? safely("dashboard news", () => latestNews(4), []) : [],
    getAccessOverview(user.userId),
    getWhitelistState(user.userId),
    getTelegramBinding(user.userId),
    getSettings(),
    getStageForUser(user.userId),
    safely("dashboard statistics", () => dashboardStats(user.userId), null),
    safely("server info", getPublicServerInfo, {
      status: "unknown" as const,
      players: null,
      maxPlayers: null,
      version: null,
    }),
  ]);

  const bot =
    notificationsEnabled() && botUsername()
      ? await safely<"on" | "off" | null>(
          "bot status",
          async () =>
            (await botStatus(user.userId)) === "connected" ? "on" : "off",
          null,
        )
      : null;
  const confirmed = o.identity?.binding_status === "confirmed";
  const canConnect = CAN_CONNECT.has(st.stage);

  return (
    <>
      {(sp.error || sp.ok) && (
        <div className="mx-4 mt-2 sm:mx-8">
          <Notice
            error={sp.error}
            ok={sp.ok}
            okTexts={{
              game_confirmed: "Ник подтверждён. Возвращайтесь в игру!",
              joined: "Вы вступили в гильдию.",
              declined: "Приглашение отклонено.",
              left: "Вы покинули гильдию.",
              approved: "Игрок принят в гильдию.",
              rejected: "Заявка отклонена.",
              rank: "Ранг изменён.",
              kicked: "Участник исключён.",
              invited: "Приглашение отправлено.",
              privacy: "Настройки публичности сохранены.",
            }}
          />
        </div>
      )}
      <DashboardView
        nick={o.identity?.nickname ?? null}
        stage={st.stage}
        telegramUsername={tg?.username ?? null}
        minecraftConfirmed={confirmed}
        statuses={[
          { title: "Заявка", line: applicationLine(o.application?.status) },
          { title: "Допуск", line: membershipLine(o.membership?.status) },
          { title: "Доступ на сервере", line: whitelistLine(wl) },
          { title: "Личность в игре", line: identityLine(confirmed) },
        ]}
        rejectedReason={
          o.application?.status === "rejected"
            ? o.application.decision_reason
            : null
        }
        server={{
          status: info.status,
          players: info.players,
          maxPlayers: info.maxPlayers,
          version: settings.minecraft_version || info.version || undefined,
          address: settings.server_address || null,
        }}
        canConnect={canConnect}
        stats={{
          ...stats,
          projects: projects.length ? String(projects.length) : null,
        }}
        event={
          event
            ? {
                title: event.title,
                startsAt: event.startsAt,
                place: event.place || "Место уточняется",
                participants: event.attendees,
                joined: event.joined,
                coverSrc: "/art/house.webp",
                href: `/social/calendar#e-${event.id}`,
              }
            : null
        }
        projects={projects.map((pr) => ({
          title: pr.title,
          description:
            pr.description.length > 110
              ? `${pr.description.slice(0, 110)}…`
              : pr.description || pr.place || "Без описания",
          progress: pr.progress,
          progressLabel: `Готовность: ${pr.title}`,
          role: pr.role,
          next: pr.next,
          coverSrc: coverOf(pr),
          href: `/social/projects/${pr.id}`,
        }))}
        vote={poll ? { ...poll, href: "/social/polls" } : null}
        feed={news.map((n) => ({
          kind: "Новость",
          title: n.body.length > 90 ? `${n.body.slice(0, 90)}…` : n.body,
          when: new Date(n.created_at).toLocaleDateString("ru-RU"),
          href: "/social?f=news",
        }))}
        guildBlock={
          myGuild && (
            <DashboardGuild
              guild={myGuild.guild}
              invitations={myGuild.invitations}
            />
          )
        }
        privacyBlock={privacy && <PrivacyForm value={privacy} />}
        bot={bot}
        canInvite={user.site_role === "admin"}
        supportContact={settings.support_contact || null}
        settings={{ rulesAccepted: o.rulesAccepted }}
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
              className="text-danger min-h-11 py-2 underline underline-offset-4"
            >
              Удалить аккаунт
            </Link>
          </>
        }
      />
    </>
  );
}
