import { LocalTime } from "@/components/social/local-time";
import { Icon } from "@/components/ui/icon";
import { PageHead } from "@/components/ui/page";
import { StatLine } from "@/components/ui/stat-line";
import { Tabs } from "@/components/ui/tabs";
import {
  ACHIEVEMENTS,
  FEAT_CODES,
  inkOf,
  isFeat,
  MARK_CODES,
  type Look,
} from "@/lib/community/achievements";
import type { Holders } from "@/lib/community/looks";
import { formatMetric, METRICS } from "@/lib/community/metrics";
import type { playerProgress, seasonProgress } from "@/lib/community/progress";
import { shortDate } from "@/lib/site/dates";
import { Feats, MarkTag } from "./feats";

export type ProgressViewProps = {
  progress: Pick<
    Awaited<ReturnType<typeof playerProgress>>,
    "metrics" | "awards" | "totals"
  >;
  nick: string | null;
  look: Look;
  holders: Holders;
  seasons: Awaited<ReturnType<typeof seasonProgress>>;
};

type Code = keyof typeof ACHIEVEMENTS;

/** Achievements side by side: the picture of an item, the name, one line. */
export function AchievementList({
  items,
  look,
}: {
  items: { code: Code; at?: string | null }[];
  /** On the own page: the tag of an earned one can be put on. */
  look?: Look;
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
              <b
                className="block font-semibold"
                style={isFeat(code) ? { color: inkOf(code) } : undefined}
              >
                {a.title}
              </b>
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
              {at && look && (
                <span className="mt-2 block">
                  <MarkTag code={code} look={look} />
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Achievements, statistics of the game and the seasons. */
export function ProgressView({
  progress,
  seasons,
  nick,
  look,
  holders,
}: ProgressViewProps) {
  const earned = new Map(progress.awards.map((a) => [a.code, a.earned_at]));
  const marks = MARK_CODES.map((code) => ({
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
            id: "feats",
            label: "Подвиги",
            count: FEAT_CODES.filter((code) => earned.has(code)).length,
            content: (
              <Feats
                nick={nick}
                earned={new Set(earned.keys())}
                totals={progress.totals}
                look={look}
                holders={holders}
              />
            ),
          },
          {
            id: "marks",
            label: "Первые шаги",
            count: marks.filter((a) => a.at).length,
            content: (
              // what is already earned comes first
              <AchievementList
                look={look}
                items={[
                  ...marks.filter((a) => a.at),
                  ...marks.filter((a) => !a.at),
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
