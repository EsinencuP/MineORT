import { addCommentAction } from "@/app/actions/discussions";
import {
  readNotificationsAction,
  toggleNotificationMuteAction,
} from "@/app/actions/notifications";
import { LocalTime } from "@/components/social/local-time";
import { PendingButton } from "@/components/social/pending-button";
import { Disclosure } from "@/components/ui/disclosure";
import { Icon, type IconName } from "@/components/ui/icon";
import { Menu, type MenuEntry } from "@/components/ui/menu";
import { RowList } from "@/components/ui/row";
import { EmptyState } from "@/components/ui/states";
import { notificationLabels, type inbox } from "@/lib/community/notifications";
import { canMute, type Category } from "@/lib/community/preferences";
import { OpenLink } from "./open-link";

export type InboxItem = Awaited<ReturnType<typeof inbox>>[number];
type Reply = NonNullable<NonNullable<InboxItem["target"]>["reply"]>;

const ICON: Record<Category, IconName> = {
  news: "bell",
  game: "mail",
  events: "calendar",
  guilds: "shield",
  social: "comment",
  progress: "trophy",
  staff: "flag",
};
/** More than this is a press away. */
const FIRST = 10;

function ReplyForm({ reply, back }: { reply: Reply; back: string }) {
  return (
    <form action={addCommentAction} className="flex flex-col gap-3">
      <input type="hidden" name="return_to" value={back} />
      <input type="hidden" name="type" value={reply.type} />
      <input type="hidden" name="target" value={reply.targetId} />
      <input type="hidden" name="parent" value={reply.commentId} />
      <textarea
        aria-label="Ваш ответ"
        name="body"
        required
        maxLength={1500}
        rows={4}
        className="field w-full"
      />
      <PendingButton className="self-end">Отправить</PendingButton>
    </form>
  );
}

function menuOf(item: InboxItem, canReply: boolean, back: string) {
  const target = item.target!;
  const entries: (MenuEntry | false | undefined)[] = [
    canReply &&
      target.reply && {
        label: "Ответить",
        icon: "comment",
        dialog: <ReplyForm reply={target.reply} back={back} />,
      },
    !item.read_at && {
      label: "Прочитано",
      icon: "check",
      action: readNotificationsAction,
      fields: { return_to: back, id: item.id },
    },
    canMute(target.scope) && {
      label: "Больше не присылать об этом",
      icon: "bell-off",
      action: toggleNotificationMuteAction,
      fields: { return_to: back, scope: target.scope },
    },
  ];
  return entries.filter((entry) => !!entry);
}

/** What happened, newest first. `back` is the page the buttons return to. */
export function InboxView({
  items: all,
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
  const items = all.filter((item) => item.target);
  if (!items.length)
    return (
      <EmptyState
        title="Пока тихо"
        description="Здесь появятся приглашения, ответы и напоминания о ваших событиях."
      />
    );
  const list = (part: InboxItem[]) => (
    <RowList className="overflow-visible">
      {part.map((item) => (
        <li key={item.id} className="flex items-start gap-1 pr-1">
          <OpenLink
            id={item.id}
            unread={!item.read_at}
            href={item.target!.href}
          >
            <Icon
              name={ICON[item.category]}
              size={24}
              className={`mt-0.5 ${item.read_at ? "text-ink-muted" : "text-brand-700"}`}
            />
            <span className="min-w-0 flex-1">
              <span
                className={`block break-words ${item.read_at ? "" : "font-semibold"}`}
              >
                {item.target!.title}
              </span>
              <span className="text-ink-muted block text-sm">
                {notificationLabels[item.kind] ?? "Обновление MineOrt"},{" "}
                <LocalTime iso={item.due_at} short />
                {!item.read_at && (
                  <span className="text-brand-700 font-semibold"> новое</span>
                )}
              </span>
              {item.target!.deadline && (
                <span className="block text-sm">
                  Место до <LocalTime iso={item.target!.deadline} short />
                </span>
              )}
            </span>
          </OpenLink>
          {!brief && (
            <Menu
              label="Действия с уведомлением"
              entries={menuOf(item, canReply, back)}
              className="mt-1.5"
            />
          )}
        </li>
      ))}
    </RowList>
  );
  return (
    <div className="flex flex-col gap-2">
      {list(items.slice(0, FIRST))}
      {items.length > FIRST && (
        <Disclosure label={`Раньше, ещё ${items.length - FIRST}`}>
          {list(items.slice(FIRST))}
        </Disclosure>
      )}
    </div>
  );
}

/** Marks everything as read. */
export function ReadAll({ back }: { back: string }) {
  return (
    <form action={readNotificationsAction}>
      <input type="hidden" name="return_to" value={back} />
      <input type="hidden" name="id" value="all" />
      <PendingButton variant="secondary" pendingText="…">
        Прочитать всё
      </PendingButton>
    </form>
  );
}
