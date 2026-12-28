import { beforeEach, describe, expect, it, vi } from "vitest";
import { followUp } from "./follow-up";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase-admin", () => ({ db: () => ({ rpc }) }));

describe("queue work after a saved decision", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ error: null });
  });

  it("reports success without an audit entry", async () => {
    await expect(followUp("a", "u", "grant", async () => 1)).resolves.toBe(
      true,
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("tells the caller and the audit log about a failure", async () => {
    const work = () => Promise.reject(new Error("queue is down"));
    await expect(followUp("a", "u", "revoke", work)).resolves.toBe(false);
    expect(rpc).toHaveBeenCalledWith("write_audit", {
      p_actor: "a",
      p_action: "bridge.queue_failed",
      p_details: { user_id: "u", step: "revoke", reason: "queue is down" },
    });
  });

  it("does not throw when the audit log is unreachable too", async () => {
    rpc.mockResolvedValue({ error: { message: "database is down" } });
    const work = () => Promise.reject(new Error("queue is down"));
    await expect(followUp("a", "u", "grant", work)).resolves.toBe(false);
  });
});
