import type { Metadata } from "next";
import Link from "next/link";
import { saveEventAction } from "@/app/actions/social";
import { EventFields } from "@/components/events/event-fields";
import { PendingButton } from "@/components/social/pending-button";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { requireUser } from "@/lib/auth/guards";
import { requireFlag } from "@/lib/flags";
import { eventFormOptions } from "@/lib/social/event-options";
import { calendarEnabled } from "@/lib/social/events";
import { getViewer } from "@/lib/social/viewer";
import { isDay } from "@/lib/site/calendar";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Новое событие" };

export default async function NewEventPage({
  searchParams,
}: PageProps<"/social/calendar/new">) {
  await requireFlag("ff_p1b_social");
  await requireUser("/social/calendar/new");
  const [sp, viewer] = await Promise.all([searchParams, getViewer()]);
  const text = (key: string) =>
    typeof sp[key] === "string" ? sp[key] : undefined;
  const chosen = {
    day: isDay(sp.date) ? sp.date : undefined,
    marker: text("marker"),
    project: text("project"),
  };
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8">
      <Breadcrumbs
        items={[
          { label: "События", href: "/social/calendar" },
          { label: "Новое событие" },
        ]}
      />
      <h1 className="my-4 text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
        Новое событие
      </h1>
      <div className="mb-4 empty:hidden">
        <Notice error={sp.error} />
      </div>
      {viewer.canPublish ? (
        <Card>
          <form action={saveEventAction} className="flex flex-col gap-4">
            <EventFields
              advanced={calendarEnabled()}
              chosen={chosen}
              {...await eventFormOptions(viewer.userId!)}
            />
            <PendingButton className="self-start" pendingText="Создаём…">
              Создать событие
            </PendingButton>
          </form>
        </Card>
      ) : (
        <p>
          События создают участники сервера.{" "}
          <Link
            href="/onboarding/minecraft"
            className="font-semibold underline underline-offset-4"
          >
            Получить допуск
          </Link>
        </p>
      )}
    </div>
  );
}
