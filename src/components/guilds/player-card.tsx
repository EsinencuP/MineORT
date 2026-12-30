import Link from "next/link";
import { PlayerName } from "@/components/players/player-name";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import type { Member } from "@/lib/community/profile";
import { withBack } from "@/lib/nav/back";
import { GuildTag } from "./guild-tag";

export function PlayerCard({ p, back }: { p: Member; back?: string }) {
  return (
    <Link
      href={withBack(`/players/${p.nickname}`, back)}
      className="border-line bg-surface hover:border-brand-600 rounded-card flex items-center gap-3 border p-3"
    >
      <MinecraftAvatar nick={p.nickname} size={48} />
      <span className="min-w-0">
        <PlayerName name={p.nickname} look={p.look} className="font-semibold" />
        {p.guild_tag && p.guild_color && (
          <span className="mt-0.5 flex items-center gap-2 text-sm">
            <GuildTag tag={p.guild_tag} color={p.guild_color} />
            <span className="text-ink-muted truncate">{p.rank_name}</span>
          </span>
        )}
      </span>
    </Link>
  );
}
