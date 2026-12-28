import { expect, it } from "vitest";
import { formatMetric, orderedMetrics } from "./metrics";

it("shows play time in hours and minutes", () => {
  expect(formatMetric("play_seconds", 59)).toBe("0 мин");
  expect(formatMetric("play_seconds", 3600)).toBe("1 ч");
  expect(formatMetric("play_seconds", 5460)).toBe("1 ч 31 мин");
  expect(formatMetric("play_seconds", 360_060)).toBe("100 ч");
  expect(formatMetric("deaths", 12)).toBe("12");
});

it("keeps the order of the list and leaves unknown metrics out", () => {
  const rows = [
    { metric: "deaths", value: 2 },
    { metric: "afk_seconds", value: 5 },
    { metric: "play_seconds", value: 60 },
  ];
  expect(orderedMetrics(rows).map((m) => m.metric)).toEqual([
    "play_seconds",
    "deaths",
  ]);
});
