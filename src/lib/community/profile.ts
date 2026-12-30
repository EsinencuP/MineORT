import "server-only";
import { likeTerm } from "@/lib/admin/players";
import { userIdByNick } from "@/lib/guilds/store";
import { SocialError } from "@/lib/social/errors";
import type { Viewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";
import { playerStats } from "./activity";
import { safely } from "@/lib/safe";
import {
  isAchievement,
  NO_LOOK,
  type AchievementCode,
  type Look,
} from "./achievements";
import { lookOfPlayer, looksOf } from "./looks";
import { DEFAULT_PRIVACY, isLevel, type Privacy } from "./privacy";

export const PLAYERS_PER_PAGE = 24;

/** What the database shows this viewer: a guest, a member, or a moderator and the player (2). */
export function rankOf(viewer: Viewer, ownerId?: string): 0 | 1 | 2 {
  if (viewer.canModerate || (ownerId && viewer.userId === ownerId)) return 2;
  return viewer.cls === "member" ? 1 : 0;
}

/** A row of the player catalog. Closed fields are null: the page shows nothing in their place. */
export type Member = {
  nickname: string;
  since: string | null;
  guild_slug: string | null;
  guild_name: string | null;
  guild_tag: string | null;
  guild_color: string | null;
  rank_name: string | null;
  rank_level: number | null;
  look?: Look;
};
const MEMBER =
  "nickname, since, guild_slug, guild_name, guild_tag, guild_color, rank_name, rank_level";

const members = (rank: number) =>
  db().rpc("community_members", { p_rank: rank });

/** The roster of a guild as its players allowed it. */
export async function listRoster(
  viewer: Viewer,
  slug: string,
): Promise<Member[]> {
  const { data, error } = await members(rankOf(viewer))
    .select(MEMBER)
    .eq("guild_slug", slug)
    .order("rank_level")
    .order("nickname");
  if (error) throw new Error(`roster: ${error.message}`);
  return data as Member[];
}

export async function listPlayers(
  viewer: Viewer,
  opts: { q: string; guild: string; page: number },
) {
  let q = members(rankOf(viewer))
    .select(`user_id, ${MEMBER}`)
    .order("nickname");
  const term = likeTerm(opts.q);
  if (term) q = q.ilike("nickname", `%${term}%`);
  if (opts.guild === "none") q = q.is("guild_slug", null);
  else if (opts.guild) q = q.eq("guild_slug", opts.guild);
  const from = opts.page * PLAYERS_PER_PAGE;
  const { data, error } = await q.range(from, from + PLAYERS_PER_PAGE);
  if (error) throw new Error(`players: ${error.message}`);
  const rows = data as (Member & { user_id: string })[];
  const shown = rows.slice(0, PLAYERS_PER_PAGE);
  const looks = await safely(
    "looks",
    () => looksOf(shown.map((p) => p.user_id)),
    new Map<string, Look>(),
  );
  return {
    // the id of the account stays on the server
    players: shown.map(({ user_id, ...p }): Member => ({
      ...p,
      look: looks.get(user_id),
    })),
    hasMore: rows.length > PLAYERS_PER_PAGE,
  };
}

/** Which of these names have a profile the viewer can open: the name in small letters → as it is. */
export async function playersNamed(viewer: Viewer, nicks: string[]) {
  const wanted = [...new Set(nicks.map((nick) => nick.toLowerCase()))]
    .filter((nick) => /^\w{3,16}$/.test(nick))
    .slice(0, 20);
  if (!wanted.length) return new Map<string, string>();
  const { data, error } = await members(rankOf(viewer))
    .select("nickname")
    .or(wanted.map((nick) => `nickname.ilike.${nick}`).join(","));
  if (error) throw new Error(`players by name: ${error.message}`);
  return new Map(
    (data as { nickname: string }[]).map((p) => [
      p.nickname.toLowerCase(),
      p.nickname,
    ]),
  );
}

export type ProfileEvent = {
  id: string;
  title: string;
  startsAt: string;
  past: boolean;
};

export type Profile = Member & {
  userId: string;
  mine: boolean;
  bio: string;
  look: Look;
  lastSeenAt: string | null;
  show_discoveries?: boolean;
  /** Empty when the statistics are closed or there are none yet. */
  stats: { metric: string; label: string; text: string }[];
  achievements: { code: AchievementCode; earnedAt: string }[];
  events: ProfileEvent[];
  projects: number;
  posts: { id: string; body: string; createdAt: string }[];
};

/** Events the player signed up for, out of those this viewer may see anyway. */
async function eventsOf(viewer: Viewer, userId: string) {
  const mine = await db()
    .from("event_attendees")
    .select("event_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (mine.error) throw new Error(`profile events: ${mine.error.message}`);
  if (!mine.data.length) return [];
  const { data, error } = await db()
    .rpc("read_events", { p_user: viewer.userId, p_staff: viewer.canModerate })
    .select("id, title, starts_at, duration_minutes")
    .in(
      "id",
      mine.data.map((row) => row.event_id),
    )
    .is("cancelled_at", null)
    .order("starts_at", { ascending: false })
    .limit(6);
  if (error) throw new Error(`profile events: ${error.message}`);
  const now = Date.now();
  return (
    data as {
      id: string;
      title: string;
      starts_at: string;
      duration_minutes: number;
    }[]
  ).map((e) => ({
    id: e.id,
    title: e.title,
    startsAt: e.starts_at,
    past: Date.parse(e.starts_at) + e.duration_minutes * 60_000 <= now,
  }));
}

async function projectCount(userId: string) {
  const [own, helped] = await Promise.all([
    db()
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("author_id", userId)
      .neq("status", "cancelled"),
    db()
      .from("project_supporters")
      .select("project_id, projects!inner(status)", {
        count: "exact",
        head: true,
      })
      .eq("user_id", userId)
      .neq("projects.status", "cancelled"),
  ]);
  const failed = own.error ?? helped.error;
  if (failed) throw new Error(`profile projects: ${failed.message}`);
  return (own.count ?? 0) + (helped.count ?? 0);
}

/** A profile exists only for players the catalog shows; everything else is a 404, never a hint. */
export async function getProfile(
  viewer: Viewer,
  nick: string,
): Promise<Profile | null> {
  const userId = await userIdByNick(nick);
  if (!userId) return null;
  const found = await members(rankOf(viewer, userId))
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (found.error) throw new Error(`profile: ${found.error.message}`);
  if (!found.data) return null;
  const row = found.data as Member & {
    bio: string;
    show_stats: boolean;
    show_events: boolean;
    last_seen_at: string | null;
  };
  const [stats, look, awards, events, projects, posts] = await Promise.all([
    row.show_stats ? playerStats(userId) : [],
    safely("look", () => lookOfPlayer(userId), NO_LOOK),
    db()
      .from("game_achievements")
      .select("code, earned_at")
      .eq("user_id", userId)
      .order("earned_at"),
    row.show_events ? eventsOf(viewer, userId) : [],
    projectCount(userId),
    db()
      .from("posts")
      .select("id, body, created_at")
      .eq("author_id", userId)
      .eq("visibility", "public")
      .eq("moderation_status", "approved")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  const failed = awards.error ?? posts.error;
  if (failed) throw new Error(`profile: ${failed.message}`);
  return {
    ...row,
    userId,
    mine: viewer.userId === userId,
    look,
    lastSeenAt: row.last_seen_at,
    stats,
    achievements: awards.data!.flatMap((a) =>
      isAchievement(a.code) ? [{ code: a.code, earnedAt: a.earned_at }] : [],
    ),
    events,
    projects,
    posts: posts.data!.map((p) => ({
      id: p.id as string,
      body: p.body as string,
      createdAt: p.created_at as string,
    })),
  };
}

/* ---------------- settings of the player ---------------- */
export async function getPrivacy(userId: string): Promise<Privacy> {
  const { data, error } = await db()
    .from("privacy_settings")
    .select(
      "bio, about_level, joined_level, guild_level, stats_level, events_level, discoveries_level, map_visibility",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`privacy: ${error.message}`);
  if (!data) return DEFAULT_PRIVACY;
  return {
    bio: data.bio,
    levels: {
      about: data.about_level,
      joined: data.joined_level,
      guild: data.guild_level,
      stats: data.stats_level,
      events: data.events_level,
      discoveries: data.discoveries_level,
    },
    map: data.map_visibility,
  };
}

export async function savePrivacy(userId: string, p: Privacy) {
  const bio = p.bio.trim();
  if (
    bio.length > 300 ||
    !Object.values(p.levels).every(isLevel) ||
    !["all", "guild", "me"].includes(p.map)
  )
    throw new SocialError("privacy_invalid");
  const { error } = await db().from("privacy_settings").upsert({
    user_id: userId,
    bio,
    about_level: p.levels.about,
    joined_level: p.levels.joined,
    guild_level: p.levels.guild,
    stats_level: p.levels.stats,
    events_level: p.levels.events,
    discoveries_level: p.levels.discoveries,
    map_visibility: p.map,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`privacy upsert: ${error.message}`);
}
