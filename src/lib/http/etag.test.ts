import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { jsonIfChanged } from "./etag";

const ask = (known?: string) =>
  new NextRequest("http://localhost/api", {
    headers: known ? { "if-none-match": known } : {},
  });

describe("answers that are sent only when changed", () => {
  it("sends the body once and 304 while it stays the same", async () => {
    const first = jsonIfChanged(
      ask(),
      { a: 1 },
      { "Cache-Control": "no-store" },
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ a: 1 });
    const tag = first.headers.get("etag")!;

    const same = jsonIfChanged(ask(tag), { a: 1 });
    expect(same.status).toBe(304);
    expect(await same.text()).toBe("");
    expect(jsonIfChanged(ask(`W/${tag}`), { a: 1 }).status).toBe(304);
    expect(jsonIfChanged(ask(tag), { a: 2 }).status).toBe(200);
  });
});
