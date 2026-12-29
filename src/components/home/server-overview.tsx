import Link from "next/link";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { Card } from "@/components/ui/card";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import { isEnabled } from "@/lib/flags";
import { formatWorldTime } from "@/lib/site/server-snapshot";
import type {
  ServerOverviewInfo,
  ServerStatus,
} from "@/lib/site/server-status";

const STATUS: Record<ServerStatus, { tone: BadgeTone; text: string }> = {
  online: { tone: "ok", text: "Сервер в сети" },
  offline: { tone: "danger", text: "Сервер недоступен" },
  paused: { tone: "warn", text: "Вход временно закрыт" },
  unknown: { tone: "neutral", text: "Статус уточняется" },
};

function Roster({ info }: { info: ServerOverviewInfo }) {
  if (info.status !== "online") return null;
  const { roster } = info;
  if (info.players === 0)
    return <p className="text-ink-muted text-sm">Сейчас никто не играет.</p>;
  if (roster.state === "restricted")
    return (
      <p className="text-ink-muted text-sm">
        Список игроков доступен участникам сервера.
      </p>
    );
  if (roster.state !== "visible")
    return (
      <p className="text-ink-muted text-sm">Список игроков пока недоступен.</p>
    );
  if (roster.nicknames.length === 0)
    return (
      <p className="text-ink-muted text-sm">
        Сейчас в игре нет игроков, которых вы можете видеть.
      </p>
    );
  const profiles = isEnabled("ff_p1a");

  return (
    <>
      <h3 className="mb-2 text-base">Сейчас в игре</h3>
      <ul className="flex flex-wrap gap-2">
        {roster.nicknames.map((nick) => (
          <li
            key={nick}
            className="border-line bg-paper flex items-center gap-2 rounded-lg border py-1 pr-2 pl-1 text-sm"
          >
            <span aria-hidden="true">
              <MinecraftAvatar nick={nick} size={24} />
            </span>
            {profiles ? (
              <Link
                href={`/players/${nick}`}
                className="underline-offset-2 hover:underline"
              >
                {nick}
              </Link>
            ) : (
              nick
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export function ServerOverview({ info }: { info: ServerOverviewInfo }) {
  const status = STATUS[info.status];
  const fields = [
    {
      label: "Игроки онлайн",
      value:
        info.players === null
          ? "—"
          : info.maxPlayers === null
            ? String(info.players)
            : `${info.players} / ${info.maxPlayers}`,
    },
    {
      label: "Время в мире",
      value: info.worldTime === null ? "—" : formatWorldTime(info.worldTime),
    },
    { label: "Версия", value: info.version ?? "—" },
  ];

  return (
    <Card aria-labelledby="server-overview" className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="server-overview" className="text-xl">
          Состояние сервера
        </h2>
        <StatusBadge tone={status.tone}>{status.text}</StatusBadge>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        {fields.map(({ label, value }) => (
          <div
            key={label}
            className="border-line bg-paper min-w-0 rounded-xl border p-2.5 sm:p-3"
          >
            <dt className="text-ink-muted text-xs">{label}</dt>
            <dd className="mt-1 font-semibold break-words tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {info.status === "online" && (
        <div className="border-line mt-4 border-t pt-3">
          <Roster info={info} />
        </div>
      )}
    </Card>
  );
}
