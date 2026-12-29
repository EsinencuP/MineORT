import { addCommentAction } from "@/app/actions/discussions";
import {
  readNotificationsAction,
  toggleNotificationMuteAction,
} from "@/app/actions/notifications";
import { LocalTime } from "@/components/social/local-time";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { notificationLabels, type inbox } from "@/lib/community/notifications";
import { canMute, type Category } from "@/lib/community/preferences";
import { OpenLink } from "./open-link";

export type InboxItem = Awaited<ReturnType<typeof inbox>>[number];

const ICON: Record<Category, string> = {
  news: "bell",
  game: "campfire",
  events: "bell",
  guilds: "shield",
  social: "house",
  progress: "trophy",
  staff: "shield",
};
const small = "min-h-11 px-3 text-sm";

function Reply({
  reply,
  back,
}: {
  reply: NonNullable<NonNullable<InboxItem["target"]>["reply"]>;
  back: string;
}) {
  return (
    <details className="basis-full">
      <summary className="text-brand-700 inline-flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold">
        Ответить
      </summary>
      <form
        action={addCommentAction}
        className="flex flex-col items-start gap-2 pb-2"
      >
        <input type="hidden" name="return_to" value={back} />
        <input type="hidden" name="type" value={reply.type} />
        <input type="hidden" name="target" value={reply.targetId} />
        <input type="hidden" name="parent" value={reply.commentId} />
        <textarea
          aria-label="Ваш ответ"
          name="body"
          required
          maxLength={1500}
          rows={3}
          className="border-line bg-paper w-full rounded-xl border p-3 text-base"
        />
        <PendingButton>Отправить</PendingButton>
      </form>
    </details>
  );
}

/** What happened, newest first. `back` is the page the buttons return to. */
export function InboxView({
  items,
  canReply,
  back,
  brief = false,
}: {
  items: InboxItem[];
  canReply: boolean;
  back: string;
  /** Only what happened, without buttons. */
  brief?: boolean;
}) {
  if (!items.length)
    return (
      <EmptyState
        title="Пока тихо"
        description="Здесь появятся приглашения, ответы и напоминания о ваших событиях."
      />
    );
  const returnTo = <input type="hidden" name="return_to" value={back} />;
  return (
    <div className="flex flex-col gap-3">
      {!brief && items.some((item) => !item.read_at) && (
        <form action={readNotificationsAction} className="self-end">
          {returnTo}
          <input type="hidden" name="id" value="all" />
          <PendingButton variant="ghost" className={small} pendingText="…">
            Прочитать всё
          </PendingButton>
        </form>
      )}
      <Card>
        <ul className="divide-line divide-y">
          {items.map(
            ({ target, ...item }) =>
              target && (
                <li
                  key={item.id}
                  className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 pt-3.5 first:pt-0 last:-mb-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/map/ui/markers/${ICON[item.category]}.png`}
                    alt=""
                    width={28}
                    height={28}
                    className="pixelated"
                  />
                  <OpenLink
                    id={item.id}
                    unread={!item.read_at}
                    href={target.href}
                  >
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className={item.read_at ? "" : "font-semibold"}>
                        {notificationLabels[item.kind] ?? "Обновление MineOrt"}
                      </span>
                      {!item.read_at && (
                        <span className="text-brand-700 text-sm font-semibold">
                          новое
                        </span>
                      )}
                      <span className="text-ink-muted ml-auto text-sm">
                        <LocalTime iso={item.due_at} short />
                      </span>
                    </span>
                    <span className="mt-0.5 block break-words underline decoration-(--line) underline-offset-4 group-hover:decoration-current">
                      {target.title}
                    </span>
                    {target.deadline && (
                      <span className="text-ink-muted mt-0.5 block text-sm">
                        Место до <LocalTime iso={target.deadline} short />
                      </span>
                    )}
                  </OpenLink>
                  <div className="col-start-2 -ml-3 flex min-h-2.5 flex-wrap">
                    {!brief && !item.read_at && (
                      <form action={readNotificationsAction}>
                        {returnTo}
                        <input type="hidden" name="id" value={item.id} />
                        <PendingButton
                          variant="ghost"
                          className={small}
                          pendingText="…"
                        >
                          Прочитано
                        </PendingButton>
                      </form>
                    )}
                    {!brief && canMute(target.scope) && (
                      <form action={toggleNotificationMuteAction}>
                        {returnTo}
                        <input
                          type="hidden"
                          name="scope"
                          value={target.scope}
                        />
                        <PendingButton
                          variant="ghost"
                          className={small}
                          pendingText="…"
                        >
                          Заглушить
                        </PendingButton>
                      </form>
                    )}
                    {target.reply && canReply && (
                      <Reply reply={target.reply} back={back} />
                    )}
                  </div>
                </li>
              ),
          )}
        </ul>
      </Card>
    </div>
  );
}
