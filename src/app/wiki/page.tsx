import type { Metadata } from "next";
import { Page } from "@/components/ui/page";
import { WikiIndex } from "@/components/wiki/wiki-view";
import { requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";
import { WIKI } from "@/lib/wiki/catalogue";
import { wikiFacts } from "@/lib/wiki/facts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Энциклопедия" };

export default async function WikiPage({ searchParams }: PageProps<"/wiki">) {
  await requireFlag("ff_community_wiki");
  const [viewer, { q }] = await Promise.all([getViewer(), searchParams]);
  const facts = await safely("wiki", () => wikiFacts(viewer, WIKI), null);
  return (
    <Page>
      <WikiIndex
        facts={facts}
        q={typeof q === "string" ? q.slice(0, 40) : undefined}
      />
    </Page>
  );
}
