import type { Metadata } from "next";
import { AccountSettings } from "@/components/portal/account-settings";
import { DashboardView } from "@/components/portal/dashboard-view";
import { SettingsFrame } from "@/components/portal/settings-frame";
import { Page } from "@/components/ui/page";
import { getAccessOverview, getTelegramBinding } from "@/lib/access/store";
import { requireUser } from "@/lib/auth/guards";
import { getWhitelistState } from "@/lib/bridge/whitelist";
import { dashboardStats } from "@/lib/community/activity";
import {
  applicationLine,
  identityLine,
  membershipLine,
  whitelistLine,
} from "@/lib/dashboard/lines";
import { isEnabled } from "@/lib/flags";
import { getMyGuild } from "@/lib/guilds/store";
import { getSettings } from "@/lib/guides/store";
import { getStageForUser } from "@/lib/onboarding/server";
import { CAN_CONNECT } from "@/lib/onboarding/stage";
import { myActiveProjects } from "@/lib/projects/store";
import { safely } from "@/lib/safe";
import {
  calendarEnabled,
  eventPath,
  listJoinedEvents,
} from "@/lib/social/events";

export const metadata: Metadata = { title: "Мой кабинет" };
export const dynamic = "force-dynamic";

const OK_TEXTS = {
  game_confirmed: "Ник подтверждён. Возвращайтесь в игру!",
  game_unlinked:
    "Minecraft отвязан. При следующем входе игра покажет новый код.",
  joined: "Вы вступили в гильдию.",
  declined: "Приглашение отклонено.",
  left: "Вы покинули гильдию.",
};

async function Account({ userId }: { userId: string }) {
  const [access, telegram] = await Promise.all([
    getAccessOverview(userId),
    getTelegramBinding(userId),
  ]);
  return (
    <AccountSettings
      nick={access.identity?.nickname ?? null}
      telegram={
        telegram?.username
          ? `@${telegram.username}`
          : telegram
            ? "Привязан"
            : "Не привязан"
      }
      rulesAccepted={access.rulesAccepted}
      canUnlink={access.identity?.binding_status === "confirmed"}
    />
  );
}

export default async function DashboardPage({
  searchParams,
}: PageProps<"/dashboard">) {
  const { userId } = await requireUser("/dashboard");
  const sp = await searchParams;
  if (sp.tab === "settings")
    return (
      <SettingsFrame current="account" feedback={sp} okTexts={OK_TEXTS}>
        <Account userId={userId} />
      </SettingsFrame>
    );

  const has = {
    events: calendarEnabled(),
    projects: isEnabled("ff_p1a"),
    guilds: isEnabled("ff_p1b_guilds"),
  };
  const [
    access,
    whitelist,
    { stage },
    projects,
    activity,
    guild,
    events,
    server,
  ] = await Promise.all([
    getAccessOverview(userId),
    getWhitelistState(userId),
    getStageForUser(userId),
    has.projects
      ? safely("my projects", () => myActiveProjects(userId), null)
      : [],
    safely("dashboard statistics", () => dashboardStats(userId), null),
    has.guilds ? safely("my guild", () => getMyGuild(userId), null) : null,
    has.events ? safely("my events", () => listJoinedEvents(userId), []) : [],
    safely("server settings", getSettings, null),
  ]);
  const nick = access.identity?.nickname ?? null;
  const confirmed = access.identity?.binding_status === "confirmed";
  return (
    <Page feedback={sp} okTexts={OK_TEXTS}>
      <DashboardView
        nick={nick}
        stage={stage}
        profileHref={
          has.projects &&
          confirmed &&
          nick &&
          access.membership?.status === "approved"
            ? `/players/${nick}`
            : undefined
        }
        address={CAN_CONNECT.has(stage) ? server?.server_address : null}
        statuses={[
          {
            title: "Заявка",
            line: applicationLine(access.application?.status),
          },
          { title: "Допуск", line: membershipLine(access.membership?.status) },
          { title: "Доступ на сервере", line: whitelistLine(whitelist) },
          { title: "Ник в игре", line: identityLine(confirmed) },
        ]}
        rejectedReason={
          access.application?.status === "rejected"
            ? access.application.decision_reason
            : null
        }
        supportContact={server?.support_contact}
        stats={[
          { label: "В игре", value: activity?.playTime ?? null },
          { label: "Последний вход", value: activity?.lastLogin ?? null },
          { label: "Событий", value: activity?.events ?? null },
          { label: "Достижений", value: activity?.achievements ?? null },
        ]}
        events={events
          .filter((e) => !e.past && !e.cancelled && e.joined)
          .slice(0, 2)
          .map((e) => ({
            title: e.title,
            href: eventPath(e.id),
            startsAt: e.startsAt,
          }))}
        projects={
          projects?.slice(0, 3).map((project) => ({
            title: project.title,
            href: `/social/projects/${project.id}`,
            role: project.role,
            next: project.next,
            progress: project.progress,
          })) ?? null
        }
        invitations={guild?.invitations}
        guild={guild?.guild}
        has={has}
      />
    </Page>
  );
}
