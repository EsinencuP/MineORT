import { describe, expect, it } from "vitest";
import { weave } from "./weave";

const post = (day: number, pinned = false) => ({
  pinned,
  createdAt: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z`,
});
const line = (day: number) => ({
  at: `2026-12-${String(day).padStart(2, "0")}T18:00:00+00:00`,
});
const days = (entries: ReturnType<typeof weave>) =>
  entries.map((e) =>
    "post" in e
      ? `p${(e.post as { createdAt: string }).createdAt.slice(8, 10)}`
      : (e.lines as { at: string }[]).map((l) => l.at.slice(8, 10)).join("+"),
  );
const whole = { first: true, last: true };

describe("weave", () => {
  it("puts what happened between two posts between them", () => {
    expect(
      days(
        weave(
          [post(20), post(10)],
          [line(25), line(15), line(12), line(3)],
          whole,
        ),
      ),
    ).toEqual(["25", "p20", "15+12", "p10", "03"]);
  });

  it("keeps pinned posts on top", () => {
    expect(days(weave([post(1, true), post(20)], [line(25)], whole))).toEqual([
      "p01",
      "25",
      "p20",
    ]);
  });

  it("leaves lines beyond the page to the other pages", () => {
    const lines = [line(25), line(15), line(3)];
    const posts = [post(20), post(10)];
    expect(days(weave(posts, lines, { first: false, last: false }))).toEqual([
      "p20",
      "15",
      "p10",
    ]);
  });

  it("shows the world even without a single post", () => {
    expect(days(weave([], [line(5), line(4)], whole))).toEqual(["05+04"]);
    expect(days(weave([], [], whole))).toEqual([]);
  });
});
