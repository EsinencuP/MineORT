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
import { buttonClass } from "@/components/ui/button-styles";
import { KeepForm } from "@/components/ui/keep-form";
import { DialogButton, Menu } from "@/components/ui/menu";
import { PageHead } from "@/components/ui/page";
import { RowList } from "@/components/ui/row";
import { EmptyState } from "@/components/ui/states";

const BACK = "/dashboard/messages";
const FIELD = "field min-h-11 w-full min-w-0 font-normal";
const LABEL = "flex w-full flex-col gap-1.5 font-medium";

export type Message = {
  id: string;
  incoming: boolean;
  body: string;
  created_at: string;
  peer: { name: string; nick: string | null } | null;
};

export type MessagesViewProps = {
  messages: Message[];
  /** The nickname whose conversation is open; without it the list of conversations is shown. */
  nick?: string;
  mode: "all" | "limited" | "none";
  contacts: { nick: string; relation: "allow" | "block" }[];
  /** Makes a second press of "send" harmless. */
  operation: string;
};

function Nick({ label }: { label: string }) {
  return (
    <label className={LABEL}>
      {label}
      <input
        name={label.startsWith("Кому") ? "to" : "nick"}
        required
        minLength={3}
        maxLength={16}
        pattern="[A-Za-z0-9_]{3,16}"
        autoCapitalize="off"
        autoComplete="off"
        placeholder="Ник в Minecraft"
        className={FIELD}
      />
    </label>
  );
}

/** Who may write: a window, because it is set once. */
function Rules({
  mode,
  contacts,
}: Pick<MessagesViewProps, "mode" | "contacts">) {
  return (
    <DialogButton
      label="Кто может писать"
      title="Кто может писать вам"
      className={buttonClass("secondary")}
    >
      <div className="flex flex-col gap-5">
        <form action={setSmsModeAction} className="flex flex-wrap gap-2">
          <select
            aria-label="Кто может писать вам"
            name="mode"
            defaultValue={mode}
            className={`${FIELD} flex-1 basis-56`}
          >
            <option value="all">Все участники</option>
            <option value="limited">Гильдия и те, кому разрешили</option>
            <option value="none">Никто</option>
          </select>
          <PendingButton>Сохранить</PendingButton>
        </form>
        <form action={setSmsContactAction} className="flex flex-col gap-3">
          <Nick label="Отдельно для игрока" />
          <div className="flex flex-wrap gap-2">
            <PendingButton name="relation" value="allow" variant="secondary">
              Разрешить
            </PendingButton>
            <PendingButton name="relation" value="block" variant="secondary">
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
                  <span className="min-w-0 break-words">
                    {c.nick}
                    <span className="text-ink-muted block text-sm">
                      {c.relation === "allow" ? "разрешено" : "запрещено"}
                    </span>
                  </span>
                  <input type="hidden" name="nick" value={c.nick} />
                  <input type="hidden" name="relation" value={c.relation} />
                  <PendingButton
                    name="remove"
                    value="1"
                    variant="ghost"
                    pendingText="…"
                    aria-label={`Убрать ${c.nick} из списка`}
                  >
                    Убрать
                  </PendingButton>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DialogButton>
  );
}

function MessageForm({
  operation,
  nick,
}: Pick<MessagesViewProps, "operation" | "nick">) {
  return (
    // a sent message brings a new operation, and with it an empty form
    <KeepForm
      key={operation}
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
        <Nick label="Кому" />
      )}
      <label className={LABEL}>
        <span className={nick ? "sr-only" : ""}>Сообщение</span>
        <textarea
          name="body"
          rows={2}
          required
          maxLength={300}
          placeholder={nick ? `Написать ${nick}` : undefined}
          className={FIELD}
        />
      </label>
      <PendingButton className="self-end">Отправить</PendingButton>
    </KeepForm>
  );
}

/** One line for each player: who, the last words, when. */
function Conversations({ messages }: Pick<MessagesViewProps, "messages">) {
  const last = new Map<string, Message>();
  for (const m of messages)
    if (m.peer && !last.has(m.peer.name)) last.set(m.peer.name, m);
  return (
    <RowList>
      {[...last.values()].map((m) => (
        <li key={m.id}>
          <Link
            href={`${BACK}?with=${encodeURIComponent(m.peer!.nick ?? m.peer!.name)}`}
            className="hover:bg-well flex min-h-16 items-center gap-3 px-4 py-2.5"
          >
            <MinecraftAvatar nick={m.peer!.nick} size={40} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <b className="truncate font-semibold">{m.peer!.name}</b>
                <span className="text-ink-muted shrink-0 text-sm">
                  <LocalTime iso={m.created_at} short />
                </span>
              </span>
              <span className="text-ink-muted block truncate">
                {!m.incoming && "Вы: "}
                {m.body}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </RowList>
  );
}

function Bubble({ message: m }: { message: Message }) {
  return (
    <li
      id={`sms-${m.id}`}
      className={`flex max-w-[85%] scroll-mt-24 items-start gap-1 ${m.incoming ? "self-start" : "self-end"}`}
    >
      <div
        className={`rounded-card min-w-0 px-4 py-2.5 ${m.incoming ? "bg-well" : "bg-ok-bg"}`}
      >
        <p className="break-words whitespace-pre-wrap">{m.body}</p>
        <p className="text-ink-muted mt-0.5 text-sm">
          <span className="sr-only">
            {m.incoming ? (m.peer?.name ?? "Игрок") : "Вы"},{" "}
          </span>
          <LocalTime iso={m.created_at} short />
        </p>
      </div>
      {m.incoming && (
        <Menu
          label="Действия с сообщением"
          entries={[
            {
              label: "Пожаловаться",
              icon: "flag",
              dialog: (
                <form action={reportSmsAction} className="flex flex-col gap-3">
                  <input type="hidden" name="message" value={m.id} />
                  <textarea
                    name="reason"
                    aria-label="Причина жалобы"
                    placeholder="Что не так"
                    required
                    minLength={3}
                    maxLength={500}
                    rows={3}
                    className={FIELD}
                  />
                  <PendingButton>Отправить жалобу</PendingButton>
                </form>
              ),
            },
          ]}
        />
      )}
    </li>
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
  if (nick)
    return (
      <>
        <PageHead
          title={`Переписка с ${nick}`}
          action={
            <Menu
              label="Действия с перепиской"
              entries={[
                {
                  label: "Профиль игрока",
                  icon: "user",
                  href: `/players/${nick}`,
                },
                {
                  label: "Запретить писать мне",
                  icon: "lock",
                  danger: true,
                  action: setSmsContactAction,
                  fields: { nick, relation: "block" },
                },
              ]}
            />
          }
        />
        <MessageForm operation={operation} nick={nick} />
        <ul className="mt-5 flex flex-col gap-3">
          {messages.map((m) => (
            <Bubble key={m.id} message={m} />
          ))}
        </ul>
        {messages.length === 0 && (
          <p className="text-ink-muted">Вы ещё не переписывались.</p>
        )}
      </>
    );
  return (
    <>
      <PageHead
        title="Сообщения"
        action={
          <>
            <Rules mode={mode} contacts={contacts} />
            <DialogButton
              label="Написать"
              icon="edit"
              className={buttonClass("primary")}
            >
              <MessageForm operation={operation} />
            </DialogButton>
          </>
        }
      />
      {messages.length ? (
        <Conversations messages={messages} />
      ) : (
        <EmptyState
          title="Сообщений пока нет"
          description="Напишите любому игроку по нику: он получит сообщение в игре и в Telegram."
        />
      )}
    </>
  );
}
