/** The worlds on the map. The plugin says which world of the server is which. */
export const DIMS = ["overworld", "nether", "end"] as const;
export type Dim = (typeof DIMS)[number];
export const isDim = (value: unknown): value is Dim =>
  DIMS.includes(value as Dim);
export const DIM_NAMES: Record<Dim, string> = {
  overworld: "Верхний мир",
  nether: "Незер",
  end: "Энд",
};

/** Name of the made-up server that `npm run seed:map` creates. */
export const DEMO_SERVER = "map-demo";
