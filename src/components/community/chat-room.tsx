"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { PlayerName } from "@/components/players/player-name";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { useBrowserZone } from "@/components/social/local-time";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  CHAT_LIMIT,
  CHAT_PAGE,
  goesOn,
  type ChatMessage,
} from "@/lib/community/chat-rules";
import { COMMUNITY_TZ } from "@/lib/site/dates";
import { ChatFeed } from "./chat-feed";

const NO_ANSWER = "Сайт не отвечает. Попробуйте ещё раз.";
const FROM = { game: "из игры", site: "с сайта", telegram: "из Telegram" };

export type ChatRoomProps = {
  initial: ChatMessage[];
  /** The name of the reader, to tell their own messages. */
  me: string | null;
  canWrite: boolean;
  canModerate: boolean;
  /** Off in the previews: nothing is asked from the site. */
  live?: boolean;
};

const json = { "content-type": "application/json" };
async function words(res: Response) {
  const answer = (await res.json().catch(() => null)) as {
    message?: unknown;
  } | null;
  return typeof answer?.message === "string" ? answer.message : NO_ANSWER;
}

/** The common chat of the game, the site and Telegram. New words appear by themselves. */
export function ChatRoom({
  initial,
  me,
  canWrite,
  canModerate,
  live = true,
}: ChatRoomProps) {
  const zone = useBrowserZone() ?? COMMUNITY_TZ;
  const [messages, setMessages] = useState(initial);
  const [lost, setLost] = useState(false);
  const [earlier, setEarlier] = useState(initial.length >= CHAT_PAGE);
  const [below, setBelow] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The message that is about to be deleted: a second press does it. */
  const [leaving, setLeaving] = useState<number | null>(null);
  const feed = useRef<ChatFeed | null>(null);
  const list = useRef<HTMLDivElement>(null);
  /** What is being sent: the same words sent again after a lost answer are one message. */
  const sending = useRef<{ text: string; operation: string } | null>(null);
  /** The reader is at the end, so new words move the list; otherwise they only make a button appear. */
  const atEnd = useRef(true);
  const height = useRef(0);

  useEffect(() => {
    if (!live) return;
    const line = new ChatFeed(initial, setMessages, setLost);
    feed.current = line;
    line.start();
    return () => line.stop();
    // the page gives the first messages once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  const newest = messages.at(-1)?.id;
  const oldest = messages[0]?.id;
  useLayoutEffect(() => {
    const box = list.current;
    if (box && atEnd.current) box.scrollTop = box.scrollHeight;
  }, [newest]);
  useLayoutEffect(() => {
    // older messages grow the list upwards, the words being read stay where they are
    const box = list.current;
    if (!box) return;
    if (!atEnd.current) box.scrollTop += box.scrollHeight - height.current;
    height.current = box.scrollHeight;
  }, [oldest]);

  function onScroll() {
    const box = list.current;
    if (!box) return;
    atEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    height.current = box.scrollHeight;
    setBelow(!atEnd.current);
  }

  function toEnd() {
    const box = list.current;
    if (box) box.scrollTop = box.scrollHeight;
  }

  async function showEarlier() {
    atEnd.current = false;
    height.current = list.current?.scrollHeight ?? 0;
    const res = await fetch(`/api/chat?before=${oldest}`, {
      cache: "no-store",
    }).catch(() => null);
    if (!res?.ok) return setProblem(NO_ANSWER);
    const older = ((await res.json()) as { messages: ChatMessage[] }).messages;
    setEarlier(older.length >= CHAT_PAGE);
    feed.current?.add(older);
  }

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const text = String(new FormData(form).get("text") ?? "").trim();
    if (!text || busy) return;
    setBusy(true);
    setProblem(null);
    if (sending.current?.text !== text)
      sending.current = { text, operation: crypto.randomUUID() };
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: json,
      body: JSON.stringify(sending.current),
    }).catch(() => null);
    setBusy(false);
    if (!res) return setProblem(NO_ANSWER);
    sending.current = null;
    if (!res.ok) return setProblem(await words(res));
    form.reset();
    atEnd.current = true;
    feed.current?.add([
      ((await res.json()) as { message: ChatMessage }).message,
    ]);
    toEnd();
  }

  async function remove(id: number) {
    setLeaving(null);
    const res = await fetch(`/api/chat/${id}`, {
      method: "DELETE",
      headers: json,
    }).catch(() => null);
    if (res?.ok) feed.current?.remove(id);
    else setProblem(res ? await words(res) : NO_ANSWER);
  }

  const day = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: zone,
  });
  const hour = new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zone,
  });

  return (
    <div className="border-line bg-surface rounded-card flex h-[calc(100dvh-16.5rem)] min-h-80 flex-col border lg:h-[calc(100dvh-13rem)]">
      <div className="relative min-h-0 flex-1">
        <div
          ref={list}
          onScroll={onScroll}
          role="log"
          aria-label="Сообщения чата"
          tabIndex={0}
          className="h-full overflow-y-auto overscroll-contain px-3 py-3 sm:px-4"
        >
          {earlier && live && (
            <div className="mb-2 text-center">
              <Button variant="ghost" onClick={() => void showEarlier()}>
                Показать раньше
              </Button>
            </div>
          )}
          {messages.length === 0 && (
            <p className="text-ink-muted py-8 text-center">
              Пока тихо. Напишите первым.
            </p>
          )}
          <ol suppressHydrationWarning>
            {messages.map((m, i) => {
              const at = new Date(m.at);
              const before = messages[i - 1];
              const newDay =
                !before || day.format(new Date(before.at)) !== day.format(at);
              const on = !newDay && goesOn(before, m);
              const own = m.name === me;
              return (
                <li key={m.id}>
                  {newDay && (
                    <p
                      className={`text-ink-muted mb-3 text-center text-sm ${i ? "mt-6" : ""}`}
                      suppressHydrationWarning
                    >
                      {day.format(at)}
                    </p>
                  )}
                  <div
                    className={`group flex items-start gap-3 ${on ? "mt-0.5" : "mt-3"}`}
                  >
                    <span className="w-9 shrink-0">
                      {!on && <MinecraftAvatar nick={m.name} size={36} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      {!on && (
                        <p className="flex flex-wrap items-baseline gap-x-2">
                          <PlayerName
                            name={m.name}
                            look={m.look}
                            href={`/players/${m.name}`}
                            className="font-semibold"
                          />
                          <span
                            className="text-ink-muted text-sm"
                            suppressHydrationWarning
                          >
                            {hour.format(at)}, {FROM[m.source]}
                          </span>
                        </p>
                      )}
                      <p className="wrap-anywhere">{m.text}</p>
                      {leaving === m.id && (
                        <p className="flex flex-wrap items-center gap-2 py-1">
                          <Button
                            variant="danger"
                            onClick={() => void remove(m.id)}
                          >
                            Удалить
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => setLeaving(null)}
                          >
                            Оставить
                          </Button>
                        </p>
                      )}
                    </div>
                    {(own || canModerate) && leaving !== m.id && (
                      <button
                        type="button"
                        aria-label={`Удалить сообщение ${m.name}`}
                        onClick={() => setLeaving(m.id)}
                        className="text-ink-muted hover:text-danger rounded-btn -my-2 inline-flex size-11 shrink-0 items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-50"
                      >
                        <Icon name="trash" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
        {below && (
          <div className="absolute inset-x-0 bottom-2 flex justify-center">
            <Button variant="secondary" onClick={toEnd}>
              К новым
            </Button>
          </div>
        )}
      </div>
      <div className="border-line border-t p-3">
        {(problem || lost) && (
          <p role="alert" className="text-danger mb-2 text-sm">
            {problem ?? "Связь пропала, новые сообщения придут позже."}
          </p>
        )}
        {canWrite ? (
          <form onSubmit={(e) => void send(e)} className="flex gap-2">
            <input
              name="text"
              aria-label="Сообщение"
              placeholder="Написать всем"
              maxLength={CHAT_LIMIT}
              autoComplete="off"
              enterKeyHint="send"
              className="field min-h-11 min-w-0 flex-1 font-normal"
            />
            <Button type="submit" aria-disabled={busy}>
              Отправить
            </Button>
          </form>
        ) : (
          <p className="text-ink-muted text-sm">
            Писать можно после первого входа в игру: сайт должен узнать ваш ник.
          </p>
        )}
      </div>
    </div>
  );
}
