import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase-admin", () => ({ db: vi.fn() }));
import { JOBS, findProblems, type HealthState } from "./health";

const now = Date.parse("2026-12-28T12:00:00Z");
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const server = (
  name: string,
  status: string,
  last_heartbeat_at: string | null,
  more: Partial<HealthState["servers"][number]> = {},
) => ({
  name,
  status,
  last_heartbeat_at,
  suspicious_snapshot_at: null,
  whitelist_enabled: true,
  ...more,
});
const healthy = (): HealthState => ({
  jobs: Object.keys(JOBS).map((job) => ({
    job,
    last_run_at: ago(1),
    last_ok_at: ago(1),
    last_error: null,
    details: {},
  })),
  servers: [server("main", "online", ago(1))],
  oldestQueued: null,
  failedCommands: 0,
});
const keys = (s: HealthState) => findProblems(s, now).map((p) => p.key);

describe("health rules", () => {
  it("finds nothing wrong with fresh jobs and a live server", () => {
    expect(keys(healthy())).toEqual([]);
  });

  it("notices a stopped per-minute job after ten minutes and calls it critical", () => {
    const s = healthy();
    s.jobs[0].last_ok_at = ago(9);
    expect(keys(s)).toEqual([]);
    s.jobs[0].last_ok_at = ago(11);
    expect(findProblems(s, now)).toMatchObject([
      { key: "job:db_minute", critical: true },
    ]);
  });

  it("counts a job that runs but always fails as stopped", () => {
    const s = healthy();
    s.jobs[1] = { ...s.jobs[1], last_ok_at: null, last_error: "boom" };
    expect(keys(s)).toEqual(["job:site_minute"]);
  });

  it("reports a job that has never run", () => {
    const s = healthy();
    s.jobs = s.jobs.filter((j) => j.job !== "backup");
    expect(findProblems(s, now)).toMatchObject([
      { key: "job:backup", critical: false },
    ]);
  });

  it("reports a silent game server, but not a paused or a never connected one", () => {
    const s = healthy();
    s.servers = [
      server("main", "online", ago(6)),
      server("paused", "paused", ago(600)),
      server("new", "offline", null),
    ];
    expect(keys(s)).toEqual(["bridge:main"]);
  });

  it("reports an open server, a stopped comparison and given up commands", () => {
    const s = healthy();
    s.servers = [
      server("main", "online", ago(1), {
        whitelist_enabled: false,
        suspicious_snapshot_at: ago(3),
      }),
      server("old plugin", "online", ago(1), { whitelist_enabled: null }),
    ];
    s.failedCommands = 2;
    expect(keys(s)).toEqual([
      "whitelist-off:main",
      "whitelist-empty:main",
      "commands-failed",
    ]);
  });

  it("reports a stuck queue only when there is a server to take it", () => {
    const s = healthy();
    s.oldestQueued = ago(31);
    expect(keys(s)).toEqual(["queue"]);
    s.servers = [];
    expect(keys(s)).toEqual([]);
  });
});
