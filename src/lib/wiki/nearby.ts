import "server-only";
import { eventsAt } from "@/lib/map/marker-links";
import { shortDate } from "@/lib/site/dates";
import { buildsAtMarker, buildsEnabled, type Place } from "@/lib/social/builds";

/** What stands or happens at the places of an article: builds and events to come. */
export async function nearbyOf(places: Place[]) {
  const found = await Promise.all(
    places.map(async (place) => {
      const [builds, events] = await Promise.all([
        buildsEnabled() ? buildsAtMarker(place.id) : [],
        eventsAt(place.id),
      ]);
      return [
        ...events.map((e) => ({
          id: e.id,
          href: `/social/calendar/${e.id}`,
          title: e.title,
          note: `Событие, ${shortDate(e.startsAt)}`,
        })),
        ...builds.map((b) => ({
          id: b.id,
          href: `/social/builds/${b.id}`,
          title: b.title,
          note: `Постройка, ${b.authors.join(", ")}`,
        })),
      ];
    }),
  );
  return found.flat().slice(0, 6);
}
