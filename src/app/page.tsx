import { HomeView } from "@/components/home/home-view";
import { Notice } from "@/components/ui/notice";
import { isEnabled } from "@/lib/flags";
import { getSettings } from "@/lib/guides/store";
import { newestPlaces } from "@/lib/map/markers";
import { visibleMenu } from "@/lib/menu";
import { getCurrentStage } from "@/lib/onboarding/server";
import { CAN_CONNECT, ctaFor } from "@/lib/onboarding/stage";
import { listProjects } from "@/lib/projects/store";
import { safely } from "@/lib/safe";
import {
  getPublicServerInfo,
  unknownServerInfo,
} from "@/lib/site/server-status";
import { authorsOf } from "@/lib/social/authors";
import { listUpcoming } from "@/lib/social/events";
import { nextOpenPoll } from "@/lib/social/polls";
import { listFeed } from "@/lib/social/store";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic"; // reads the session and live data on every request

const OK_TEXTS = {
  game_confirmed: "Ник подтверждён. Возвращайтесь в игру!",
};

export default async function Home({ searchParams }: PageProps<"/">) {
  const community = isEnabled("ff_p1a");
  const planned = isEnabled("ff_p1b_social");
  const viewer = await safely("home viewer", getViewer, null);
  const userId = viewer?.userId;
  const [sp, stage, server, events, projects, poll, feed, places, names] =
    await Promise.all([
      searchParams,
      safely("stage", getCurrentStage, "guest" as const),
      safely(
        "server status",
        () => getPublicServerInfo(true),
        unknownServerInfo,
      ),
      viewer && planned
        ? safely("home events", () => listUpcoming(viewer, 4), [])
        : [],
      viewer && community
        ? safely(
            "home projects",
            async () => (await listProjects(viewer)).projects,
            [],
          )
        : [],
      planned && userId
        ? safely("home poll", () => nextOpenPoll(userId), null)
        : null,
      viewer && community
        ? safely(
            "home feed",
            async () => (await listFeed(viewer, "all")).posts,
            [],
          )
        : [],
      isEnabled("ff_p1c_atlas")
        ? safely("home places", () => newestPlaces(2), [])
        : [],
      userId ? safely("home nick", () => authorsOf([userId]), null) : null,
    ]);
  const address = CAN_CONNECT.has(stage)
    ? await safely(
        "home address",
        async () => (await getSettings()).server_address || null,
        null,
      )
    : null;
  const soon = events.filter((e) => !e.cancelled).slice(0, 2);
  return (
    <HomeView
      blocks={visibleMenu()}
      server={server}
      address={address}
      player={userId ? { nick: names?.get(userId)?.nick ?? null } : null}
      step={stage === "active" ? null : ctaFor(stage)}
      code={stage === "first_login_pending"}
      notice={
        (sp.ok || sp.error) && (
          <Notice ok={sp.ok} error={sp.error} okTexts={OK_TEXTS} />
        )
      }
      events={soon}
      projects={projects
        .filter((p) => p.status === "recruiting" || p.status === "in_progress")
        .sort((a, b) => b.openNeeds - a.openNeeds)
        .slice(0, 3 - soon.length)}
      poll={poll && { question: poll.question, voted: poll.voted }}
      posts={feed.slice(0, 3).map((post) => ({
        id: post.id,
        name: post.author.name,
        nick: post.author.nick,
        body: post.body,
        createdAt: post.createdAt,
        image: post.images[0] ? `/api/media/${post.images[0].id}` : null,
      }))}
      places={places}
    />
  );
}
