import icons from "@/components/map/icons.json";

/** The kinds of markers the player can switch off on the map. Every marker belongs to one of them. */
export const LAYERS = {
  places: "Места",
  builds: "Постройки",
  projects: "Проекты и маршруты",
  events: "События",
  transport: "Порталы и транспорт",
  nature: "Природа и строения",
  guild: "Гильдия",
  mine: "Только мои",
} as const;
export type Layer = keyof typeof LAYERS;
export const isLayer = (value: unknown): value is Layer =>
  typeof value === "string" && Object.hasOwn(LAYERS, value);

const TRANSPORT = new Set([
  "portal",
  "minecart",
  "boat",
  "horse",
  "bridge",
  "railway",
  "station",
  "road",
  "pier",
  "sailing_ship",
  "airship",
  "saddle",
]);

/** What the world has by itself: its biomes and the structures nobody built. */
const NATURE = new Set(
  icons.icons
    .filter((i) => i.group === "nature" || i.group === "world")
    .map((i) => i.id),
);

type Marked = {
  kind: string;
  icon: string;
  visibility: string;
};

/** Who sees the marker comes first: a player looks for their own notes, whatever they are about. */
export function layerOf(
  m: Marked,
  linked: "builds" | "projects" | "events" | undefined,
): Layer {
  if (m.visibility === "private") return "mine";
  if (m.visibility === "guild") return "guild";
  if (linked) return linked;
  if (m.kind === "route" || m.kind === "path") return "projects";
  if (TRANSPORT.has(m.icon)) return "transport";
  return NATURE.has(m.icon) ? "nature" : "places";
}
