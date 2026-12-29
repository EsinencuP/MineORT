import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { previewAllowed } from "@/lib/design-preview";
import {
  applicationLine,
  identityLine,
  membershipLine,
  whitelistLine,
} from "@/lib/dashboard/lines";
import type { OnboardingStage } from "@/lib/onboarding/stage";
import {
  BridgeView,
  type BridgeViewProps,
} from "@/components/admin/bridge-view";
import { AccountSettings } from "@/components/portal/account-settings";
import { SettingsFrame } from "@/components/portal/settings-frame";
import { Page } from "@/components/ui/page";
import {
  DashboardView,
  type DashboardProps,
} from "@/components/portal/dashboard-view";
import { homeScreen } from "../../home";
import { platformScreens } from "../../platform";
import { miniAppScreens } from "../../mini-app";
import { LoginView, type LoginError } from "@/components/portal/login-view";
import {
  OnboardingView,
  type OnboardingProps,
} from "@/components/portal/onboarding-view";

export const metadata: Metadata = { title: "Макет состояния" };

/* ---------- onboarding ---------- */
const baseOnboarding: OnboardingProps = {
  nick: null,
  nickLocked: false,
  rulesAccepted: false,
  invitePrefill: null,
  application: null,
  viaInvitation: false,
  membershipApproved: false,
  whitelistApplied: false,
  error: null,
  ok: null,
  preview: true,
};

const onboarding: Record<string, OnboardingProps> = {
  empty: { ...baseOnboarding },
  filled: { ...baseOnboarding, previewNick: "Steve_01" },
  invite: {
    ...baseOnboarding,
    nick: "Steve_01",
    invitePrefill: "k3M9x2LqP7aB4vTn",
  },
  application: { ...baseOnboarding, nick: "Steve_01" },
  taken: { ...baseOnboarding, previewNick: "Notch", error: "nick_taken" },
  pending: {
    ...baseOnboarding,
    nick: "Steve_01",
    rulesAccepted: true,
    application: { status: "pending" },
  },
  syncing: {
    ...baseOnboarding,
    nick: "Steve_01",
    rulesAccepted: true,
    membershipApproved: true,
    nickLocked: true,
    serverState: "unknown",
    application: { status: "approved" },
  },
  ready: {
    ...baseOnboarding,
    nick: "Steve_01",
    rulesAccepted: true,
    membershipApproved: true,
    whitelistApplied: true,
    nickLocked: true,
    application: { status: "approved" },
  },
  rejected: {
    ...baseOnboarding,
    nick: "Steve_01",
    rulesAccepted: true,
    application: {
      status: "rejected",
      reason: "Не хватает информации о себе",
      retryOn: new Date(Date.now() + 5 * 86_400_000).toLocaleDateString(
        "ru-RU",
      ),
    },
    supportContact: "@mineort_admin",
  },
};

/* ---------- dashboard ---------- */
function dash(
  over: Partial<DashboardProps> & { stage: OnboardingStage },
): DashboardProps {
  return {
    nick: "Steve_01",
    statuses: [
      { title: "Заявка", line: applicationLine(undefined) },
      { title: "Допуск", line: membershipLine(undefined) },
      { title: "Доступ на сервере", line: whitelistLine(null) },
      { title: "Ник в игре", line: identityLine(false) },
    ],
    stats: [],
    events: [],
    projects: [],
    has: { events: true, projects: true, guilds: true },
    supportContact: "@mineort_admin",
    ...over,
  };
}

const inHours = (n: number) =>
  new Date(Date.now() + n * 3_600_000).toISOString();

const activeData: Partial<DashboardProps> = {
  profileHref: "/players/Steve_01",
  address: "play.mineort.example",
  statuses: [
    { title: "Заявка", line: applicationLine("approved") },
    { title: "Допуск", line: membershipLine("approved") },
    {
      title: "Доступ на сервере",
      line: whitelistLine({ desired: "on", applied_state: "applied" }),
    },
    { title: "Ник в игре", line: identityLine(true) },
  ],
  stats: [
    { label: "В игре", value: "42 ч 15 мин" },
    { label: "Последний вход", value: "28 дек." },
    { label: "Событий", value: "3" },
    { label: "Достижений", value: "4" },
  ],
  events: [
    {
      title: "Большая стройка: ночной рынок",
      startsAt: inHours(50),
      href: "/social/calendar",
    },
  ],
  projects: [
    {
      title: "Центральная железная дорога",
      href: "/social/projects/1",
      progress: 68,
      role: "Строитель",
      next: "Железо: ещё 3 стака",
    },
    {
      title: "Вишнёвый сад",
      href: "/social/projects/2",
      progress: 35,
      role: "Автор",
      next: null,
    },
  ],
  guild: {
    slug: "north",
    name: "Северный порт",
    tag: "NORD",
    color: "blue",
    rankName: "Мастер",
    level: 5,
  },
  invitations: [],
};

