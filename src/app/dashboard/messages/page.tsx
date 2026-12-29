import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { MessagesView } from "@/components/community/messages-view";
import { Page, PageTitle } from "@/components/ui/page";
import { isConfirmedPlayer } from "@/lib/community/player";
import { listSms, smsEnabled } from "@/lib/community/sms";
import { authorsOf } from "@/lib/social/authors";
import { getViewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";

export const metadata = { title: "Личные сообщения" };

const CRUMBS = [
  { label: "Личный кабинет", href: "/dashboard" },
  { label: "Сообщения" },
];

export default async function MessagesPage({
  searchParams,
}: PageProps<"/dashboard/messages">) {
  if (!smsEnabled()) notFound();
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login?return_to=%2Fdashboard%2Fmessages");
  if (!viewer.canPublish) notFound();
  if (!(await isConfirmedPlayer(viewer.userId)))
    return (
      <Page narrow crumbs={CRUMBS}>
        <PageTitle>Личные сообщения</PageTitle>
        <p className="mt-2">
          Они открываются после первого входа в игру: зайдите на сервер под
          своим ником и введите в кабинете код из чата.
        </p>
      </Page>
    );
  const feedback = await searchParams;
  const nick =
    typeof feedback.with === "string" && /^\w{3,16}$/.test(feedback.with)
      ? feedback.with
      : undefined;
  const [messages, prefs, contacts] = await Promise.all([
    listSms(viewer.userId, nick),
    db()
      .from("sms_preferences")
      .select("receive_mode")
      .eq("user_id", viewer.userId)
      .maybeSingle(),
    db()
      .from("sms_contacts")
      .select("contact_id, relation")
      .eq("owner_id", viewer.userId)
      .limit(100),
  ]);
  if (prefs.error || contacts.error)
    throw new Error("sms settings lookup failed");
  const names = await authorsOf(contacts.data.map((row) => row.contact_id));
  return (
    <Page
      crumbs={CRUMBS}
      feedback={feedback}
      okTexts={{
        sent: "Сообщение отправлено.",
        saved: "Настройки сохранены.",
        reported: "Жалоба отправлена.",
      }}
    >
      <MessagesView
        nick={nick}
        operation={randomUUID()}
        mode={prefs.data?.receive_mode ?? "limited"}
        messages={messages.map((m) => ({
          id: m.id,
          incoming: m.recipient_id === viewer.userId,
          body: m.body,
          created_at: m.created_at,
          peer: m.peer ?? null,
        }))}
        contacts={contacts.data.flatMap((c) => {
          const known = names.get(c.contact_id)?.nick;
          return known ? [{ nick: known, relation: c.relation }] : [];
        })}
      />
    </Page>
  );
}
