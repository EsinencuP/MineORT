import type { ReactNode } from "react";
import {
  createServerAction,
  pauseServerAction,
  replayFailuresAction,
  resendWhitelistAction,
  resolveDriftAction,
  retryActionAction,
  revokeKeyAction,
} from "@/app/actions/bridge";
import type { AdminAction, AdminDrift, AdminServer } from "@/lib/bridge/admin";
import type { EventFailures } from "@/lib/bridge/intake";
import type { ServerStatus } from "@/lib/site/server-status";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import { IssueKeyForm } from "./issue-key-form";

export type BridgeViewProps = {
  servers: (AdminServer & { live: ServerStatus })[];
  open: AdminAction[];
  failed: AdminAction[];
  done: AdminAction[];
  drift: AdminDrift[];
  failures: EventFailures;
  siteUrl: string;
  /** A code was entered in the last 15 minutes: changes are allowed. */
  confirmed: boolean;
};

const LIVE: Record<ServerStatus, { tone: BadgeTone; text: string }> = {
  online: { tone: "ok", text: "На связи" },
  offline: { tone: "danger", text: "Нет связи" },
  paused: { tone: "warn", text: "На паузе" },
  unknown: { tone: "neutral", text: "Неизвестно" },
};
const TYPE: Record<string, string> = {
  "whitelist.add": "Впустить",
  "whitelist.remove": "Закрыть вход",
  "player.kick": "Отключить от игры",
};
const STATUS: Record<string, { tone: BadgeTone; text: string }> = {
  queued: { tone: "neutral", text: "Ждёт сервер" },
  leased: { tone: "info", text: "Выполняется" },
  failed_retryable: { tone: "warn", text: "Будет повторена" },
  failed: { tone: "danger", text: "Не выполнена" },
  expired: { tone: "danger", text: "Срок истёк" },
  succeeded: { tone: "ok", text: "Выполнена" },
};

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("ru-RU", {
        timeZone: "UTC",
        dateStyle: "short",
        timeStyle: "short",
      }) + " UTC"
    : "ещё не было";

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mb-8">
      <h2 id={id} className="mb-3 text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function ActionRow({
  a,
  serverName,
  children,
}: {
  a: AdminAction;
  serverName: string | null;
  children?: ReactNode;
}) {
  const s = STATUS[a.status] ?? { tone: "neutral" as const, text: a.status };
  return (
    <li className="border-line flex flex-wrap items-center gap-3 rounded-lg border p-3">
      <StatusBadge tone={s.tone}>{s.text}</StatusBadge>
      <span className="min-w-0 flex-1 basis-60 text-sm break-words">
        <strong>
          {TYPE[a.type] ?? a.type}: {a.args.nickname ?? "без ника"}
        </strong>
        <span className="text-ink-muted block">
          {serverName ? `${serverName} · ` : ""}
          {when(a.created_at)}
          {a.attempt > 0 ? ` · попыток: ${a.attempt}` : ""}
          {a.error_code ? ` · ${a.error_code}` : ""}
        </span>
      </span>
      {children}
    </li>
  );
}

