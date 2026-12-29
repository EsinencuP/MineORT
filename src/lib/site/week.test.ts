import { expect, it } from "vitest";
import { weekLine } from "./week";

it("names only what happened", () => {
  expect(weekLine({ players: 5, builds: 1, projects: 0, discoveries: 3 })).toBe(
    "5 игроков заходили, 1 новая постройка, 3 новых открытия",
  );
  expect(weekLine({})).toBe("");
});
