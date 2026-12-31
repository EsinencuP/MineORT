import { describe, expect, it } from "vitest";
import {
  CHAT_LIMIT,
  chatLine,
  goesOn,
  mergeChat,
  type ChatMessage,
} from "./chat-rules";

const message = (id: number, more: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  name: "Kai_Stone",
  look: null,
  source: "game",
  text: `m${id}`,
  at: new Date(Date.UTC(2026, 11, 31, 12, id)).toISOString(),
  ...more,
});

describe("chatLine", () => {
  it("keeps one line of plain words", () => {
    expect(chatLine("  иду \n на\tшахту ")).toBe("иду на шахту");
    expect(chatLine("§cкрасный§r текст")).toBe("cкрасный r текст");
    expect(chatLine("a\u202eb")).toBe("a b");
  });
  it("refuses nothing, too much and what is not a text", () => {
    expect(chatLine(" \n ")).toBeNull();
    expect(chatLine("я".repeat(CHAT_LIMIT))).toHaveLength(CHAT_LIMIT);
    expect(chatLine("я".repeat(CHAT_LIMIT + 1))).toBeNull();
    expect(chatLine(undefined)).toBeNull();
  });
});

describe("mergeChat", () => {
  it("puts late messages in their place and repeats nothing", () => {
    const list = mergeChat([message(1), message(4)], [message(3), message(4)]);
    expect(list.map((m) => m.id)).toEqual([1, 3, 4]);
  });
});

describe("goesOn", () => {
  it("joins what one person says in a row", () => {
    expect(goesOn(message(1), message(2))).toBe(true);
    expect(goesOn(message(1), message(9))).toBe(false);
    expect(goesOn(message(1), message(2, { name: "Alex_B" }))).toBe(false);
    expect(goesOn(message(1), message(2, { source: "site" }))).toBe(false);
    expect(goesOn(undefined, message(2))).toBe(false);
  });
});
