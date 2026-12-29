import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkInitData, INIT_DATA_TTL_MS } from "./telegram-miniapp";

const TOKEN = "123456:made-up-token-for-this-test";
const NOW = Date.parse("2026-12-29T12:00:00Z");
const USER = JSON.stringify({
  id: 42,
  first_name: "Ann",
  last_name: "Lee",
  username: "ann",
});

function signed(fields: Record<string, string>, token = TOKEN) {
  const line = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const key = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", key).update(line).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}
const fields = (over = {}) => ({
  auth_date: String(NOW / 1000 - 30),
  query_id: "q",
  signature: "third-party",
  user: USER,
  ...over,
});

describe("checkInitData", () => {
  it("knows who opened the app", () => {
    expect(checkInitData(signed(fields()), TOKEN, NOW)).toEqual({
      telegramId: "42",
      username: "ann",
      name: "Ann Lee",
    });
  });

  it("refuses changed data, another bot and an empty token", () => {
    const line = signed(fields());
    const other = USER.replace("42", "43");
    const changed = new URLSearchParams(line);
    changed.set("user", other);
    expect(checkInitData(changed.toString(), TOKEN, NOW)).toBeNull();
    expect(
      checkInitData(`${line}&user=${encodeURIComponent(other)}`, TOKEN, NOW),
    ).toBeNull();
    expect(checkInitData(signed(fields(), "1:other"), TOKEN, NOW)).toBeNull();
    expect(checkInitData(signed(fields(), ""), "", NOW)).toBeNull();
    expect(checkInitData("", TOKEN, NOW)).toBeNull();
    expect(checkInitData("hash=zz", TOKEN, NOW)).toBeNull();
  });

  it("refuses an old line, one from the future and one without a date", () => {
    const at = (ms: number) =>
      checkInitData(
        signed(fields({ auth_date: String(Math.floor(ms / 1000)) })),
        TOKEN,
        NOW,
      );
    expect(at(NOW - INIT_DATA_TTL_MS + 5_000)).not.toBeNull();
    expect(at(NOW - INIT_DATA_TTL_MS - 5_000)).toBeNull();
    expect(at(NOW + 600_000)).toBeNull();
    expect(
      checkInitData(signed(fields({ auth_date: "soon" })), TOKEN, NOW),
    ).toBeNull();
  });

  it("refuses a line without a person", () => {
    for (const user of [
      "null",
      "{",
      '{"id":"42"}',
      '{"id":-5}',
      '{"id":7,"is_bot":true}',
    ])
      expect(checkInitData(signed(fields({ user })), TOKEN, NOW)).toBeNull();
  });
});
