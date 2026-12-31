// The live side of the common chat: a private Realtime channel, and plain questions to the site while
// the channel is not there. Plain TypeScript: the view starts and stops it.

import {
  CHAT_TOPIC,
  mergeChat,
  type ChatMessage,
} from "@/lib/community/chat-rules";

/** Without the channel. */
const ASK_MS = 5_000;
/** A token lasts ten minutes. */
const TOKEN_MS = 8 * 60_000;

type Client = {
  realtime: { setAuth: (token: string) => Promise<void> };
};

export class ChatFeed {
  private stopped = false;
  private live = false;
  private asking = false;
  private client: Client | null = null;
  private cleanup: (() => void)[] = [];

  constructor(
    private messages: ChatMessage[],
    private readonly show: (messages: ChatMessage[]) => void,
    private readonly lost: (lost: boolean) => void,
  ) {}

  start() {
    const ask = setInterval(() => {
      if (!this.live && !document.hidden) void this.ask();
    }, ASK_MS);
    const renew = setInterval(() => void this.connect(), TOKEN_MS);
    // a phone that was in a pocket has missed something
    const back = () => {
      if (!document.hidden) void this.ask();
    };
    document.addEventListener("visibilitychange", back);
    this.cleanup.push(
      () => clearInterval(ask),
      () => clearInterval(renew),
      () => document.removeEventListener("visibilitychange", back),
    );
    void this.connect();
  }

  stop() {
    this.stopped = true;
    for (const done of this.cleanup.splice(0)) done();
  }

  add(more: ChatMessage[]) {
    if (this.stopped || !more.length) return;
    this.messages = mergeChat(this.messages, more);
    this.show(this.messages);
  }

  remove(id: number) {
    if (this.stopped) return;
    this.messages = this.messages.filter((m) => m.id !== id);
    this.show(this.messages);
  }

  private async ask() {
    if (this.asking) return;
    this.asking = true;
    try {
      const newest = this.messages.at(-1)?.id ?? 0;
      const res = await fetch(`/api/chat?after=${newest}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(String(res.status));
      this.add(((await res.json()) as { messages: ChatMessage[] }).messages);
      if (!this.stopped) this.lost(false);
    } catch {
      if (!this.stopped) this.lost(true);
    } finally {
      this.asking = false;
    }
  }

  /** Joins the channel, or gives the open one a new token. */
  private async connect() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return;
    try {
      const res = await fetch("/api/chat/token", { cache: "no-store" });
      const { token } = (await res.json()) as { token?: string | null };
      if (!token || this.stopped) return;
      if (this.client) return await this.client.realtime.setAuth(token);

      const { createClient } = await import("@supabase/supabase-js");
      if (this.stopped) return;
      const client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      this.client = client;
      await client.realtime.setAuth(token);
      const channel = client
        .channel(CHAT_TOPIC, { config: { private: true } })
        .on("broadcast", { event: "said" }, ({ payload }) =>
          this.add([payload as ChatMessage]),
        )
        .on("broadcast", { event: "gone" }, ({ payload }) =>
          this.remove((payload as { id: number }).id),
        )
        .subscribe((status) => {
          this.live = status === "SUBSCRIBED";
          // what was said before the channel opened
          if (this.live && !this.stopped) void this.ask();
        });
      this.cleanup.push(
        () => void client.removeChannel(channel),
        () => void client.realtime.disconnect(),
      );
      if (this.stopped) this.stop();
    } catch {
      // the questions go on, and the next attempt comes with the next token
    }
  }
}
