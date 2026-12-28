import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { WikiArticle } from "@/components/wiki/wiki-view";
import { isEnabled, requireFlag } from "@/lib/flags";
import { safeBack, withBack } from "@/lib/nav/back";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";
import { WIKI, wikiEntry } from "@/lib/wiki/catalogue";
import { wikiFacts, wikiPlaces } from "@/lib/wiki/facts";
import { nearbyOf } from "@/lib/wiki/nearby";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/wiki/[code]">): Promise<Metadata> {
  return { title: wikiEntry((await params).code)?.name ?? "Энциклопедия" };
}

export default async function WikiArticlePage({
  params,
  searchParams,
}: PageProps<"/wiki/[code]">) {
  await requireFlag("ff_community_wiki");
  const [{ code }, sp, viewer] = await Promise.all([
    params,
    searchParams,
    getViewer(),
  ]);
  const entry = wikiEntry(code);
  if (!entry) notFound();
  const back = safeBack(sp.back, ["/map"]);
  const [facts, places] = await Promise.all([
    safely("wiki facts", () => wikiFacts(viewer, WIKI), null),
    safely("wiki places", () => wikiPlaces(entry.code), []),
  ]);
  const nearby = await safely("wiki nearby", () => nearbyOf(places), []);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <Breadcrumbs
        items={[
          { label: "Энциклопедия", href: "/wiki" },
          { label: entry.name },
        ]}
        back={back ? { href: back, label: "← К карте" } : undefined}
      />
      <WikiArticle
        entry={entry}
        facts={facts}
        places={places}
        nearby={nearby}
        here={withBack(`/wiki/${entry.code}`, back)}
        hasMap={isEnabled("ff_p1c_atlas")}
      />
    </div>
  );
}
