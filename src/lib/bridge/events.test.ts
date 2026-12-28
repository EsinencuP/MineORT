import { describe, expect, it } from "vitest";
import { parseGameEvent } from "./events";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const base = {
  event_id: "0f0e1d2c-0000-4000-8000-00000000000A",
  player_uuid: "0f0e1d2c-0000-4000-8000-000000000001",
  occurred_at: "2026-12-28T11:59:00Z",
};
const parse = (over: Record<string, unknown>) =>
  parseGameEvent({ ...base, ...over }, NOW);

describe("events of the game server", () => {
  it("keeps the known fields only", () => {
    expect(
      parse({ type: "player.join", schema_version: 1, ip: "1.2.3.4" }),
    ).toEqual({
      event_id: base.event_id.toLowerCase(),
      player_uuid: base.player_uuid,
      occurred_at: "2026-12-28T11:59:00.000Z",
      type: "player.join",
    });
  });

  it("refuses unknown types, wrong ids and impossible times", () => {
    for (const bad of [
      { type: "evil.type" },
      { type: "player.join", event_id: "1" },
      { type: "player.join", schema_version: 2 },
      { type: "player.join", player_uuid: null },
      { type: "player.join", occurred_at: "yesterday" },
      { type: "player.join", occurred_at: "2026-12-28T12:10:00Z" },
      { type: "player.join", occurred_at: "2026-09-01T00:00:00Z" },
    ])
      expect(parse(bad), JSON.stringify(bad)).toBeNull();
    expect(parseGameEvent(null)).toBeNull();
  });

  it("checks the place of a death", () => {
    expect(
      parse({ type: "player.death", dim: "nether", x: 1, y: -70, z: 2 }),
    ).toMatchObject({ dim: "nether", x: 1, y: -70, z: 2 });
    expect(parse({ type: "player.death" })).not.toBeNull();
    expect(
      parse({ type: "player.death", dim: "the_end", x: 1, y: 1, z: 1 }),
    ).toBeNull();
    expect(
      parse({ type: "player.death", dim: "nether", x: 1.5, y: 1, z: 1 }),
    ).toBeNull();
  });

  it("accepts biomes and structures with the day of the visit", () => {
    const find = {
      kind: "biome",
      code: "cherry_grove",
      at: "2024-05-01T10:00:00Z",
    };
    expect(
      parse({ type: "player.discoveries", finds: [{ ...find, x: 120, z: 40 }] })
        ?.finds,
    ).toEqual([{ ...find, at: "2024-05-01T10:00:00.000Z" }]);
    for (const bad of [
      { ...find, kind: "player" },
      { ...find, code: "minecraft:plains" },
      { ...find, at: "2026-12-29T12:00:00Z" },
      { ...find, at: null },
      null,
    ])
      expect(parse({ type: "player.discoveries", finds: [bad] })).toBeNull();
    expect(parse({ type: "player.discoveries" })).toBeNull();
  });

  it("accepts whole counters and regions, nothing else", () => {
    expect(
      parse({
        type: "player.stats",
        values: { play_seconds: 3_600_000, deaths: 0 },
        regions: [{ dim: "overworld", rx: -1, rz: 2, extra: 1 }],
      }),
    ).toMatchObject({
      values: { play_seconds: 3_600_000, deaths: 0 },
      regions: [{ dim: "overworld", rx: -1, rz: 2 }],
    });
    for (const values of [
      undefined,
      [],
      { play_seconds: -1 },
      { play_seconds: "5" },
      { gold: 1 },
      { discovered_regions: 5 },
    ])
      expect(parse({ type: "player.stats", values })).toBeNull();
    expect(
      parse({ type: "player.stats", values: {}, regions: [null] }),
    ).toBeNull();
  });
});
