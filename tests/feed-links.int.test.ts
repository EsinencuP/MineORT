import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { upsertTelegramUser } from "@/lib/auth/store";
import { playersNamed } from "@/lib/community/profile";
import { createProject } from "@/lib/projects/store";
import { linkCard } from "@/lib/social/linked";
import {
  createPost,
  listFeed,
  popularTags,
  postsAbout,
  type NewPost,
} from "@/lib/social/store";
import { GUEST, type Viewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";

const enabled =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY;

const users: string[] = [];
async function player(): Promise<{ viewer: Viewer; nick: string }> {
  const { userId } = await upsertTelegramUser({
    telegramId: String(7_000_000_000 + randomInt(1_000_000_000)),
    username: null,
    name: "fl",
  });
  users.push(userId);
  const nick = "F_" + randomUUID().replace(/-/g, "").slice(0, 9);
  await db().from("minecraft_identities").insert({
    user_id: userId,
    nickname: nick,
    binding_status: "confirmed",
    game_identity: "confirmed",
  });
  await db().from("access_memberships").insert({
    user_id: userId,
    status: "approved",
    decided_at: new Date().toISOString(),
  });
  return {
    viewer: { userId, cls: "member", canPublish: true, canModerate: false },
    nick,
  };
}
const draft = (body: string, over: Partial<NewPost> = {}): NewPost => ({
  body,
  kind: "post",
  visibility: "public",
  pinned: false,
  incomingPaths: [],
  galleryMediaIds: [],
  ...over,
});
const notices = async (userId: string) =>
  (
    await db()
      .from("community_notifications")
      .select("kind, target_type, target_id")
      .eq("user_id", userId)
  ).data;

describe.skipIf(!enabled)("the feed leads to the rest of the site", () => {
  const tag = "тег" + randomUUID().replace(/-/g, "").slice(0, 8);
  let author: Awaited<ReturnType<typeof player>>;
  let friend: Awaited<ReturnType<typeof player>>;
  let projectId = "";
  let postId = "";

  beforeAll(async () => {
    [author, friend] = await Promise.all([player(), player()]);
    projectId = await createProject(author.viewer, {
      title: "Ледяная дорога",
      description: "",
      place: "",
      dimension: "overworld",
      x: null,
      y: null,
      z: null,
      coverMediaId: null,
      maxSupporters: null,
      needs: [],
    });
    postId = await createPost(
      author.viewer,
      draft(
        `Дорога с @${friend.nick.toUpperCase()} готова, #${tag}. И я, @${author.nick}.`,
        { linked: { type: "project", id: projectId } },
      ),
    );
    await createPost(author.viewer, draft(`Другое: #${tag}_2`));
  });
  afterAll(async () => {
    await db().from("community_notifications").delete().in("user_id", users);
    await db().from("posts").delete().in("author_id", users);
    await db().from("projects").delete().in("author_id", users);
    await db().from("access_memberships").delete().in("user_id", users);
    await db().from("minecraft_identities").delete().in("user_id", users);
  });

  it("shows a post on the page of its project, and the project in the post", async () => {
    const about = { type: "project" as const, id: projectId };
    const posts = await postsAbout(friend.viewer, about);
    expect(posts.map((p) => p.id)).toEqual([postId]);
    expect(posts[0].linked).toEqual(about);
    expect(await linkCard(friend.viewer, about)).toMatchObject({
      href: `/social/projects/${projectId}`,
      title: "Ледяная дорога",
    });
    // posts of players are not for guests, wherever they are shown
    expect(await postsAbout(GUEST, about)).toEqual([]);
  });

  it("finds exactly the posts with a tag", async () => {
    const { posts } = await listFeed(friend.viewer, "all", 0, tag);
    expect(posts.map((p) => p.id)).toEqual([postId]);
    expect(await popularTags(friend.viewer, 100)).toContainEqual({
      tag,
      posts: 1,
    });
  });

  it("tells a marked player once and leaves the author alone", async () => {
    expect(await notices(friend.viewer.userId!)).toEqual([
      { kind: "comment_reply", target_type: "post", target_id: postId },
    ]);
    expect(await notices(author.viewer.userId!)).toEqual([]);
  });

  it("opens a profile whatever the case of the name", async () => {
    const found = await playersNamed(friend.viewer, [
      author.nick.toUpperCase(),
      "nobody_here_1",
      "a,b",
    ]);
    expect([...found]).toEqual([[author.nick.toLowerCase(), author.nick]]);
  });
});
