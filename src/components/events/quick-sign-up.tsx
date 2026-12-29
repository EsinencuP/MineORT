import {
  joinEventAction,
  leaveEventAction,
  waitlistEventAction,
} from "@/app/actions/social";
import { PendingButton } from "@/components/social/pending-button";
import type { EventView } from "@/lib/social/events";

const small = "min-h-11 px-4 text-sm";

/** One or two buttons under an event in a list: only what this player can do now. */
export function QuickSignUp({
  event: e,
  back,
}: {
  event: EventView;
  back: string;
}) {
  if (e.cancelled || e.started || e.past) return null;
  const hidden = (
    <>
      <input type="hidden" name="event_id" value={e.id} />
      <input type="hidden" name="return_to" value={back} />
    </>
  );
  const waitlist = (action: string, text: string, main = false) => (
    <form action={waitlistEventAction}>
      {hidden}
      <input type="hidden" name="event_action" value={action} />
      <PendingButton
        variant={main ? "primary" : "ghost"}
        className={small}
        pendingText="…"
      >
        {text}
      </PendingButton>
    </form>
  );
  if (e.joined || e.requested)
    return (
      <form action={leaveEventAction}>
        {hidden}
        <PendingButton variant="ghost" className={small} pendingText="…">
          {e.joined ? "Отменить запись" : "Отозвать заявку"}
        </PendingButton>
      </form>
    );
  if (e.offeredUntil)
    return (
      <>
        {waitlist("confirm", "Занять место", true)}
        {waitlist("leave_waitlist", "Отказаться")}
      </>
    );
  if (e.waiting) return waitlist("leave_waitlist", "Выйти из очереди");
  if (
    !e.approval &&
    e.seatsLimit !== null &&
    e.attendees + e.reserved >= e.seatsLimit
  )
    return waitlist("waitlist", "Встать в очередь", true);
  return (
    <form action={joinEventAction}>
      {hidden}
      <PendingButton className={small} pendingText="…">
        {e.approval ? "Подать заявку" : "Записаться"}
      </PendingButton>
    </form>
  );
}
