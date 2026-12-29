import { toggleNotificationMuteAction } from "@/app/actions/notifications";
import { followAction } from "@/app/actions/discussions";
import { Icon } from "@/components/ui/icon";
import { PendingButton } from "./pending-button";

export function MuteControl({
  scope,
  muted,
  back,
}: {
  scope: string;
  muted: boolean;
  back: string;
}) {
  return (
    <form action={toggleNotificationMuteAction}>
      <input type="hidden" name="scope" value={scope} />
      <input type="hidden" name="return_to" value={back} />
      <input type="hidden" name="unmute" value={muted ? "1" : "0"} />
      <PendingButton variant="secondary">
        <Icon name={muted ? "bell" : "bell-off"} />
        {muted ? "Включить уведомления" : "Не уведомлять"}
      </PendingButton>
    </form>
  );
}

export function FollowControl({
  type,
  id,
  following,
  back,
}: {
  type: "author" | "guild" | "project";
  id: string;
  following: boolean;
  back: string;
}) {
  return (
    <form action={followAction}>
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="target" value={id} />
      <input type="hidden" name="return_to" value={back} />
      <input type="hidden" name="remove" value={following ? "1" : "0"} />
      <PendingButton variant="secondary">
        <Icon name={following ? "bell-off" : "bell"} />
        {following ? "Отписаться" : "Подписаться"}
      </PendingButton>
    </form>
  );
}
