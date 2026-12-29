import { describe, expect, it } from "vitest";
import { cleanTag, piecesOf, tagsIn } from "./rich-text";

const marked = (body: string) =>
  piecesOf(body)
    .filter((p) => p.kind !== "text")
    .map((p) => `${p.kind}:${p.text}`);

describe("rich text", () => {
  it("loses nothing of the text", () => {
    const body =
      "Строим #Порт с @Kai_Stone.\nКарта: https://a.test/map?m=1, ждём!";
    expect(
      piecesOf(body)
        .map((p) => p.text)
        .join(""),
    ).toBe(body);
  });

  it("finds tags, players and addresses", () => {
    expect(
      marked("Строим #Порт с @Kai_Stone. Карта: https://a.test/map?m=1, ждём!"),
    ).toEqual([
      "tag:#Порт",
      "player:@Kai_Stone",
      "link:https://a.test/map?m=1",
    ]);
  });

  it("leaves mail addresses, numbers and anchors alone", () => {
    expect(
      marked("mail@server.test, место #12, a#b, https://a.test/x#part &#1088;"),
    ).toEqual(["link:https://a.test/x#part"]);
    expect(marked("@ab @очень и #" + "я".repeat(31))).toEqual([]);
  });

  it("never makes a link out of another scheme", () => {
    expect(marked("javascript:alert(1) data:text/html,x http://")).toEqual([]);
  });

  it("counts a tag once, whatever its case", () => {
    expect(tagsIn("#Порт и #порт, #лёд_2026")).toEqual(["порт", "лёд_2026"]);
  });

  it("accepts a tag from an address only when it is one", () => {
    expect(cleanTag("#Порт")).toBe("порт");
    expect(cleanTag("порт_1")).toBe("порт_1");
    for (const raw of ["", "12", "a b", "%", "порт)", undefined, ["x"]])
      expect(cleanTag(raw)).toBeNull();
  });
});
