import { notFound, redirect } from "next/navigation";
import { ChatRoom } from "@/components/community/chat-room";
import { ButtonLink } from "@/components/ui/button";
import { Page, PageHead } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";
import { canReadChat, chatEnabled, readChat } from "@/lib/community/chat";
import { isConfirmedPlayer } from "@/lib/community/player";
import { safely } from "@/lib/safe";
import { getPublicServerInfo } from "@/lib/site/server-status";
import { authorsOf } from "@/lib/social/authors";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Чат" };
export const dynamic = "force-dynamic";

export default async function ChatPage() {
  if (!chatEnabled()) notFound();
  const viewer = await getViewer();
  const { userId } = viewer;
  if (!userId) redirect("/login?return_to=%2Fsocial%2Fchat");
  if (!canReadChat(viewer))
    return (
      <Page narrow>
        <PageHead title="Чат" />
        <EmptyState
          title="Чат открыт участникам сервера"
          description="Сначала нужен доступ на сервер. Следующий шаг показан на главной."
          action={<ButtonLink href="/">На главную</ButtonLink>}
        />
      </Page>
    );
  const [messages, names, canWrite, server] = await Promise.all([
    readChat(),
    authorsOf([userId]),
    isConfirmedPlayer(userId),
    safely("chat server", getPublicServerInfo, null),
  ]);
  return (
    <Page narrow>
      <PageHead title="Чат">
        Один для игры, сайта и Telegram.
        {server?.status === "online" && server.players
          ? ` Сейчас в игре: ${server.players}.`
          : ""}
      </PageHead>
      <ChatRoom
        initial={messages}
        me={names.get(userId)?.name ?? null}
        canWrite={canWrite}
        canModerate={viewer.canModerate}
      />
    </Page>
  );
}
