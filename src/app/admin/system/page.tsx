import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/guards";
import { JOBS, findProblems, readHealth, type JobName } from "@/lib/ops/health";
import { listAppErrors } from "@/lib/ops/errors";
import { DeliveryReport } from "@/components/admin/delivery-report";
import { deliveryReport } from "@/lib/community/notifications";
import { safely } from "@/lib/safe";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";

export const metadata: Metadata = { title: "Состояние" };
export const dynamic = "force-dynamic";

const when = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("ru-RU", { timeZone: "UTC" }) + " UTC"
    : "никогда";

export default async function SystemPage() {
  await requireStaff(["admin"]);
  const [state, errors, deliveries] = await Promise.all([
    readHealth(),
    listAppErrors(),
    safely("delivery report", deliveryReport, []),
  ]);
  const problems = findProblems(state);
  const byName = new Map(state.jobs.map((j) => [j.job, j]));
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Состояние</h1>
      <section aria-labelledby="problems" className="mb-8">
        <h2 id="problems" className="mb-3 text-xl font-semibold">
          Требует внимания
        </h2>
        {problems.length === 0 ? (
          <EmptyState title="Всё работает" />
        ) : (
          <ul className="flex flex-col gap-2">
            {problems.map((p) => (
              <li key={p.key}>
                <StatusBadge tone={p.critical ? "danger" : "warn"}>
                  {p.text}
                </StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="jobs" className="mb-8">
        <h2 id="jobs" className="mb-3 text-xl font-semibold">
          Фоновые задачи
        </h2>
        <ul className="flex flex-col gap-3">
          {(Object.keys(JOBS) as JobName[]).map((name) => {
            const row = byName.get(name);
            const bad = problems.some((p) => p.key === `job:${name}`);
            return (
              <li key={name}>
                <Card className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="font-semibold">{JOBS[name].title}</h3>
                    <StatusBadge
                      tone={bad ? "warn" : row?.last_error ? "warn" : "ok"}
                    >
                      {bad
                        ? "Нет свежего запуска"
                        : row?.last_error
                          ? "Последний запуск с ошибкой"
                          : "Работает"}
                    </StatusBadge>
                  </div>
                  <p className="text-ink-muted text-sm">
                    Последний успех: {when(row?.last_ok_at)}
                  </p>
                  {row?.last_error && (
                    <p className="text-sm break-words">
                      Ошибка: {row.last_error}
                    </p>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="deliveries" className="mb-8">
        <h2 id="deliveries" className="mb-3 text-xl font-semibold">
          Уведомления за 7 дней
        </h2>
        <DeliveryReport rows={deliveries} />
      </section>

      <section aria-labelledby="errors">
        <h2 id="errors" className="mb-3 text-xl font-semibold">
          Ошибки сайта за 30 дней
        </h2>
        {errors.length === 0 ? (
          <EmptyState title="Ошибок не было" />
        ) : (
          <ul className="flex flex-col gap-3">
            {errors.map((e) => (
              <li key={e.fingerprint}>
                <Card className="flex flex-col gap-1">
                  <p className="font-mono text-sm break-words">{e.message}</p>
                  <p className="text-ink-muted text-sm break-words">
                    {e.route} · повторов: {e.count} · последний раз:{" "}
                    {when(e.last_seen_at)}
                    {e.digest ? ` · код ${e.digest}` : ""}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
