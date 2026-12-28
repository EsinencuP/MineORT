import { describe, expect, it } from "vitest";
import { broughtBy } from "./work";

const needs = [
  { id: "rails", title: "Рельсы", unit: "шт." },
  { id: "plan", title: "Чертёж", unit: "" },
];

describe("what a participant has brought", () => {
  it("adds up their shares of one material and names work without an amount", () => {
    expect(
      broughtBy(
        [
          { need_id: "plan", user_id: "ann", quantity: null },
          { need_id: "rails", user_id: "ann", quantity: 60 },
          { need_id: "rails", user_id: "ann", quantity: 4 },
          { need_id: "rails", user_id: "bob", quantity: 5 },
          { need_id: "deleted", user_id: "bob", quantity: 5 },
        ],
        needs,
      ),
    ).toEqual({ ann: "Рельсы 64 шт., Чертёж", bob: "Рельсы 5 шт." });
  });
});
