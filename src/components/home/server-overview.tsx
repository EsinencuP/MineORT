import Link from "next/link";
import { CopyButton } from "@/components/portal/copy-button";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { Card } from "@/components/ui/card";
import { StatLine } from "@/components/ui/stat-line";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import { pageIsOn } from "@/lib/menu";
import { formatWorldTime } from "@/lib/site/server-snapshot";
import type {
  ServerOverviewInfo,
  ServerStatus,
} from "@/lib/site/server-status";

const STATUS: Record<
  ServerStatus,
  { tone: BadgeTone; text: string; note?: string }
> = {
  online: { tone: "ok", text: "В сети" },
  offline: {
    tone: "danger",
    text: "Не отвечает",
    note: "Сервер сейчас недоступен. Когда он вернётся, здесь будет видно, кто играет.",
  },
  paused: {
    tone: "warn",
    text: "Закрыт",
    note: "Идут технические работы, вход временно закрыт.",
  },
  unknown: {
    tone: "neutral",
    text: "Уточняется",
    note: "Состояние сервера пока неизвестно.",
  },
};

function Roster({ info }: { info: ServerOverviewInfo }) {
  const { roster } = info;
  if (info.players === 0)
    return <p className="text-ink-muted">Сейчас никто не играет.</p>;
  if (roster.state === "restricted")
    return (
      <p className="text-ink-muted">Кто именно играет, видят участники.</p>
    );
  if (roster.state !== "visible" || !roster.nicknames.length) return null;
  const profiles = pageIsOn("/players");
  return (
    <ul aria-label="Сейчас в игре" className="flex flex-wrap gap-x-4 gap-y-1">
      {roster.nicknames.map((nick) => {
        const face = (
          <>
            <MinecraftAvatar nick={nick} size={24} />
            {nick}
          </>
        );
        return (
          <li key={nick}>
            {profiles ? (
              <Link
                href={`/players/${nick}`}
                className="inline-flex min-h-9 items-center gap-2 font-medium hover:underline"
              >
                {face}
              </Link>
            ) : (
              <span className="inline-flex min-h-9 items-center gap-2 font-medium">
                {face}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What the server does now, who plays, and the address for those who may join. */
export function ServerOverview({
  info,
  address,
}: {
  info: ServerOverviewInfo;
  address?: string | null;
}) {
  const status = STATUS[info.status];
  return (
    <Card
      aria-labelledby="server-overview"
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="server-overview" className="text-lg">
          Состояние сервера
        </h2>
        <StatusBadge tone={status.tone}>{status.text}</StatusBadge>
      </div>
      {status.note && <p className="text-ink-muted">{status.note}</p>}
      <StatLine
        className="gap-x-5!"
        items={[
          {
            label: "Сейчас играют",
            value:
              info.players === null
                ? null
                : info.maxPlayers === null
                  ? info.players
                  : `${info.players} из ${info.maxPlayers}`,
          },
          {
            label: "Время в мире",
            value:
              info.worldTime === null ? null : formatWorldTime(info.worldTime),
          },
          { label: "Версия", value: info.version },
        ]}
      />
      {info.status === "online" && <Roster info={info} />}
      {address && (
        <div className="border-line mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3">
          <span className="min-w-0 font-mono break-all select-all">
            {address}
          </span>
          <CopyButton text={address} label="Копировать адрес" />
        </div>
      )}
    </Card>
  );
}
