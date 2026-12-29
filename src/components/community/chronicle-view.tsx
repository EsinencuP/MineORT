import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHead } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import {
  CHRONICLE_KINDS,
  type ChronicleKind,
  type ChronicleLine,
  type Week,
} from "@/lib/community/chronicle";
import { fullDate, shortDate } from "@/lib/site/dates";
import { weekLine } from "@/lib/site/week";
import { ChronicleLines } from "./chronicle-lines";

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
      <PageHead title="Хроника мира" />
      <TabLinks
        label="Что показать"
        className="mb-5"
        items={[
          { label: "Всё", href: href(null), current: !kind },
          ...kinds.map((k) => ({
            label: CHRONICLE_KINDS[k].title,
            href: href(k),
            current: kind === k,
          })),
        ]}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {!lines.length && (
            <EmptyState
              title="Здесь пока пусто"
              description="Первая запись появится, когда в мире что-нибудь произойдёт."
            />
          )}
          {[...days].map(([day, list]) => (
            <section key={day} aria-label={day}>
              <h2 className="mb-2 text-base">{day}</h2>
              <ChronicleLines lines={list} />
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
            <h2>Итоги недели</h2>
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
