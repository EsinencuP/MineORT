import type { Metadata } from "next";
import { WikiIndex } from "@/components/wiki/wiki-view";
import { requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";
import { WIKI } from "@/lib/wiki/catalogue";
import { wikiFacts } from "@/lib/wiki/facts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Энциклопедия мира" };

export default async function WikiPage() {
  await requireFlag("ff_community_wiki");
  const viewer = await getViewer();
  const facts = await safely("wiki", () => wikiFacts(viewer, WIKI), null);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <WikiIndex facts={facts} />
    </div>
  );
}
