import Link from "next/link";
import { respondInvitationAction } from "@/app/actions/guilds";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import { GuildTag } from "./guild-tag";

type G = { slug: string; name: string; tag: string; color: string };
export type MyGuild = G & { rankName: string; level: number };
export type GuildInvitation = { id: string; expiresAt: string; guild: G };

/** The guild of the player in one line. */
export function GuildCard({ guild }: { guild: MyGuild }) {
  return (
    <Card
      aria-label="Моя гильдия"
      className="hover:bg-well relative flex items-center gap-3"
    >
      <GuildTag tag={guild.tag} color={guild.color} className="text-base" />
      <div className="min-w-0">
        <Link
          href={`/guilds/${guild.slug}`}
          className="font-semibold after:absolute after:inset-0"
        >
          {guild.name}
        </Link>
        <p className="text-ink-muted text-sm">Ваш ранг: {guild.rankName}</p>
      </div>
    </Card>
  );
}

/** Invitations that wait for an answer. */
export function GuildInvitations({
  invitations,
  back,
}: {
  invitations: GuildInvitation[];
  /** The page that shows them. */
  back: string;
}) {
  return invitations.map((i) => (
    <Card
      key={i.id}
      className="border-brand-600 flex flex-wrap items-center gap-x-4 gap-y-3"
    >
      <GuildTag tag={i.guild.tag} color={i.guild.color} />
      <p className="min-w-48 flex-1">
        Вас приглашают в гильдию <strong>{i.guild.name}</strong>
        <span className="text-ink-muted block text-sm">
          Ответить можно до {new Date(i.expiresAt).toLocaleDateString("ru-RU")}
        </span>
      </p>
      <form action={respondInvitationAction} className="flex flex-wrap gap-2">
        <input type="hidden" name="invitation_id" value={i.id} />
        <input type="hidden" name="return_to" value={back} />
        <PendingButton name="decision" value="accept" pendingText="…">
          Принять
        </PendingButton>
        <PendingButton
          variant="ghost"
          name="decision"
          value="decline"
          pendingText="…"
        >
          Отклонить
        </PendingButton>
      </form>
    </Card>
  ));
}
