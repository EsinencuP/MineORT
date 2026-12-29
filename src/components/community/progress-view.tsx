import { LocalTime } from "@/components/social/local-time";
import { PageTitle } from "@/components/ui/page";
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

/** Achievements, statistics of the game and the seasons. */
export function ProgressView({ progress, seasons }: ProgressViewProps) {
  const earned = new Map(progress.awards.map((a) => [a.code, a.earned_at]));
  return (
    <>
      <PageTitle>Достижения</PageTitle>
      <p className="mt-2 max-w-[62ch]">
        Титул за достижение можно носить в профиле. Выбирается он на странице
        «Кто что видит».
      </p>
      <ul className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(ACHIEVEMENTS).map(([code, a]) => {
          const at = earned.get(code);
          return (
            <li
              key={code}
              className="border-line bg-surface rounded-btn flex items-center gap-3 border p-3"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/map/ui/markers/${a.icon}.png`}
                alt=""
                width={36}
                height={36}
                className={`pixelated shrink-0 ${at ? "" : "opacity-40 grayscale"}`}
              />
              <span className="min-w-0">
                <b className="block font-semibold">{a.title}</b>
                <span className="text-ink-muted block text-sm">
                  {at ? (
                    <>
                      ✓ Получено <LocalTime iso={at} short />, титул «{a.wear}»
                    </>
                  ) : (
                    a.rule
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ul>

      <section aria-labelledby="stats" className="mt-8">
        <h2 id="stats" className="mb-3 text-xl">
          Игровая статистика
        </h2>
        {progress.metrics.length ? (
          <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {progress.metrics.map((m) => (
              <div
                key={m.metric}
                className="border-line bg-surface rounded-btn flex flex-col border px-4 py-3"
              >
                <dt className="text-ink-muted order-1 text-sm break-words">
                  {m.label}
                </dt>
                <dd className="text-lg font-semibold">{m.text}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-ink-muted">
            Здесь появятся результаты первой игровой сессии.
          </p>
        )}
      </section>

      {seasons.length > 0 && (
        <section aria-labelledby="seasons" className="mt-8">
          <h2 id="seasons" className="mb-3 text-xl">
            Сезоны
          </h2>
          <div className="flex flex-col gap-6">
            {seasons.map((s) => (
              <section key={s.id}>
                <h3 className="text-lg">{s.name}</h3>
                <p className="text-ink-muted text-sm">
                  {shortDate(s.startsOn)} – {shortDate(s.endsOn)}
                </p>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {s.metrics.map((metric) => (
                    <div
                      key={metric}
                      className="border-line bg-surface rounded-btn border px-4 py-3"
                    >
                      <h4 className="text-ink-muted text-sm">
                        {METRICS[metric] ?? metric}
                      </h4>
                      <ol className="ml-5 list-decimal">
                        {s.ranks
                          .filter((row) => row.metric === metric)
                          .map((row) => (
                            <li key={row.user_id}>
                              {row.name} · {formatMetric(metric, row.value)}
                            </li>
                          ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
