import type { Metadata } from "next";
import { saveEventAction } from "@/app/actions/social";
import { EventFields } from "@/components/events/event-fields";
import { NewPlanTabs } from "@/components/plans/new-plan-tabs";
import { PendingButton } from "@/components/social/pending-button";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KeepForm } from "@/components/ui/keep-form";
import { Page, PageHead } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";
import { requireUser } from "@/lib/auth/guards";
import { isEnabled, requireFlag } from "@/lib/flags";
import { eventFormOptions } from "@/lib/social/event-options";
import { calendarEnabled } from "@/lib/social/events";
import { getViewer } from "@/lib/social/viewer";
import { isDay } from "@/lib/site/calendar";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Новый план" };

export default async function NewEventPage({
  searchParams,
}: PageProps<"/social/calendar/new">) {
  await requireFlag("ff_p1b_social");
  await requireUser("/social/calendar/new");
  const [sp, viewer] = await Promise.all([searchParams, getViewer()]);
  const text = (key: string) =>
    typeof sp[key] === "string" ? sp[key] : undefined;
  const chosen = {
    title: text("title"),
    day: isDay(sp.date) ? sp.date : undefined,
    marker: text("marker"),
    project: text("project"),
  };
  return (
    <Page
      narrow
      up={{ label: "Планы", href: "/social/calendar" }}
      feedback={{ error: sp.error }}
    >
      <PageHead title="Новый план" />
      {isEnabled("ff_p1a") && <NewPlanTabs current="event" />}
      {viewer.canPublish ? (
        <Card>
          <KeepForm action={saveEventAction} className="flex flex-col gap-4">
            <EventFields
              advanced={calendarEnabled()}
              chosen={chosen}
              {...await eventFormOptions(viewer.userId!)}
            />
            <PendingButton className="self-start" pendingText="Создаём…">
              Создать событие
            </PendingButton>
          </KeepForm>
        </Card>
      ) : (
        <EmptyState
          title="Планы создают участники сервера"
          action={
            <ButtonLink href="/onboarding/minecraft">
              Получить доступ
            </ButtonLink>
          }
        />
      )}
    </Page>
  );
}
