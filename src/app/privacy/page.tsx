import type { Metadata } from "next";
import { Page, PageHead } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/status-badge";

export const metadata: Metadata = { title: "Политика конфиденциальности" };

const ITEMS: { title: string; text: string }[] = [
  {
    title: "Аккаунт и привязки",
    text: "Числовой Telegram ID, имя и @username из Telegram, игровой ник, статус допуска. Идентификатором служит Telegram ID, а не @username.",
  },
  {
    title: "Журналы и IP",
    text: "События безопасности (входы, отказы, подозрительные попытки) хранятся 180 дней, IP-адрес в них стирается через 30 дней. Журнал действий администрации хранится 1 год, события игрового сервера — 90 дней, уведомления — 180 дней.",
  },
  { title: "Согласия", text: "Факт и версия принятых правил сервера." },
  {
    title: "Положение на карте",
    text: "Участники сообщества видят ваше положение в игре в реальном времени. В настройках профиля можно ограничить видимость своей гильдией. Полностью скрыть положение нельзя: оно всегда доступно администраторам и модераторам. Другие участники видят недавние пути с двухминутной задержкой и с учётом тех же настроек. Точки старше семи дней удаляются ежедневной очисткой.",
  },
  {
    title: "Удаление аккаунта",
    text: "Профиль удаляется сразу, привязка Telegram разрывается. Остаётся только хэш Telegram ID (без самого ID): 30 дней при обычном удалении и на срок бана, если аккаунт был заблокирован.",
  },
  {
    title: "Что мы не делаем",
    text: "Не просим пароль от Telegram, не публикуем Telegram ID и IP, не передаём данные рекламным сервисам.",
  },
];

export default function PrivacyPage() {
  return (
    <Page narrow>
      <PageHead title="Политика конфиденциальности">
        <StatusBadge tone="warn">
          Черновик: текст утверждает владелец проекта
        </StatusBadge>
      </PageHead>
      <dl className="flex flex-col gap-5">
        {ITEMS.map((i) => (
          <div key={i.title}>
            <dt>
              <h2>{i.title}</h2>
            </dt>
            <dd className="mt-1 max-w-[68ch]">{i.text}</dd>
          </div>
        ))}
      </dl>
    </Page>
  );
}
