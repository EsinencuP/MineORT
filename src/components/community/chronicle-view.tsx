import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import {
  CHRONICLE_KINDS,
  type ChronicleKind,
  type ChronicleLine,
  type Week,
} from "@/lib/community/chronicle";
import { fullDate, shortDate } from "@/lib/site/dates";
import { weekLine } from "@/lib/site/week";

const CHIP =
  "border-line bg-surface hover:border-brand-500 rounded-btn inline-flex min-h-11 items-center border px-4 text-sm font-medium aria-[current=page]:border-brand-500 aria-[current=page]:bg-well";

const inWeek = (startsAt: string) =>
  `${shortDate(startsAt)} – ${shortDate(new Date(Date.parse(startsAt) + 6.5 * 86_400_000))}`;

/** The history of the world: what players found, built and did together, day by day. */
export function ChronicleView({
  lines,
  next,
  kinds,
  kind,
  weeks,
}: {
  lines: ChronicleLine[];
  /** Where the next page starts, null at the end. */
  next: string | null;
  kinds: ChronicleKind[];
  kind: ChronicleKind | null;
  weeks: Week[];
}) {
  const days = new Map<string, ChronicleLine[]>();
  for (const line of lines) {
    const day = fullDate(line.at);
    days.set(day, [...(days.get(day) ?? []), line]);
  }
  const href = (k: ChronicleKind | null, before?: string) => {
    const q = new URLSearchParams();
    if (k) q.set("kind", k);
    if (before) q.set("before", before);
    return `/social/chronicle${q.size ? `?${q}` : ""}`;
  };
  const told = weeks
    .map((w) => ({ ...w, line: weekLine(w.numbers) }))
    .filter((w) => w.line);
  return (
    <>
      <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
        Хроника мира
      </h1>
      <p className="mt-2 max-w-[62ch]">
        Что нашли, построили и сделали вместе. Записи появляются сами.
      </p>
      <nav aria-label="Что показать" className="my-5 flex flex-wrap gap-2">
        <Link
          href={href(null)}
          aria-current={kind ? undefined : "page"}
          className={CHIP}
        >
          Всё
        </Link>
        {kinds.map((k) => (
          <Link
            key={k}
            href={href(k)}
            aria-current={kind === k ? "page" : undefined}
            className={CHIP}
          >
            {CHRONICLE_KINDS[k].title}
          </Link>
        ))}
      </nav>
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-6">
          {!lines.length && (
            <EmptyState
              title="Здесь пока пусто"
              description="Первая запись появится, когда в мире что-нибудь произойдёт."
            />
          )}
          {[...days].map(([day, list]) => (
            <section key={day} aria-label={day}>
              <h2 className="text-ink-muted mb-2 text-sm font-semibold">
                {day}
              </h2>
              <ul className="border-line bg-surface divide-line rounded-card divide-y border">
                {list.map((l) => (
                  <li key={`${l.kind}:${l.href}`}>
                    <Link
                      href={l.href}
                      className="hover:bg-well flex min-h-14 items-center gap-3 px-4 py-2.5"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/map/ui/markers/${CHRONICLE_KINDS[l.kind].icon}.png`}
                        alt=""
                        width={28}
                        height={28}
                        className="pixelated shrink-0"
                      />
                      <span className="min-w-0">
                        <b className="block font-semibold break-words">
                          {l.title}
                        </b>
                        <span className="text-ink-muted block text-sm break-words">
                          {CHRONICLE_KINDS[l.kind].note}
                          {l.who && `, ${l.who}`}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {next && (
            <ButtonLink
              href={href(kind, next)}
              variant="secondary"
              className="self-start"
            >
              Раньше
            </ButtonLink>
          )}
        </div>
        {told.length > 0 && (
          <Card className="flex flex-col gap-4 max-lg:order-first sm:p-5">
            <h2 className="text-lg">Итоги недели</h2>
            {told.map((w, i) => (
              <div key={w.startsAt} className={i ? "max-lg:hidden" : undefined}>
                <p className="text-ink-muted text-sm">{inWeek(w.startsAt)}</p>
                <p>{w.line}</p>
              </div>
            ))}
          </Card>
        )}
      </div>
    </>
  );
}