export function BridgeView(p: BridgeViewProps) {
  // the name matters only when there is more than one server
  const names = new Map(p.servers.map((s) => [s.id, s.name]));
  const nameOf = (id: string) =>
    p.servers.length > 1 ? (names.get(id) ?? null) : null;
  return (
    <>
      <p className="mb-6">
        {p.confirmed ? (
          <StatusBadge tone="ok">
            Изменения разрешены: вход подтверждён кодом
          </StatusBadge>
        ) : (
          <ButtonLink
            href="/admin/step-up?return_to=/admin/bridge"
            variant="secondary"
          >
            Подтвердить вход, чтобы менять настройки
          </ButtonLink>
        )}
      </p>

      <Section id="servers" title="Игровой сервер">
        {p.servers.length === 0 && (
          <Card className="flex flex-col gap-4">
            <p>
              Сервер ещё не добавлен. Добавьте его, выпустите ключ и вставьте
              настройки в плагин: после первого сигнала здесь появится «На
              связи».
            </p>
            <form
              action={createServerAction}
              className="flex flex-wrap items-end gap-3"
            >
              <Field name="name" label="Название" maxLength={60} required />
              <Button type="submit">Добавить сервер</Button>
            </form>
          </Card>
        )}
        <ul className="flex flex-col gap-4">
          {p.servers.map((s) => (
            <li key={s.id}>
              <Card className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-lg font-semibold">{s.name}</h3>
                  <StatusBadge tone={LIVE[s.live].tone}>
                    {LIVE[s.live].text}
                  </StatusBadge>
                </div>
                <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  {(
                    [
                      ["Последний сигнал", when(s.last_heartbeat_at)],
                      ["Сверка whitelist", when(s.last_reconcile_at)],
                      ["Плагин", s.bridge_version ?? "неизвестно"],
                      ["Сервер", s.server_version ?? "неизвестно"],
                      [
                        "Игроки",
                        s.live === "online" && s.online_count !== null
                          ? `${s.online_count} из ${s.max_players ?? "?"}`
                          : "неизвестно",
                      ],
                      ["ID сервера", s.id],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-ink-muted">{k}</dt>
                      <dd className="break-words">{v}</dd>
                    </div>
                  ))}
                </dl>

                {s.whitelist_enabled === false && (
                  <p
                    role="alert"
                    className="bg-danger-bg text-danger rounded-lg p-3"
                  >
                    Whitelist на сервере выключен: войти может кто угодно.
                    Включите его командой /whitelist on.
                  </p>
                )}
                {s.suspicious_snapshot_at && (
                  <p
                    role="alert"
                    className="bg-warn-bg text-warn rounded-lg p-3"
                  >
                    Сервер прислал пустой whitelist, хотя игроки в нём уже были.
                    Сайт ничего не менял. Если файл whitelist потерян или сервер
                    новый, отправьте список заново.
                  </p>
                )}
                <form action={resendWhitelistAction}>
                  <input type="hidden" name="server_id" value={s.id} />
                  <Button type="submit" variant="secondary">
                    Отправить список игроков заново
                  </Button>
                </form>

                <div>
                  <h4 className="mb-2 font-semibold">Ключи</h4>
                  {s.keys.length === 0 && (
                    <p className="text-ink-muted mb-3 text-sm">
                      Действующих ключей нет: плагин не сможет подключиться.
                    </p>
                  )}
                  <ul className="mb-3 flex flex-col gap-2">
                    {s.keys.map((k) => (
                      <li
                        key={k.key_id}
                        className="border-line flex flex-wrap items-center gap-3 rounded-lg border p-3"
                      >
                        <span className="min-w-0 flex-1 basis-48 text-sm break-words">
                          Слот {k.slot} ·{" "}
                          <span className="font-mono">{k.key_id}</span> ·
                          выпущен {when(k.created_at)}
                        </span>
                        <form action={revokeKeyAction}>
                          <input type="hidden" name="key_id" value={k.key_id} />
                          <Button type="submit" variant="ghost">
                            Отозвать
                          </Button>
                        </form>
                      </li>
                    ))}
                  </ul>
                  <IssueKeyForm
                    serverId={s.id}
                    siteUrl={p.siteUrl}
                    freeSlots={(["A", "B"] as const).filter(
                      (slot) => !s.keys.some((k) => k.slot === slot),
                    )}
                  />
                </div>

                <form
                  action={pauseServerAction}
                  className="border-line flex flex-wrap items-end gap-3 border-t pt-4"
                >
                  <input type="hidden" name="server_id" value={s.id} />
                  <input
                    type="hidden"
                    name="paused"
                    value={s.live === "paused" ? "0" : "1"}
                  />
                  {s.live === "paused" ? (
                    <p className="w-full text-sm">
                      Команды не выдаются. Причина: {s.paused_reason}
                    </p>
                  ) : (
                    <Field
                      name="reason"
                      label="Причина паузы"
                      hint="На паузе сервер не получает команды, они ждут в очереди."
                      maxLength={200}
                      required
                    />
                  )}
                  <Button type="submit" variant="secondary">
                    {s.live === "paused"
                      ? "Снять с паузы"
                      : "Поставить на паузу"}
                  </Button>
                </form>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="drift" title="Неизвестные игроки в whitelist">
        {p.drift.length === 0 ? (
          <EmptyState title="Расхождений нет" />
        ) : (
          <ul className="flex flex-col gap-2">
            {p.drift.map((d) => (
              <li
                key={d.id}
                className="border-line flex flex-wrap items-center gap-3 rounded-lg border p-3"
              >
                <span className="min-w-0 flex-1 basis-48 break-words">
                  <strong>{d.nickname}</strong>
                  <span className="text-ink-muted block text-sm">
                    {nameOf(d.server_id) ? `${nameOf(d.server_id)} · ` : ""}
                    на сервере есть, на сайте нет · {when(d.created_at)}
                  </span>
                </span>
                <form
                  action={resolveDriftAction}
                  className="flex flex-wrap gap-2"
                >
                  <input type="hidden" name="drift_id" value={d.id} />
                  <Button
                    type="submit"
                    name="decision"
                    value="remove"
                    variant="secondary"
                  >
                    Закрыть вход
                  </Button>
                  <Button
                    type="submit"
                    name="decision"
                    value="ignore"
                    variant="ghost"
                  >
                    Оставить
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="failed" title="Невыполненные команды">
        {p.failed.length === 0 ? (
          <EmptyState title="Таких нет" />
        ) : (
          <ul className="flex flex-col gap-2">
            {p.failed.map((a) => (
              <ActionRow key={a.id} a={a} serverName={nameOf(a.server_id)}>
                <form action={retryActionAction}>
                  <input type="hidden" name="action_id" value={a.id} />
                  <Button type="submit" variant="secondary">
                    Повторить
                  </Button>
                </form>
              </ActionRow>
            ))}
          </ul>
        )}
      </Section>

      <Section id="queue" title="Очередь">
        {p.open.length === 0 ? (
          <EmptyState title="Очередь пуста" />
        ) : (
          <ul className="flex flex-col gap-2">
            {p.open.map((a) => (
              <ActionRow key={a.id} a={a} serverName={nameOf(a.server_id)} />
            ))}
          </ul>
        )}
      </Section>

      {p.failures.length > 0 && (
        <Section id="events" title="События, которые сайт не понял">
          <Card className="flex flex-col items-start gap-3">
            <ul className="flex flex-col gap-1">
              {p.failures.map((f) => (
                <li key={f.type}>
                  <span className="font-mono">{f.type || "без типа"}</span>
                  <span className="text-ink-muted">
                    {" "}
                    · {f.count} · последнее {when(f.last)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-ink-muted text-sm">
              Обычно так бывает, когда плагин новее сайта. Обновите сайт и
              прочитайте события ещё раз. Они хранятся 30 дней.
            </p>
            <form action={replayFailuresAction}>
              <Button type="submit" variant="secondary">
                Прочитать ещё раз
              </Button>
            </form>
          </Card>
        </Section>
      )}

      {p.done.length > 0 && (
        <Section id="done" title="Последние выполненные">
          <ul className="flex flex-col gap-2">
            {p.done.map((a) => (
              <ActionRow key={a.id} a={a} serverName={nameOf(a.server_id)} />
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
