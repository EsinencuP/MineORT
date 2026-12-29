import { describe, expect, it } from "vitest";
import {
  formatWorldTime,
  parseServerSnapshot,
  visibleOnlineNames,
  type OnlinePlayer,
} from "./server-snapshot";

describe("server heartbeat snapshot", () => {
  it("supports older Bridge heartbeats and distinguishes an empty roster from missing data", () => {
    expect(parseServerSnapshot({ online_count: 4 })).toBeNull();
    expect(
      parseServerSnapshot({ world_time: 0, online_player_ids: [] }),
    ).toEqual({
      world_time: 0,
      online_player_ids: [],
    });
  });

  it("ignores invalid times and accepts each player ID at most once", () => {
    const playerId = "18cb7548-4f73-4411-b791-99d9f26240dc";
    expect(
      parseServerSnapshot({
        world_time: 24_000,
        online_player_ids: [playerId, playerId.toUpperCase(), "unconfirmed"],
      }),
    ).toEqual({ world_time: null, online_player_ids: [playerId] });
  });

  it("converts Minecraft ticks to the local time of the world", () => {
    expect(formatWorldTime(0)).toBe("06:00");
    expect(formatWorldTime(6_000)).toBe("12:00");
    expect(formatWorldTime(18_000)).toBe("00:00");
    expect(formatWorldTime(23_999)).toBe("05:59");
  });

  it("matches current map privacy for guild members, staff and the player themselves", () => {
    const players: OnlinePlayer[] = [
      { uuid: "public", nickname: "Public", visibility: "all", guildId: null },
      {
        uuid: "guild",
        nickname: "Guild",
        visibility: "guild",
        guildId: "team",
      },
      {
        uuid: "private",
        nickname: "Private",
        visibility: "me",
        guildId: "team",
      },
    ];
    expect(
      visibleOnlineNames(players, { guildId: null, staff: false }),
    ).toEqual(["Public"]);
    expect(
      visibleOnlineNames(players, { guildId: "team", staff: false }),
    ).toEqual(["Guild", "Public"]);
    expect(
      visibleOnlineNames(players, {
        guildId: "team",
        staff: false,
        ownId: "private",
      }),
    ).toEqual(["Guild", "Private", "Public"]);
    expect(visibleOnlineNames(players, { guildId: null, staff: true })).toEqual(
      ["Guild", "Private", "Public"],
    );
  });
});
