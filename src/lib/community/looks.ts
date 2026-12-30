import "server-only";
import { SocialError } from "@/lib/social/errors";
import { db } from "@/lib/supabase-admin";
import {
  ACHIEVEMENTS,
  dress,
  FEAT_CODES,
  FEATS,
  isAchievement,
  isFeat,
  NO_LOOK,
  type AchievementCode,
  type FeatCode,
  type Look,
  type LookPart,
} from "./achievements";

type Row = {
  title: string | null;
  nick_color: string | null;
  worn: string[] | null;
};

const lookOf = (row: Row): Look => ({
  title: isAchievement(row.title) ? row.title : null,
  color: isFeat(row.nick_color) ? row.nick_color : null,
  worn: (row.worn ?? []).filter(isFeat),
});

/** What these players put on. A player who wears nothing is not in the answer. */
export async function looksOf(userIds: string[]) {
  const looks = new Map<string, Look>();
  if (!userIds.length) return looks;
  const { data, error } = await db()
    .from("privacy_settings")
    .select("user_id, title, nick_color, worn")
    .in("user_id", userIds);
  if (error) throw new Error(`looks: ${error.message}`);
  for (const row of data) looks.set(row.user_id, lookOf(row));
  return looks;
}

export const lookOfPlayer = async (userId: string) =>
  (await looksOf([userId])).get(userId) ?? NO_LOOK;

/** Puts one thing on or takes it off. Only what is earned can be put on. */
export async function wear(
  userId: string,
  code: unknown,
  part: LookPart,
  on: boolean,
) {
  if (!isAchievement(code)) throw new SocialError("title_not_earned");
  if (on) {
    const { data, error } = await db()
      .from("game_achievements")
      .select("code")
      .eq("user_id", userId)
      .eq("code", code)
      .maybeSingle();
    if (error) throw new Error(`wear: ${error.message}`);
    if (!data) throw new SocialError("title_not_earned");
  }
  const look = dress(await lookOfPlayer(userId), code, part, on);
  const { error } = await db().from("privacy_settings").upsert({
    user_id: userId,
    title: look.title,
    nick_color: look.color,
    worn: look.worn,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`wear: ${error.message}`);
}

export type Holders = Partial<
  Record<FeatCode, { count: number; first: string }>
>;

/** How many players have each heavy achievement and who was the first. */
export async function featHolders(): Promise<Holders> {
  const { data, error } = await db().rpc("feat_holders");
  if (error) throw new Error(`feat holders: ${error.message}`);
  return Object.fromEntries(
    (data as { code: string; holders: number; first_nick: string }[])
      .filter((row) => isFeat(row.code))
      .map((row) => [row.code, { count: row.holders, first: row.first_nick }]),
  );
}

/** Gives the heavy achievements these players have reached. */
export async function awardFeats(playerUuids: string[]) {
  if (!playerUuids.length) return;
  const { error } = await db().rpc("check_feats", {
    p_players: playerUuids,
    p_feats: FEAT_CODES.map((code) => ({
      code,
      metric: FEATS[code].metric,
      goal: FEATS[code].goal,
    })),
  });
  if (error) throw new Error(`check_feats: ${error.message}`);
}

export type GameLook = {
  tag: string | null;
  tag_color: string | null;
  color: string | null;
  worn: string[];
};

/** The looks for the game server, by the game id of the player. Colours are for its dark chat. */
export async function gameLooks(playerUuids: string[]) {
  const looks: Record<string, GameLook> = {};
  if (!playerUuids.length) return looks;
  const { data, error } = await db().rpc("player_looks", {
    p_players: playerUuids,
  });
  if (error) throw new Error(`player_looks: ${error.message}`);
  for (const row of data as (Row & { out_player: string })[]) {
    const look = lookOf(row);
    const title: AchievementCode | null = look.title;
    looks[row.out_player] = {
      tag: title && ACHIEVEMENTS[title].wear,
      tag_color: isFeat(title) ? FEATS[title].ink[1] : null,
      color: look.color && FEATS[look.color].ink[1],
      worn: look.worn,
    };
  }
  return looks;
}
