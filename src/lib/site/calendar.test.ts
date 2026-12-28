import { describe, expect, it } from "vitest";
import {
  dayIn,
  isDay,
  monthGrid,
  monthTitle,
  shiftMonth,
  weekOf,
  weekTitle,
} from "./calendar";

describe("calendar days", () => {
  it("covers a month with whole weeks from Monday", () => {
    const december = monthGrid("2026-12-28");
    expect(december[0]).toBe("2026-11-30");
    expect(december.at(-1)).toBe("2027-01-03");
    // a February that starts on Monday and has 28 days takes exactly four rows
    expect(monthGrid("2027-02-10")).toHaveLength(28);
    expect(monthGrid("2027-08-01")).toHaveLength(42);
  });
  it("walks over the end of a year and names what it shows", () => {
    expect(shiftMonth("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftMonth("2027-03-31", -1)).toBe("2027-02-01");
    expect(weekOf("2027-01-03")[0]).toBe("2026-12-28");
    expect(monthTitle("2026-12-28")).toBe("Декабрь 2026");
    expect(weekTitle("2027-01-01")).toBe("28 декабря — 3 января");
  });
  it("puts a moment on the day of the reader", () => {
    expect(dayIn("Asia/Tokyo", "2026-12-31T18:00:00Z")).toBe("2027-01-01");
    expect(dayIn("America/New_York", "2026-12-31T18:00:00Z")).toBe(
      "2026-12-31",
    );
  });
  it("accepts only real dates from the address", () => {
    expect(isDay("2026-12-31")).toBe(true);
    expect(["2026-02-30", "2026-13-01", "x", null].map(isDay)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
