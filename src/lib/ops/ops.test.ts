import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data?: unknown; error: { message: string } | null };
const calls: { name: string; args: Record<string, unknown> }[] = [];
let rpc: (name: string, args: Record<string, unknown>) => Result;
let tables: Record<string, Result>;
const updates: { table: string; values: unknown }[] = [];

vi.mock("@/lib/supabase-admin", () => ({
  db: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      return rpc(name, args);
    },
    from: (table: string) => {
      const chain: Record<string, unknown> = {
        then: (done: (r: Result) => unknown) =>
          Promise.resolve(tables[table] ?? { data: [], error: null }).then(
            done,
          ),
      };
      for (const m of ["select", "eq", "in", "gte", "order", "limit"])
        chain[m] = () => chain;
      chain.update = (values: unknown) => {
        updates.push({ table, values });
        return chain;
      };
      return chain;
    },
  }),
}));
const botMessage = vi.fn(async () => ({ ok: true, status: 200 }));
vi.mock("@/lib/community/bot", () => ({ botMessage }));

const { cleanMessage, reportServerError } = await import("./errors");
const { isCronRequest, runJob } = await import("./jobs");
const { watchHealth } = await import("./alerts");

beforeEach(() => {
  calls.length = 0;
  updates.length = 0;
  tables = {};
  rpc = () => ({ data: null, error: null });
  botMessage.mockClear();
  botMessage.mockResolvedValue({ ok: true, status: 200 });
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "token");
  vi.stubEnv("OPS_ALERT_CHAT_ID", "-100500");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("error log", () => {
  it("removes addresses, ids, numbers and quoted values", () => {
    expect(
      cleanMessage(
        `user pat@example.com 3f2504e0-4f89-41d3-9a0c-0305e82c3301 said "hello" 42 times at https://x.test/invite/abc`,
      ),
    ).toBe("user <email> <id> said <value> <n> times at <url>");
  });

  it("groups equal errors and writes to the administrators only about a new kind", async () => {
    rpc = () => ({ data: true, error: null });
    await reportServerError(new Error("row 1 is missing"), "/social/[id]");
    rpc = () => ({ data: false, error: null });
    await reportServerError(new Error("row 2 is missing"), "/social/[id]");
    expect(calls[0].args.p_fingerprint).toBe(calls[1].args.p_fingerprint);
    expect(botMessage).toHaveBeenCalledTimes(1);
  });

  it("never throws, even without a database", async () => {
    rpc = () => ({ error: { message: "down" } });
    await expect(reportServerError("x", "/")).resolves.toBeUndefined();
  });
});

describe("jobs", () => {
  it("accepts only the exact secret", () => {
    const ask = (authorization?: string) =>
      isCronRequest(
        new Request("http://x", {
          headers: authorization ? { authorization } : {},
        }),
      );
    vi.stubEnv("CRON_SECRET", "");
    expect(ask("Bearer ")).toBe(false);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(ask()).toBe(false);
    expect(ask("Bearer s3cre")).toBe(false);
    expect(ask("Bearer s3creT")).toBe(false);
    expect(ask("Bearer s3cret")).toBe(true);
  });

  it("finishes the other steps when one fails, and records the failure", async () => {
    const result = await runJob("probe", {
      bad: async () => {
        throw new Error("boom");
      },
      good: async () => 7,
    });
    expect(result).toMatchObject({ ok: false, details: { good: 7 } });
    expect(calls).toEqual([
      {
        name: "record_job_run",
        args: { p_job: "probe", p_error: "bad: boom", p_details: { good: 7 } },
      },
    ]);
  });
});

describe("alerts", () => {
  it("sends one message with what broke and what recovered", async () => {
    tables.ops_alerts = { data: [{ key: "bridge:main" }], error: null };
    rpc = (_name, args) => ({
      data: args.p_active ? "raise" : "clear",
      error: null,
    });
    const out = await watchHealth(); // no job has ever run here
    expect(out).toEqual({ problems: 5, raised: 5, cleared: 1 });
    expect(botMessage).toHaveBeenCalledTimes(1);
    const [chat, text] = botMessage.mock.calls[0] as unknown as [
      number,
      string,
    ];
    expect(chat).toBe(-100500);
    expect(text).toContain("Резервная копия");
    expect(text).toContain("Восстановлено: bridge:main");
    expect(updates).toEqual([]);
  });

  it("stays silent when nothing changed and retries an alert that was not delivered", async () => {
    await watchHealth();
    expect(botMessage).not.toHaveBeenCalled();
    rpc = (_name, args) => ({
      data: args.p_active ? "raise" : null,
      error: null,
    });
    botMessage.mockResolvedValue({ ok: false, status: 503 });
    await watchHealth();
    expect(updates).toEqual([
      {
        table: "ops_alerts",
        values: { last_sent_at: "1970-01-01T00:00:00.000Z" },
      },
    ]);
  });
});
