import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { ProfileView } from "@/components/players/profile-view";
import { FollowControl } from "@/components/social/thread-controls";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Page } from "@/components/ui/page";
import { discussionsEnabled, isFollowing } from "@/lib/community/discussions";
import { getProfile } from "@/lib/community/profile";
import { smsEnabled } from "@/lib/community/sms";
import { isEnabled, requireFlag } from "@/lib/flags";
import { safeBack, withBack } from "@/lib/nav/back";
import { safely } from "@/lib/safe";
import { fullDate } from "@/lib/site/dates";
import { buildsEnabled, buildTile, listBuilds } from "@/lib/social/builds";
import { listPublicGallery } from "@/lib/social/gallery";
import { getViewer } from "@/lib/social/viewer";
import { discoveriesOf } from "@/lib/discoveries/store";

export const dynamic = "force-dynamic";

// The metadata and the page need the same profile: read it once per request.
const load = cache(async (nick: string) => getProfile(await getViewer(), nick));

export async function generateMetadata({
  params,
}: PageProps<"/players/[nick]">): Promise<Metadata> {
  const { nick } = await params;
  return { title: nick };
}

export default async function PlayerPage({
  params,
  searchParams,
}: PageProps<"/players/[nick]">) {
  await requireFlag("ff_p1a");
  const [{ nick }, sp, viewer] = await Promise.all([
    params,
    searchParams,
    getViewer(),
  ]);
  const listBack = safeBack(sp.back, ["/players"]);
  const profile = await load(nick);
  if (!profile) notFound(); // candidates, rejected, suspended and unknown nicks look the same
  const canFollow =
    discussionsEnabled() &&
    !profile.mine &&
    viewer.userId &&
    viewer.cls !== "restricted";
  const canWrite = smsEnabled() && !profile.mine && viewer.canPublish;
  const [builds, shots, following, discoveries] = await Promise.all([
    buildsEnabled()
      ? safely(
          "profile builds",
          () => listBuilds({ author: profile.nickname }, 6),
          null,
        )
      : null,
    safely(
      "profile gallery",
      () => listPublicGallery({ author: profile.nickname }, 6),
      null,
    ),
    canFollow ? isFollowing(viewer.userId!, "author", profile.userId) : false,
    profile.show_discoveries && isEnabled("ff_community_progress")
      ? safely("profile discoveries", () => discoveriesOf(profile.userId), null)
      : null,
  ]);

  return (
    <Page
      up={{ label: "Игроки", href: "/players" }}
      from={listBack ? { href: listBack, label: "К списку" } : undefined}
      feedback={sp}
    >
      <ProfileView
        profile={profile}
        discoveries={discoveries}
        works={(builds?.builds ?? []).map((b) =>
          buildTile(b, profile.nickname),
        )}
        shots={(shots?.items ?? []).map((g) => ({
          id: g.id,
          href: `/social/gallery/${g.id}`,
          image: `/api/media/${g.id}?size=thumb`,
          title: g.caption || "Скриншот",
          note: fullDate(g.createdAt),
        }))}
        actions={
          <>
            {canWrite && (
              <ButtonLink href={`/dashboard/messages?with=${profile.nickname}`}>
                <Icon name="mail" />
                Написать
              </ButtonLink>
            )}
            {canFollow && (
              <FollowControl
                type="author"
                id={profile.userId}
                following={following}
                back={withBack(`/players/${profile.nickname}`, listBack)}
              />
            )}
          </>
        }
      />
    </Page>
  );
}
