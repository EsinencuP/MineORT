import type { Metadata } from "next";
import Link from "next/link";
import { requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";
import { plural } from "@/lib/site/plural";
import { WIKI, WIKI_GROUPS, wikiKind } from "@/lib/wiki/catalogue";
import { wikiFacts } from "@/lib/wiki/facts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Энциклопедия мира" };

export default async function WikiPage() {
  await requireFlag("ff_community_wiki");
  const viewer = await getViewer();
  const facts = await safely("wiki", () => wikiFacts(viewer, WIKI), null);
  const found = (kind: string) => {
    const all = WIKI.filter((e) => wikiKind(e) === kind);
    return `${all.filter((e) => facts?.has(e.code)).length} из ${all.length}`;
  };
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
        Энциклопедия мира
      </h1>
      <p className="mt-2 max-w-[62ch]">
        Биомы и строения: чем они интересны и что там взять.
        {facts &&
          facts.size > 0 &&
          ` На сервере открыто биомов: ${found("biome")}, строений: ${found("structure")}.`}
      </p>
      {Object.entries(WIKI_GROUPS).map(([group, title]) => (
        <section key={group} aria-labelledby={group} className="mt-7">
          <h2 id={group} className="mb-3 text-xl">
            {title}
          </h2>
          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {WIKI.filter((e) => e.group === group).map((e) => {
              const f = facts?.get(e.code);
              return (
                <li key={e.code}>
                  <Link
                    href={`/wiki/${e.code}`}
                    className="border-line bg-surface hover:border-brand-500 rounded-btn flex h-full items-center gap-3 border p-3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/map/ui/markers/${e.icon}.png`}
                      alt=""
                      width={32}
                      height={32}
                      className="pixelated shrink-0"
                    />
                    <span className="min-w-0">
                      <b className="block font-semibold break-words">
                        {e.name}
                      </b>
                      {facts && facts.size > 0 && (
                        <span className="text-ink-muted block text-sm">
                          {!f
                            ? "ещё не найдено"
                            : f.mineAt
                              ? "✓ вы здесь были"
                              : plural(
                                  f.visitors,
                                  "игрок побывал",
                                  "игрока побывали",
                                  "игроков побывали",
                                )}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
