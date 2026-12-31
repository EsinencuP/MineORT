import { MiniAppEntry } from "@/components/miniapp/entry";
import { HomeView } from "@/components/miniapp/views";
import { Notice } from "@/components/ui/notice";
import { getAccessOverview, getProfile } from "@/lib/access/store";
import { botStatus, botUsername } from "@/lib/community/bot";
import { canReadChat, chatEnabled, readChat } from "@/lib/community/chat";
import {
  inbox,
  mutedScopes,
  notificationPreferences,
  notificationsEnabled,
} from "@/lib/community/notifications";
import { isEnabled } from "@/lib/flags";
import { getSettings } from "@/lib/guides/store";
import { CAN_CONNECT, ctaFor } from "@/lib/onboarding/stage";
import { getStageForUser } from "@/lib/onboarding/server";
import { safely } from "@/lib/safe";
import { getPublicServerInfo } from "@/lib/site/server-status";
import { nextEvent } from "@/lib/social/events";
import { latestNews } from "@/lib/social/store";
import { getViewer } from "@/lib/social/viewer";
import { EVENT_OK } from "./ok-texts";

const OK_TEXTS = {
  ...EVENT_OK,
  bot: "Бот подключён. Он напомнит о ваших событиях.",
  game_confirmed: "Ник подтверждён. Возвращайтесь в игру!",
};

export default async function MiniAppHome({ searchParams }: PageProps<"/tg">) {
  const viewer = await getViewer();
  const { userId } = viewer;
  if (!userId) return <MiniAppEntry bot={botUsername() ?? null} />;
  const [
    sp,
    access,
    me,
    stage,
    server,
    settings,
    event,
    notices,
    bot,
    news,
    chat,
  ] = await Promise.all([
    searchParams,
    getAccessOverview(userId),
    getProfile(userId),
    getStageForUser(userId),
    getPublicServerInfo(),
    getSettings(),
    isEnabled("ff_p1b_social")
      ? safely("app event", () => nextEvent(viewer), null)
      : null,
    notificationsEnabled()
      ? safely(
          "app notices",
          async () => {
            const [preferences, muted] = await Promise.all([
              notificationPreferences(userId),
              mutedScopes(userId),
            ]);
            const items = await inbox(viewer, preferences, muted);
            return items.filter((item) => !item.read_at).slice(0, 3);
          },
          [],
        )
      : [],
    safely("app bot", () => botStatus(userId), undefined),
    isEnabled("ff_p1a") ? safely("app news", () => latestNews(2), []) : [],
    chatEnabled() && canReadChat(viewer)
      ? safely("app chat", () => readChat({}, 3), null)
      : null,
  ]);
  const nick = access.identity?.nickname ?? null;
  return (
    <>
      <div className="mb-4 empty:hidden">
        <Notice error={sp.error} ok={sp.ok} okTexts={OK_TEXTS} />
      </div>
      <HomeView
        name={nick ?? me.name}
        nick={nick}
        step={stage.stage === "active" ? null : ctaFor(stage.stage)}
        server={{
          ...server,
          version: settings.minecraft_version || server.version,
        }}
        address={
          CAN_CONNECT.has(stage.stage) ? settings.server_address || null : null
        }
        code={
          stage.stage === "ready_to_install" ||
          stage.stage === "first_login_pending"
        }
        offerBot={notificationsEnabled() && bot !== "connected"}
        chat={chat}
        event={event}
        notices={notices}
        news={news.map((n) => ({
          id: n.id,
          text: n.body.length > 140 ? `${n.body.slice(0, 140)}…` : n.body,
        }))}
      />
    </>
  );
}
