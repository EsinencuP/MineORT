/** A day of the game: 24 000 ticks from six in the morning. */
const DAY = 24_000;

export type Phase = "dawn" | "day" | "dusk" | "night";

const PHASES: [until: number, phase: Phase][] = [
  [1_000, "dawn"],
  [11_500, "day"],
  [13_500, "dusk"],
  [22_500, "night"],
  [DAY, "dawn"],
];
export const phaseOf = (ticks: number): Phase =>
  PHASES.find(([until]) => ticks < until)?.[1] ?? "day";

/** What a player would say about it. */
export const PHASE_TEXT: Record<Phase, string> = {
  dawn: "светает, зомби скоро сгорят",
  day: "день, самое время строить",
  dusk: "темнеет, пора к кровати",
  night: "ночь, на поверхности бродят мобы",
};

/**
 * Where the sun or the moon stands in the picture of the sky, in percent: it rises at the left edge
 * of its half of the picture, is highest at noon or midnight and goes down at the right.
 */
export function skyLight(ticks: number) {
  const night = ticks >= 12_800 && ticks < 23_200;
  const [from, length] = night ? [12_800, 10_400] : [23_200, 13_600];
  const way = ((ticks - from + DAY) % DAY) / length;
  return {
    moon: night,
    left: Math.round(42 + way * 50),
    top: Math.round(56 - Math.sin(way * Math.PI) * 46),
  };
}
