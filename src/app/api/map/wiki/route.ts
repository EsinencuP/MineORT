import type { NextRequest } from "next/server";
import { isEnabled } from "@/lib/flags";
import { getViewer } from "@/lib/social/viewer";
import { WIKI, wikiEntry } from "@/lib/wiki/catalogue";
import { wikiFacts, wikiPlaces } from "@/lib/wiki/facts";
import { WIKI_TEXTS } from "@/lib/wiki/texts";
import { answer, fail, guard } from "../markers/respond";

export const dynamic = "force-dynamic";

/**
 * The encyclopedia inside the map. Without `code`: what the server knows about every article, by
 * code. With it: the text of one article and the markers that belong to it.
 */
export async function GET(req: NextRequest) {
  const off = guard(req, false);
  if (off) return off;
  if (!isEnabled("ff_community_wiki"))
    return new Response(null, { status: 404 });
  const code = req.nextUrl.searchParams.get("code");
  if (code === null)
    return answer(async () => ({
      facts: Object.fromEntries(await wikiFacts(await getViewer(), WIKI)),
    }));
  const entry = wikiEntry(code);
  if (!entry) return fail("marker_not_found");
  return answer(async () => ({
    ...WIKI_TEXTS[entry.code],
    places: (await wikiPlaces(entry.code)).map(({ id, name }) => ({
      id,
      name,
    })),
  }));
}
