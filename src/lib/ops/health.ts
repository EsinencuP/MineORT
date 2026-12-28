import "server-only";
import { db } from "@/lib/supabase-admin";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** How long each job may stay silent. `critical` jobs turn the public health check red. */
export const JOBS = {
  db_minute: {
    title: "Ежеминутная задача базы",
    maxAge: 10 * MINUTE,
    critical: true,
  },
  site_minute: {
    title: "Ежеминутная задача сайта",
    maxAge: 10 * MINUTE,
    critical: true,
  },
  db_daily: {
    title: "Ежедневная очистка базы",
    maxAge: 30 * HOUR,
    critical: false,
  },
  site_daily: {
    title: "Ежедневная очистка файлов",
    maxAge: 30 * HOUR,
    critical: false,
  },
  backup: { title: "Резервная копия", maxAge: 36 * HOUR, critical: false },
} as const;
export type JobName = keyof typeof JOBS;

export type JobRow = {
  job: string;
  last_run_at: string;
  last_ok_at: string | null;
  last_error: string | null;
  details: Record<string, unknown>;
};
export type ServerRow = {
  name: string;
  status: string;
  last_heartbeat_at: string | null;
  suspicious_snapshot_at: string | null;
  whitelist_enabled: boolean | null;
};
export type HealthState = {
  jobs: JobRow[];
  servers: ServerRow[];
  /** Creation time of the oldest command that no server has taken yet. */
  oldestQueued: string | null;
  /** Commands of the last day that were given up. */
  failedCommands: number;
};
export type Problem = { key: string; text: string; critical: boolean };

const BRIDGE_SILENT = 5 * MINUTE;
const QUEUE_STUCK = 30 * MINUTE;

/** Pure: the same rules serve the public check, the admin page and the alerts. */
export function findProblems(state: HealthState, now = Date.now()): Problem[] {
  const out: Problem[] = [];
  const byName = new Map(state.jobs.map((j) => [j.job, j]));
  for (const [name, rule] of Object.entries(JOBS)) {
    const row = byName.get(name);
    if (!row?.last_ok_at) {
      out.push({
        key: `job:${name}`,
        text: `${rule.title}: ещё ни разу не выполнилась успешно`,
        critical: rule.critical,
      });
    } else if (now - Date.parse(row.last_ok_at) > rule.maxAge) {
      out.push({
        key: `job:${name}`,
        text: `${rule.title}: нет успешного запуска с ${new Date(row.last_ok_at).toISOString().slice(0, 16).replace("T", " ")} UTC`,
        critical: rule.critical,
      });
    }
  }
  // A server that never reported in is not connected yet, and a paused one is silent on purpose.
  const live = state.servers.filter(
    (s) => s.status !== "paused" && s.last_heartbeat_at,
  );
  for (const s of live)
    if (now - Date.parse(s.last_heartbeat_at!) > BRIDGE_SILENT)
      out.push({
        key: `bridge:${s.name}`,
        text: `Игровой сервер «${s.name}» не выходит на связь`,
        critical: false,
      });
  for (const s of live) {
    if (s.whitelist_enabled === false)
      out.push({
        key: `whitelist-off:${s.name}`,
        text: `На сервере «${s.name}» выключен whitelist: войти может кто угодно`,
        critical: false,
      });
    if (s.suspicious_snapshot_at)
      out.push({
        key: `whitelist-empty:${s.name}`,
        text: `Сервер «${s.name}» прислал пустой whitelist, изменения остановлены`,
        critical: false,
      });
  }
  if (state.failedCommands > 0)
    out.push({
      key: "commands-failed",
      text: `Невыполненных команд для игрового сервера за сутки: ${state.failedCommands}`,
      critical: false,
    });
  if (
    live.length &&
    state.oldestQueued &&
    now - Date.parse(state.oldestQueued) > QUEUE_STUCK
  )
    out.push({
      key: "queue",
      text: "Команды для игрового сервера ждут больше 30 минут",
      critical: false,
    });
  return out;
}

export async function readHealth(): Promise<HealthState> {
  const [jobs, servers, queue, failed] = await Promise.all([
    db()
      .from("job_runs")
      .select("job, last_run_at, last_ok_at, last_error, details"),
    db()
      .from("bridge_servers")
      .select(
        "name, status, last_heartbeat_at, suspicious_snapshot_at, whitelist_enabled",
      ),
    db()
      .from("server_actions")
      .select("created_at")
      .in("status", ["queued", "leased", "failed_retryable"])
      .order("created_at")
      .limit(1),
    db()
      .from("server_actions")
      .select("id", { count: "exact", head: true })
      .in("status", ["failed", "expired"])
      .gte("finished_at", new Date(Date.now() - 24 * HOUR).toISOString()),
  ]);
  const error = jobs.error ?? servers.error ?? queue.error ?? failed.error;
  if (error) throw new Error(`health: ${error.message}`);
  return {
    jobs: jobs.data as JobRow[],
    servers: servers.data as ServerRow[],
    oldestQueued: (queue.data?.[0]?.created_at as string | undefined) ?? null,
    failedCommands: failed.count ?? 0,
  };
}
