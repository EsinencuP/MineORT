import { HomeView } from "@/components/home/home-view";
import { Landing } from "@/components/home/landing";
import { Notice } from "@/components/ui/notice";
import { getAccessOverview } from "@/lib/access/store";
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
import { newestPlaces } from "@/lib/map/markers";
import { getStageForUser } from "@/lib/onboarding/server";
import { CAN_CONNECT } from "@/lib/onboarding/stage";
import {
  listProjects,
  myActiveProjects,
  projectNote,
} from "@/lib/projects/store";
import { safely } from "@/lib/safe";
import {
  getPublicServerInfo,
  unknownServerInfo,
} from "@/lib/site/server-status";
import {
  calendarEnabled,
  listJoinedEvents,
  listUpcoming,
} from "@/lib/social/events";
import { listPublicGallery } from "@/lib/social/gallery";
import { nextOpenPoll } from "@/lib/social/polls";
import { listFeed } from "@/lib/social/store";
import { getViewer, GUEST, type Viewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic"; // reads the session and live data on every request

const OK_TEXTS = {
  game_confirmed: "Ник подтверждён. Возвращайтесь в игру!",
  game_unlinked:
    "Minecraft отвязан. При следующем входе игра покажет новый код.",
  joined: "Вы вступили в гильдию.",
  declined: "Приглашение отклонено.",
  left: "Вы покинули гильдию.",
};

const serverInfo = () =>
  safely("server status", () => getPublicServerInfo(true), unknownServerInfo);

/** Projects that still go on; those that lack more hands and things come first. */
const openProjects = (viewer: Viewer) =>
  safely(
    "home projects",
    async () =>
      (await listProjects(viewer, { stage: "open" })).projects
        .sort((a, b) => b.openNeeds - a.openNeeds)
        .map((p) => ({ ...p, note: projectNote(p), cover: p.coverMediaId })),
    [],
  );

const upcoming = (viewer: Viewer) =>
  safely(
    "home events",
    async () => (await listUpcoming(viewer, 6)).filter((e) => !e.cancelled),
    [],
  );

/** The own ones first, then the others until there are `n` of them. */
function ownFirst<T extends { id: string }>(own: T[], others: T[], n: number) {
  const ids = new Set(own.map((item) => item.id));
  return [...own, ...others.filter((item) => !ids.has(item.id))].slice(0, n);
}

async function PublicPage({ notice }: { notice: React.ReactNode }) {
  const community = isEnabled("ff_p1a");
  const [server, events, projects, shots] = await Promise.all([
    serverInfo(),
    isEnabled("ff_p1b_social") ? upcoming(GUEST) : [],
    community ? openProjects(GUEST) : [],
    community
      ? safely(
          "home gallery",
          async () => (await listPublicGallery({}, 3)).items,
          [],
        )
      : [],
  ]);
  const near = events.slice(0, 3);
  return (
    <Landing
      server={server}
      notice={notice}
      events={near}
      projects={projects.slice(0, 5 - near.length)}
      shots={shots.map((shot) => ({
        id: shot.id,
        src: `/api/media/${shot.id}?size=thumb`,
        caption: shot.caption,
      }))}
    />
  );
}

async function PlayerPage({
  userId,
  viewer,
  notice,
}: {
  userId: string;
  viewer: Viewer;
  notice: React.ReactNode;
}) {
  const social = isEnabled("ff_p1a");
  const planned = isEnabled("ff_p1b_social");
  const map = isEnabled("ff_p1c_atlas");
  const [
    access,
    whitelist,
    { stage },
    settings,
    server,
    joined,
    events,
    mine,
    projects,
    poll,
    feed,
    places,
    guild,
    activity,
  ] = await Promise.all([
    getAccessOverview(userId),
    getWhitelistState(userId),
    getStageForUser(userId),
    safely("server settings", getSettings, null),
    serverInfo(),
    calendarEnabled()
      ? safely("my events", () => listJoinedEvents(userId), [])
      : [],
    planned ? upcoming(viewer) : [],
    social ? safely("my projects", () => myActiveProjects(userId), []) : [],
    social ? openProjects(viewer) : [],
    planned ? safely("home poll", () => nextOpenPoll(userId), null) : null,
    social
      ? safely(
          "home feed",
          async () => (await listFeed(viewer, "all")).posts,
          [],
        )
      : [],
    map ? safely("home places", () => newestPlaces(3), []) : [],
    isEnabled("ff_p1b_guilds")
      ? safely("my guild", () => getMyGuild(userId), null)
      : null,
    safely("player statistics", () => dashboardStats(userId), null),
  ]);
  const nick = access.identity?.nickname ?? null;
  const application = access.application;
  return (
    <HomeView
      nick={nick}
      stage={stage}
      server={server}
      address={CAN_CONNECT.has(stage) ? settings?.server_address || null : null}
      notice={notice}
      has={{ social, map, canPublish: viewer.canPublish }}
      statuses={[
        // with open access there is nothing to apply for
        ...(application || isEnabled("ff_invitations")
          ? [{ title: "Заявка", line: applicationLine(application?.status) }]
          : []),
        { title: "Допуск", line: membershipLine(access.membership?.status) },
        { title: "Доступ на сервере", line: whitelistLine(whitelist) },
        {
          title: "Ник в игре",
          line: identityLine(access.identity?.binding_status === "confirmed"),
        },
      ]}
      rejectedReason={
        application?.status === "rejected" ? application.decision_reason : null
      }
      supportContact={settings?.support_contact}
      events={ownFirst(
        joined.filter((e) => !e.past && !e.cancelled),
        events,
        3,
      ).sort((a, b) => a.startsAt.localeCompare(b.startsAt))}
      projects={ownFirst(
        mine.map((p) => ({
          ...p,
          note: `${p.role}. ${p.next}`,
          cover: p.coverMediaId,
        })),
        projects,
        3,
      )}
      poll={poll && { question: poll.question, voted: poll.voted }}
      posts={feed.slice(0, 3).map((post) => ({
        id: post.id,
        name: post.author.name,
        nick: post.author.nick,
        look: post.author.look,
        body: post.body,
        createdAt: post.createdAt,
        image: post.images[0]
          ? `/api/media/${post.images[0].id}?size=thumb`
          : null,
      }))}
      places={places}
      invitations={guild?.invitations ?? []}
      guild={guild?.guild ?? null}
      stats={[
        { label: "В игре", value: activity?.playTime ?? null },
        { label: "Последний вход", value: activity?.lastLogin ?? null },
        { label: "События", value: activity?.events ?? null },
        { label: "Достижения", value: activity?.achievements ?? null },
      ]}
    />
  );
}

/** Two pages under one address: the public one for a guest, their own for a player. */
export default async function Home({ searchParams }: PageProps<"/">) {
  const [sp, viewer] = await Promise.all([
    searchParams,
    safely("home viewer", getViewer, null),
  ]);
  const notice = (sp.ok || sp.error) && (
    <Notice ok={sp.ok} error={sp.error} okTexts={OK_TEXTS} />
  );
  return viewer?.userId ? (
    <PlayerPage userId={viewer.userId} viewer={viewer} notice={notice} />
  ) : (
    <PublicPage notice={notice} />
  );
}
