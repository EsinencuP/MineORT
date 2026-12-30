/** The kinds of markers the player can switch off on the map. Every marker belongs to one of them. */
export const LAYERS = {
  places: "Места",
  builds: "Постройки",
  projects: "Проекты и маршруты",
  events: "События",
  transport: "Порталы и транспорт",
  wiki: "Биомы и строения",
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

type Marked = {
  kind: string;
  icon: string;
  visibility: string;
  wiki_code?: string | null;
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
  if (m.wiki_code) return "wiki";
  return TRANSPORT.has(m.icon) ? "transport" : "places";
}
