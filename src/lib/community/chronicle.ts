import "server-only";
import type { IconName } from "@/components/ui/icon";
import { rankOf } from "@/lib/community/profile";
import { isEnabled, type FlagName } from "@/lib/flags";
import type { Viewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";
import { WIKI, wikiEntry, wikiKind } from "@/lib/wiki/catalogue";

type Kind = {
  /** In the filter. */
  title: string;
  /** Next to a line. */
  note: string;
  icon: IconName;
  flag: FlagName;
  href: (target: string) => string;
};

export const CHRONICLE_KINDS = {
  discovery: {
    title: "Открытия",
    note: "Открытие",
    icon: "book",
    flag: "ff_community_wiki",
    href: (t) => `/wiki/${t}`,
  },
  build: {
    title: "Постройки",
    note: "Новая постройка",
    icon: "cube",
    flag: "ff_community_builds",
    href: (t) => `/social/builds/${t}`,
  },
  project: {
    title: "Проекты",
    note: "Проект завершён",
    icon: "hammer",
    flag: "ff_p1a",
    href: (t) => `/social/projects/${t}`,
  },
  event: {
    title: "События",
    note: "Событие прошло",
    icon: "calendar",
    flag: "ff_p1b_social",
    href: (t) => `/social/calendar/${t}`,
  },
  guild: {
    title: "Гильдии",
    note: "Новая гильдия",
    icon: "shield",
    flag: "ff_p1b_guilds",
    href: (t) => `/guilds/${t}`,
  },
  player: {
    title: "Участники",
    note: "Новый участник",
    icon: "user",
    flag: "ff_p1a",
    href: (t) => `/players/${encodeURIComponent(t)}`,
  },
} as const satisfies Record<string, Kind>;
export type ChronicleKind = keyof typeof CHRONICLE_KINDS;

export type ChronicleLine = {
  kind: ChronicleKind;
  at: string;
  title: string;
  who: string | null;
  href: string;
};

const PAGE = 40;

/** The kinds whose module is switched on. */
export const chronicleKinds = () =>
  (Object.keys(CHRONICLE_KINDS) as ChronicleKind[]).filter((k) =>
    isEnabled(CHRONICLE_KINDS[k].flag),
  );

/** What happened in the world, the newest first. `next` continues the list, null at its end. */
export async function listChronicle(
  viewer: Viewer,
  kinds: ChronicleKind[],
  before: string | null,
): Promise<{ lines: ChronicleLine[]; next: string | null }> {
  const { data, error } = await db().rpc("world_chronicle", {
    p_rank: rankOf(viewer),
    p_articles: WIKI.map((e) => ({
      code: e.code,
      kind: wikiKind(e),
      covers: e.covers,
    })),
    p_kinds: kinds,
    p_before: before,
    p_limit: PAGE,
  });
  if (error) throw new Error(`chronicle: ${error.message}`);
  const rows = data as {
    kind: ChronicleKind;
    at: string;
    target: string;
    title: string | null;
    who: string | null;
  }[];
  return {
    lines: rows.map((r) => ({
      kind: r.kind,
      at: r.at,
      title: r.title ?? wikiEntry(r.target)?.name ?? r.target,
      who: r.who,
      href: CHRONICLE_KINDS[r.kind].href(r.target),
    })),
    next: rows.length === PAGE ? rows[PAGE - 1].at : null,
  };
}

export type Week = { startsAt: string; numbers: Record<string, number> };

/** The last weeks that were counted, the newest first. */
export async function lastWeeks(): Promise<Week[]> {
  const { data, error } = await db()
    .from("weekly_summaries")
    .select("starts_at, numbers")
    .order("starts_at", { ascending: false })
    .limit(4);
  if (error) throw new Error(`weeks: ${error.message}`);
  return data.map((w) => ({ startsAt: w.starts_at, numbers: w.numbers }));
}
