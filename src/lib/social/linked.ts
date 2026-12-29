import "server-only";
import type { IconName } from "@/components/ui/icon";
import { isEnabled } from "@/lib/flags";
import { getCollection } from "@/lib/map/collections";
import { DIM_NAMES } from "@/lib/map/dims";
import { getMarkerViewer, getVisibleMarkerRow } from "@/lib/map/markers";
import { STATUS_LABEL, type ProjectStatus } from "@/lib/projects/store";
import { db } from "@/lib/supabase-admin";
import { buildsEnabled, placeOf } from "./builds";
import { EVENT_ID, eventPath } from "./events";
import type { Viewer } from "./viewer";

/** What a post can be about. */
export type LinkedRef = {
  type: "marker" | "event" | "project" | "guild" | "collection" | "build";
  id: string;
};

export type LinkCard = {
  href: string;
  icon: IconName;
  kind: string;
  title: string;
  note?: string;
  startsAt?: string;
  /** The place on the map, when the viewer may see it. */
  markerId?: string;
};

const PAGES = {
  calendar: "event",
  projects: "project",
  builds: "build",
} as const;

/** The address of a page of the site → the object it shows. */
export function linkedFrom(value: string): LinkedRef | null {
  const path = URL.parse(value, "https://mineort.invalid");
  if (!path) return null;
  const marker = path.pathname === "/map" ? path.searchParams.get("m") : null;
  if (marker) return { type: "marker", id: marker };
  const collection = /^\/map\/collections\/([0-9a-f-]+)$/i.exec(path.pathname);
  if (collection) return { type: "collection", id: collection[1] };
  const page = /^\/social\/(calendar|projects|builds)\/([0-9a-f-]+)$/i.exec(
    path.pathname,
  );
  return page
    ? { type: PAGES[page[1].toLowerCase() as keyof typeof PAGES], id: page[2] }
    : null;
}

type Found = Omit<LinkCard, "markerId"> & { marker?: string | null };

async function found({ type, id }: LinkedRef, viewer: Viewer) {
  const one = async (
    query: PromiseLike<{ data: unknown; error: { message: string } | null }>,
  ) => {
    const { data, error } = await query;
    if (error) throw new Error(`linked ${type}: ${error.message}`);
    return data as Record<string, string | null> | null;
  };
  switch (type) {
    case "event": {
      if (!isEnabled("ff_p1b_social")) return null;
      const row = await one(
        db()
          .rpc("read_events", {
            p_user: viewer.userId,
            p_staff: viewer.canModerate,
            p_id: id,
          })
          .select("title, starts_at, marker_id, cancelled_at")
          .maybeSingle(),
      );
      return (
        row && {
          href: eventPath(id),
          icon: "calendar",
          kind: row.cancelled_at ? "Событие отменено" : "Событие",
          title: row.title!,
          startsAt: row.starts_at!,
          marker: row.marker_id,
        }
      );
    }
    case "project": {
      const row = await one(
        db()
          .from("projects")
          .select("title, status, route_marker_id")
          .eq("id", id)
          .neq("status", "cancelled")
          .maybeSingle(),
      );
      return (
        row && {
          href: `/social/projects/${id}`,
          icon: "hammer",
          kind: "Проект",
          title: row.title!,
          note: STATUS_LABEL[row.status as ProjectStatus],
          marker: row.route_marker_id,
        }
      );
    }
    case "build": {
      if (!buildsEnabled()) return null;
      const row = await one(
        db()
          .from("builds")
          .select("title, marker_id")
          .eq("id", id)
          .eq("moderation_status", "approved")
          .is("deleted_at", null)
          .maybeSingle(),
      );
      return (
        row && {
          href: `/social/builds/${id}`,
          icon: "cube",
          kind: "Постройка",
          title: row.title!,
          marker: row.marker_id,
        }
      );
    }
    case "marker": {
      if (!isEnabled("ff_p1c_atlas")) return null;
      const row = await getVisibleMarkerRow(await getMarkerViewer(), id);
      return (
        row && {
          href: `/map?m=${id}`,
          icon: "pin",
          kind: "Место на карте",
          title: row.name,
          note: DIM_NAMES[row.dim],
        }
      );
    }
    case "collection": {
      const row = await getCollection(viewer.userId, id);
      return (
        row && {
          href: `/map/collections/${id}`,
          icon: "layers",
          kind: "Подборка мест",
          title: row.title,
        }
      );
    }
    case "guild": {
      if (!isEnabled("ff_p1b_guilds")) return null;
      const row = await one(
        db()
          .from("guilds")
          .select("slug, name")
          .eq("id", id)
          .eq("status", "active")
          .maybeSingle(),
      );
      return (
        row && {
          href: `/guilds/${row.slug}`,
          icon: "shield",
          kind: "Гильдия",
          title: row.name!,
        }
      );
    }
  }
}

/** The object a post is about, or null when this viewer may not see it. */
export async function linkCard(
  viewer: Viewer,
  link: LinkedRef | null,
): Promise<LinkCard | null> {
  if (!link || !EVENT_ID.test(link.id)) return null;
  const card = (await found(link, viewer)) as Found | null;
  if (!card) return null;
  const { marker, ...rest } = card;
  const place = marker ? await placeOf(marker) : null;
  return { ...rest, ...(place ? { markerId: place.id } : {}) };
}
