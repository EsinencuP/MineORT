import { LocalTime } from "@/components/social/local-time";
import { Icon } from "@/components/ui/icon";
import { PageHead } from "@/components/ui/page";
import { StatLine } from "@/components/ui/stat-line";
import { Tabs } from "@/components/ui/tabs";
import { ACHIEVEMENTS } from "@/lib/community/achievements";
import { formatMetric, METRICS } from "@/lib/community/metrics";
import type { playerProgress, seasonProgress } from "@/lib/community/progress";
import { shortDate } from "@/lib/site/dates";

export type ProgressViewProps = {
  progress: Pick<
    Awaited<ReturnType<typeof playerProgress>>,
    "metrics" | "awards"
  >;
  seasons: Awaited<ReturnType<typeof seasonProgress>>;
};

type Code = keyof typeof ACHIEVEMENTS;

/** Achievements side by side: the picture of an item, the name, one line. */
export function AchievementList({
  items,
}: {
  items: { code: Code; at?: string | null }[];
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ code, at }) => {
        const a = ACHIEVEMENTS[code];
        return (
          <li
            key={code}
            className={`rounded-card flex items-center gap-3 border p-3 ${at ? "border-line bg-surface" : "border-line border-dashed"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/map/ui/markers/${a.icon}.png`}
              alt=""
              width={48}
              height={48}
              className={`pixelated shrink-0 ${at ? "" : "opacity-50 grayscale"}`}
            />
            <span className="min-w-0">
              <b className="block font-semibold">{a.title}</b>
              <span className="text-ink-muted block text-sm">
                {at ? (
                  <span className="text-ok inline-flex items-center gap-1">
                    <Icon name="check" size={16} />
                    <LocalTime iso={at} short />
                  </span>
                ) : (
                  a.rule
                )}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Achievements, statistics of the game and the seasons. */
export function ProgressView({ progress, seasons }: ProgressViewProps) {
  const earned = new Map(progress.awards.map((a) => [a.code, a.earned_at]));
  const all = (Object.keys(ACHIEVEMENTS) as Code[]).map((code) => ({
    code,
    at: earned.get(code),
  }));
  return (
    <>
      <PageHead title="Достижения" />
      <Tabs
        label="Достижения и статистика"
        tabs={[
          {
            id: "awards",
            label: "Достижения",
            count: earned.size,
            content: (
              // what is already earned comes first
              <AchievementList
                items={[
                  ...all.filter((a) => a.at),
                  ...all.filter((a) => !a.at),
                ]}
              />
            ),
          },
          {
            id: "stats",
            label: "Статистика",
            content: progress.metrics.length ? (
              <StatLine
                items={progress.metrics.map((m) => ({
                  label: m.label,
                  value: m.text,
                }))}
              />
            ) : (
              <p className="text-ink-muted">
                Статистика появится после первой игры на сервере.
              </p>
            ),
          },
          ...(seasons.length > 0
            ? [
                {
                  id: "seasons",
                  label: "Сезоны",
                  content: (
                    <div className="flex flex-col gap-6">
                      {seasons.map((s) => (
                        <section key={s.id}>
                          <h2>{s.name}</h2>
                          <p className="text-ink-muted">
                            {shortDate(s.startsOn)} – {shortDate(s.endsOn)}
                          </p>
                          <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                            {s.metrics.map((metric) => (
                              <div key={metric}>
                                <h3 className="text-base">
                                  {METRICS[metric] ?? metric}
                                </h3>
                                <ol className="ml-5 list-decimal">
                                  {s.ranks
                                    .filter((row) => row.metric === metric)
                                    .map((row) => (
                                      <li key={row.user_id}>
                                        {row.name}{" "}
                                        <span className="text-ink-muted">
                                          {formatMetric(metric, row.value)}
                                        </span>
                                      </li>
                                    ))}
                                </ol>
                              </div>
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
    </>
  );
}
