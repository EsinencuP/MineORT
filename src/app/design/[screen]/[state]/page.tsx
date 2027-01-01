import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { previewAllowed } from "@/lib/design-preview";
import {
  BridgeView,
  type BridgeViewProps,
} from "@/components/admin/bridge-view";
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
  open: { ...baseOnboarding, open: true },
  "open-no-rules": { ...baseOnboarding, open: true, rulesAccepted: true },
  "open-nick": { ...baseOnboarding, open: true, nick: "Steve_01" },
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
}: PageProps<"/design/[screen]/[state]">) {
  if (!previewAllowed()) notFound();
  const { screen, state } = await params;

  let body: React.ReactNode = null;
  if (screen === "home") {
    body = homeScreen(state);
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
