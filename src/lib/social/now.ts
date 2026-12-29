import "server-only";
import { isEnabled } from "@/lib/flags";
import { newestPlaces } from "@/lib/map/markers";
import { DIM_NAMES } from "@/lib/map/dims";
import { listProjects, STATUS_LABEL } from "@/lib/projects/store";
import { safely } from "@/lib/safe";
import { getPublicServerInfo } from "@/lib/site/server-status";
import { eventPath, listUpcoming } from "./events";
import { nextOpenPoll } from "./polls";
import type { Viewer } from "./viewer";

/** One thing that goes on in the world now, with the way to it. */
export type NowTile = {
  href: string;
  icon: string;
  kind: string;
  title: string;
  note?: string;
  at?: string;
};

/** What goes on now: who plays, the next gatherings, where help is needed, new places. */
export async function worldNow(viewer: Viewer): Promise<NowTile[]> {
  const map = isEnabled("ff_p1c_atlas");
  const [server, events, projects, poll, places] = await Promise.all([
    safely("now server", getPublicServerInfo, null),
    isEnabled("ff_p1b_social")
      ? safely("now events", () => listUpcoming(viewer, 4), [])
      : [],
    safely(
      "now projects",
      async () => (await listProjects(viewer)).projects,
      [],
    ),
    isEnabled("ff_p1b_social") && viewer.userId
      ? safely("now poll", () => nextOpenPoll(viewer.userId!), null)
      : null,
    map ? safely("now places", () => newestPlaces(2), []) : [],
  ]);
  const tiles: NowTile[] = [];
  if (server?.status === "online" && server.players)
    tiles.push({
      href: map ? "/map" : "/players",
      icon: "compass",
      kind: "В игре",
      title: `${server.players}${server.maxPlayers ? ` из ${server.maxPlayers}` : ""}`,
      note: map ? "Кто где, видно на карте" : undefined,
    });
  for (const e of events.filter((e) => !e.cancelled).slice(0, 2))
    tiles.push({
      href: eventPath(e.id),
      icon: "bell",
      kind: e.started ? "Идёт сейчас" : "Скоро",
      title: e.title,
      at: e.startsAt,
      note: e.joined ? "вы записаны" : undefined,
    });
  for (const p of projects
    .filter((p) => p.status === "recruiting" || p.status === "in_progress")
    .sort((a, b) => b.openNeeds - a.openNeeds)
    .slice(0, 2))
    tiles.push({
      href: `/social/projects/${p.id}`,
      icon: "crafting",
      kind: p.openNeeds ? STATUS_LABEL.recruiting : STATUS_LABEL.in_progress,
      title: p.title,
      note: `готово ${p.progress}%`,
    });
  if (poll)
    tiles.push({
      href: "/social/polls",
      icon: "flag",
      kind: poll.voted ? "Голосование" : "Ждём ваш голос",
      title: poll.question,
    });
  for (const m of places)
    tiles.push({
      href: `/map?m=${m.id}&back=%2Fsocial`,
      icon: m.icon,
      kind: "Новое на карте",
      title: m.name,
      note: DIM_NAMES[m.dim],
    });
  return tiles;
}