const dashboard: Record<string, DashboardProps> = {
  new: dash({
    stage: "needs_nick",
    nick: null,
  }),
  pending: dash({
    stage: "application_pending",
    statuses: [
      { title: "Заявка", line: applicationLine("pending") },
      { title: "Допуск", line: membershipLine("pending") },
      { title: "Доступ на сервере", line: whitelistLine(null) },
      { title: "Ник в игре", line: identityLine(false) },
    ],
  }),
  preparing: dash({
    stage: "access_preparing",
    statuses: [
      { title: "Заявка", line: applicationLine("approved") },
      { title: "Допуск", line: membershipLine("approved") },
      {
        title: "Доступ на сервере",
        line: whitelistLine({ desired: "on", applied_state: "pending" }),
      },
      { title: "Ник в игре", line: identityLine(false) },
    ],
  }),
  ready: dash({
    stage: "ready_to_install",
    statuses: [
      { title: "Заявка", line: applicationLine("approved") },
      { title: "Допуск", line: membershipLine("approved") },
      {
        title: "Доступ на сервере",
        line: whitelistLine({ desired: "on", applied_state: "applied" }),
      },
      { title: "Ник в игре", line: identityLine(false) },
    ],
  }),
  code: dash({
    stage: "first_login_pending",
    statuses: [
      { title: "Заявка", line: applicationLine("approved") },
      { title: "Допуск", line: membershipLine("approved") },
      {
        title: "Доступ на сервере",
        line: whitelistLine({ desired: "on", applied_state: "applied" }),
      },
      { title: "Ник в игре", line: identityLine(false) },
    ],
  }),
  active: dash({ stage: "active", ...activeData }),
  invited: dash({
    stage: "active",
    ...activeData,
    guild: null,
    events: [],
    projects: [],
    stats: [],
    invitations: [
      {
        id: "1",
        expiresAt: inHours(90),
        guild: {
          slug: "north",
          name: "Северный порт",
          tag: "NORD",
          color: "blue",
        },
      },
    ],
  }),
};

/* ---------- admin: game server ---------- */
const ago = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();
const SERVER = "11111111-1111-4111-8111-111111111111";
const command = (
  n: number,
  type: string,
  nickname: string,
  status: string,
  error_code: string | null = null,
) => ({
  id: `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`,
  type,
  args: { nickname },
  status,
  attempt: status === "queued" ? 0 : 3,
  error_code,
  created_at: ago(n * 7),
  finished_at: null,
  server_id: SERVER,
});
const bridge: Record<string, () => BridgeViewProps> = {
  empty: () => ({
    servers: [],
    open: [],
    failed: [],
    done: [],
    drift: [],
    failures: [],
    siteUrl: "https://mineort.example",
    confirmed: false,
  }),
  full: () => ({
    servers: [
      {
        id: SERVER,
        name: "Выживание",
        status: "online",
        live: "online",
        paused_reason: null,
        last_heartbeat_at: ago(0),
        bridge_version: "0.2.0",
        server_version: "26.3-258-stable",
        online_count: 7,
        max_players: 40,
        last_reconcile_at: ago(9),
        suspicious_snapshot_at: ago(9),
        whitelist_enabled: false,
        keys: [
          { key_id: "9f86d081884c7d65", slot: "A", created_at: ago(9000) },
        ],
      },
    ],
    open: [
      command(1, "whitelist.add", "Steve_01", "queued"),
      command(
        2,
        "whitelist.remove",
        "LongNickname_16x",
        "failed_retryable",
        "ERR_LEASE_EXPIRED",
      ),
    ],
    failed: [command(3, "whitelist.add", "Alex", "expired")],
    done: [command(4, "player.kick", "Griefer", "succeeded")],
    drift: [
      {
        id: SERVER,
        server_id: SERVER,
        nickname: "Stranger",
        created_at: ago(30),
      },
    ],
    failures: [{ type: "player.trade", count: 12, last: ago(40) }],
    siteUrl: "https://mineort.example",
    confirmed: true,
  }),
};

const loginStates: Record<
  string,
  { error?: LoginError; detail?: string; loading?: boolean }
> = {
  default: {},
  loading: { loading: true },
  cancelled: { error: "cancelled" },
  error: { error: "invalid" },
  blocked: {
    error: "blocked",
    detail:
      "Причина: нарушение правил. Действует до 12.12.2026. Связь с администрацией: @mineort_admin.",
  },
};

export default async function DesignState({
  params,
  searchParams,
}: PageProps<"/design/[screen]/[state]">) {
  if (!previewAllowed()) notFound();
  const { screen, state } = await params;

  let body: React.ReactNode = null;
  if (screen === "home") {
    body = homeScreen(state) ?? null;
  } else if (screen === "login" && loginStates[state]) {
    const s = loginStates[state];
    body = (
      <LoginView
        href="/login"
        error={s.error}
        detail={s.detail}
        startLoading={s.loading}
      />
    );
  } else if (screen === "onboarding" && onboarding[state]) {
    body = <OnboardingView {...onboarding[state]} />;
  } else if (screen === "dashboard" && dashboard[state]) {
    const { tab } = await searchParams;
    body =
      tab === "settings" ? (
        <SettingsFrame current="account">
          <AccountSettings
            nick="Steve_01"
            telegram="@alex_builder"
            rulesAccepted
            canUnlink
          />
        </SettingsFrame>
      ) : (
        <Page>
          <DashboardView {...dashboard[state]} />
        </Page>
      );
  } else if (screen === "platform" && platformScreens[state]) {
    body = (
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
        {platformScreens[state]()}
      </div>
    );
  } else if (screen === "tg" && miniAppScreens[state]) {
    body = miniAppScreens[state]();
  } else if (screen === "admin-bridge" && bridge[state]) {
    body = (
      <div className="mx-auto w-full max-w-5xl px-4 py-6">
        <h1 className="mb-4">Сервер</h1>
        <BridgeView {...bridge[state]()} />
      </div>
    );
  }
  if (!body) notFound();

  return (
    <>
      <p className="bg-warn-bg text-warn rounded-btn mx-4 mt-1 mb-2 px-4 py-2 text-sm font-medium sm:mx-8">
        Макет: демонстрационные данные, формы отключены.{" "}
        <Link href="/design" className="underline underline-offset-4">
          Все состояния
        </Link>
      </p>
      {body}
    </>
  );
}
