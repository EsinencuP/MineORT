import type { ReactNode } from "react";
import { wearAction } from "@/app/actions/looks";
import { PlayerName, Tag } from "@/components/players/player-name";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import {
  ACHIEVEMENTS,
  FEAT_CODES,
  FEATS,
  gameLook,
  inkOf,
  isFeat,
  type AchievementCode,
  type FeatCode,
  type Look,
  type LookPart,
} from "@/lib/community/achievements";
import type { Holders } from "@/lib/community/looks";
import { formatMetric } from "@/lib/community/metrics";
import { plural } from "@/lib/site/plural";

/** Puts a tag or a colour on or takes it off at once, without leaving the page. */
export function WearButton({
  code,
  part,
  on,
  children,
}: {
  code: AchievementCode;
  part: LookPart;
  on: boolean;
  children: ReactNode;
}) {
  return (
    <form action={wearAction}>
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="part" value={part} />
      <input type="hidden" name="on" value={on ? "0" : "1"} />
      <PendingButton
        variant="secondary"
        pendingText="Меняем…"
        aria-pressed={on}
        className="aria-pressed:border-brand-600 aria-pressed:bg-brand-50 px-3!"
      >
        {on && <Icon name="check" size={18} />}
        {children}
      </PendingButton>
    </form>
  );
}

function rarity(code: FeatCode, holders: Holders) {
  const known = holders[code];
  if (!known) return "Пока ни у кого нет";
  return `Есть у ${plural(known.count, "игрока", "игроков", "игроков")}. Первый: ${known.first}`;
}

function Feat({
  code,
  value,
  earned,
  look,
  holders,
}: {
  code: FeatCode;
  value: number;
  earned: boolean;
  look: Look;
  holders: Holders;
}) {
  const feat = FEATS[code];
  const share = Math.min(value / feat.goal, 1);
  return (
    <li
      className={`rounded-card bg-surface flex gap-4 border p-4 ${earned ? "border-brand-600" : "border-line"}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/map/ui/markers/${feat.icon}.png`}
        alt=""
        width={48}
        height={48}
        className="pixelated size-12 shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg">
          <span style={{ color: inkOf(code) }}>{feat.title}</span>
          {feat.wear !== feat.title && <Tag code={code} />}
        </h3>
        <p className="leading-snug">{feat.rule}</p>
        {earned ? (
          <div className="flex flex-wrap gap-2">
            <WearButton code={code} part="title" on={look.title === code}>
              Тег
            </WearButton>
            <WearButton code={code} part="color" on={look.color === code}>
              Цвет ника
            </WearButton>
          </div>
        ) : (
          <div>
            <div
              role="progressbar"
              aria-label={feat.title}
              aria-valuemin={0}
              aria-valuemax={feat.goal}
              aria-valuenow={Math.min(value, feat.goal)}
              className="bg-well h-2 overflow-hidden rounded-full"
            >
              <div
                className="bg-brand-600 h-full rounded-full"
                style={{ width: `${value ? Math.max(share * 100, 2) : 0}%` }}
              />
            </div>
            <p className="text-ink-muted mt-1 text-sm tabular-nums">
              {formatMetric(feat.metric, Math.min(value, feat.goal))} из{" "}
              {formatMetric(feat.metric, feat.goal)}
            </p>
          </div>
        )}
        <p className="text-ink-muted mt-auto text-sm">
          {rarity(code, holders)}
        </p>
      </div>
    </li>
  );
}

export type FeatsProps = {
  nick: string | null;
  /** Codes of everything the player has earned. */
  earned: Set<string>;
  totals: Record<string, number>;
  look: Look;
  holders: Holders;
};

/** The line as the game writes it in its chat. */
function GameLine({ nick, look }: { nick: string; look: Look }) {
  const game = gameLook(look);
  return (
    <p className="rounded-md bg-[#0b0e11] px-3 py-2 text-left text-white">
      {game?.tag && (
        <span style={{ color: game.tag_color ?? "#aaaaaa" }}>
          [{game.tag}]{" "}
        </span>
      )}
      <span style={{ color: game?.color ?? undefined }}>{nick}</span>: Всем
      привет!
    </p>
  );
}

/** The nickname as others see it, and the heavy achievements with what each of them gives. */
export function Feats({ nick, earned, totals, look, holders }: FeatsProps) {
  const share = (code: FeatCode) =>
    earned.has(code) ? 2 : (totals[FEATS[code].metric] ?? 0) / FEATS[code].goal;
  const codes = [...FEAT_CODES].sort((a, b) => share(b) - share(a));
  const name = nick ?? "Ваш ник";
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <Card
        aria-label="Как меня видят"
        className="flex flex-col gap-3 lg:sticky lg:top-24"
      >
        <p className="text-lg font-semibold">
          <PlayerName name={name} look={look} />
        </p>
        <GameLine nick={name} look={look} />
        <p className="text-ink-muted text-sm">
          {look.title || look.color
            ? "Так вас видят на сайте и в чате игры."
            : FEAT_CODES.some((code) => earned.has(code))
              ? "Нажмите на тег или цвет ника, чтобы надеть."
              : "За каждый подвиг дают тег и цвет ника. Их видят на сайте и в чате игры."}
        </p>
      </Card>
      <ul className="grid gap-4 xl:grid-cols-2">
        {codes.map((code) => (
          <Feat
            key={code}
            code={code}
            value={totals[FEATS[code].metric] ?? 0}
            earned={earned.has(code)}
            look={look}
            holders={holders}
          />
        ))}
      </ul>
    </div>
  );
}

/** The tag of a small achievement: put on or take off. */
export function MarkTag({ code, look }: { code: AchievementCode; look: Look }) {
  if (isFeat(code)) return null;
  return (
    <WearButton code={code} part="title" on={look.title === code}>
      Тег «{ACHIEVEMENTS[code].wear}»
    </WearButton>
  );
}
