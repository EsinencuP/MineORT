import { Figure } from "@/components/players/figure";
import { PlayerName } from "@/components/players/player-name";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import type { GameRecord } from "@/lib/community/records";

/** Who is the best in what: the first with the figure, two more in lines below. */
export function RecordsView({
  records,
  closed,
}: {
  records: GameRecord[];
  /** The viewer is a player who has not opened their statistics. */
  closed: boolean;
}) {
  const settings = closed && (
    <ButtonLink href="/dashboard/privacy" variant="secondary">
      Показать мою статистику
    </ButtonLink>
  );
  if (!records.length)
    return (
      <EmptyState
        title="Рекордов пока нет"
        description="Здесь только игроки, которые открыли свою статистику."
        action={settings || undefined}
      />
    );
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {records.map(({ metric, label, best: [first, ...rest] }) => (
          <Card key={metric} className="flex flex-col gap-3" as="li">
            <h2 className="text-lg">{label}</h2>
            <div className="flex items-center gap-4">
              <Figure nick={first.nick} worn={first.look.worn} width={72} />
              <div className="min-w-0">
                <p className="text-2xl font-semibold tabular-nums">
                  {first.text}
                </p>
                <PlayerName
                  name={first.nick}
                  look={first.look}
                  href={`/players/${first.nick}`}
                  className="font-semibold"
                />
              </div>
            </div>
            {rest.length > 0 && (
              <ol start={2} className="border-line border-t pt-2">
                {rest.map((r, n) => (
                  <li
                    key={r.nick}
                    className="flex min-h-9 items-center justify-between gap-3"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="text-ink-muted tabular-nums">
                        {n + 2}
                      </span>
                      <PlayerName
                        name={r.nick}
                        look={{ title: null, color: r.look.color }}
                        href={`/players/${r.nick}`}
                      />
                    </span>
                    <span className="tabular-nums">{r.text}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-ink-muted">
          Здесь только игроки, которые открыли свою статистику.
        </p>
        {settings}
      </div>
    </>
  );
}
