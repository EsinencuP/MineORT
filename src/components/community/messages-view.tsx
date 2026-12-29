import Link from "next/link";
import {
  reportSmsAction,
  sendSmsAction,
  setSmsContactAction,
  setSmsModeAction,
} from "@/app/actions/sms";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { LocalTime } from "@/components/social/local-time";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import { PageTitle } from "@/components/ui/page";

const BACK = "/dashboard/messages";
const FIELD =
  "bg-paper text-ink border-line min-h-11 w-full min-w-0 rounded-xl border px-3 text-base font-normal";
const LABEL = "flex w-full flex-col gap-1 text-sm font-medium";
const SUMMARY =
  "text-ink-muted hover:text-ink inline-flex min-h-11 cursor-pointer list-none items-center text-sm";

export type Message = {
  id: string;
  incoming: boolean;
  body: string;
  created_at: string;
  peer: { name: string; nick: string | null } | null;
};

export type MessagesViewProps = {
  messages: Message[];
  /** The nickname whose conversation is open; without it every message is shown. */
  nick?: string;
  mode: "all" | "limited" | "none";
  contacts: { nick: string; relation: "allow" | "block" }[];
  /** Makes a second press of "send" harmless. */
  operation: string;
};

function Report({ id }: { id: string }) {
  return (
    <details className="open:w-full">
      <summary className={SUMMARY}>Пожаловаться</summary>
      <form
        action={reportSmsAction}
        className="flex flex-col items-start gap-2 pb-2"
      >
        <input type="hidden" name="message" value={id} />
        <textarea
          name="reason"
          aria-label="Причина жалобы"
          required
          minLength={3}
          maxLength={500}
          className={`${FIELD} py-2`}
        />
        <PendingButton variant="ghost">Отправить жалобу</PendingButton>
      </form>
    </details>
  );
}

/** Short messages between players: they also reach the game and Telegram. */
export function MessagesView({
  messages,
  nick,
  mode,
  contacts,
  operation,
}: MessagesViewProps) {
  return (
    <>
      <PageTitle>{nick ? `Переписка с ${nick}` : "Личные сообщения"}</PageTitle>
      {nick && (
        <Link
          href={BACK}
          className="text-brand-700 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        >
          Все сообщения
        </Link>
      )}
      <div className="mt-4 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <form
              action={sendSmsAction}
              className="flex flex-col items-start gap-3"
            >
              <input type="hidden" name="operation" value={operation} />
              {nick ? (
                <>
                  <input type="hidden" name="to" value={nick} />
                  <input type="hidden" name="with" value={nick} />
                </>
              ) : (
                <label className={LABEL}>
                  Кому, ник в Minecraft
                  <input
                    name="to"
                    required
                    minLength={3}
                    maxLength={16}
                    pattern="[A-Za-z0-9_]{3,16}"
                    autoCapitalize="off"
                    autoComplete="off"
                    className={FIELD}
                  />
                </label>
              )}
              <label className={LABEL}>
                Сообщение
                <textarea
                  name="body"
                  rows={3}
                  required
                  maxLength={300}
                  className={`${FIELD} py-2`}
                />
              </label>
              <PendingButton>Отправить</PendingButton>
            </form>
          </Card>
          {messages.length ? (
            <ul>
              {messages.map((m) => (
                <li
                  key={m.id}
                  id={`sms-${m.id}`}
                  className="border-line grid scroll-mt-24 grid-cols-[32px_minmax(0,1fr)] gap-3 border-b py-3.5"
                >
                  <MinecraftAvatar
                    nick={m.incoming ? (m.peer?.nick ?? null) : null}
                    size={32}
                  />
                  <div>
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <strong>
                        {m.incoming
                          ? (m.peer?.name ?? "Игрок")
                          : `Вы для ${m.peer?.name ?? "игрока"}`}
                      </strong>
                      <span className="text-ink-muted text-sm">
                        <LocalTime iso={m.created_at} short />
                      </span>
                    </p>
                    <p className="mt-1 break-words whitespace-pre-wrap">
                      {m.body}
                    </p>
                    <div className="flex flex-wrap gap-x-5">
                      {!nick && m.peer?.nick && (
                        <Link
                          href={`${BACK}?with=${encodeURIComponent(m.peer.nick)}`}
                          className={SUMMARY}
                        >
                          {m.incoming ? "Ответить" : "Вся переписка"}
                        </Link>
                      )}
                      {m.incoming && m.peer?.nick && (
                        <>
                          <form action={setSmsContactAction}>
                            <input
                              type="hidden"
                              name="nick"
                              value={m.peer.nick}
                            />
                            <button
                              name="relation"
                              value="block"
                              className={SUMMARY}
                            >
                              Заблокировать
                            </button>
                          </form>
                          <Report id={m.id} />
                        </>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-muted">Сообщений пока нет.</p>
          )}
        </div>
        <Card className="flex flex-col gap-4 sm:p-5">
          <h2 className="text-lg">Кто может писать вам</h2>
          <form
            action={setSmsModeAction}
            className="flex flex-col items-start gap-2"
          >
            <select
              aria-label="Кто может писать вам"
              name="mode"
              defaultValue={mode}
              className={FIELD}
            >
              <option value="all">Все участники</option>
              <option value="limited">Гильдия и те, кому разрешили</option>
              <option value="none">Никто</option>
            </select>
            <PendingButton variant="secondary">Сохранить</PendingButton>
          </form>
          <form action={setSmsContactAction} className="flex flex-col gap-2">
            <label className={LABEL}>
              Отдельно для игрока
              <input
                name="nick"
                required
                pattern="[A-Za-z0-9_]{3,16}"
                autoCapitalize="off"
                autoComplete="off"
                placeholder="Ник"
                className={FIELD}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <PendingButton name="relation" value="allow" variant="secondary">
                Разрешить
              </PendingButton>
              <PendingButton name="relation" value="block" variant="ghost">
                Запретить
              </PendingButton>
            </div>
          </form>
          {contacts.length > 0 && (
            <ul className="divide-line border-line divide-y border-t">
              {contacts.map((c) => (
                <li key={`${c.nick}:${c.relation}`}>
                  <form
                    action={setSmsContactAction}
                    className="flex min-h-11 items-center justify-between gap-2"
                  >
                    <span className="min-w-0 text-sm break-words">
                      {c.nick}
                      <span className="text-ink-muted">
                        {" "}
                        · {c.relation === "allow" ? "разрешено" : "запрещено"}
                      </span>
                    </span>
                    <input type="hidden" name="nick" value={c.nick} />
                    <input type="hidden" name="relation" value={c.relation} />
                    <button
                      name="remove"
                      value="1"
                      aria-label={`Убрать ${c.nick} из списка`}
                      className={SUMMARY}
                    >
                      Убрать
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
