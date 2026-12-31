export type TrailPoint = [x: number, z: number];

/** A point of a player's path and when they were there, in milliseconds of the server's clock. */
export type TrailSample = [x: number, z: number, at: number];

export type TrailHistory = {
  /** the viewer's own name in the game */
  nickname: string | null;
  /** the server's clock */
  now: number;
  tracks: { mine: boolean; points: TrailSample[] }[];
};

/** A longer step is a teleport, not a walk. */
export const TRAIL_TELEPORT_BLOCKS = 100;
