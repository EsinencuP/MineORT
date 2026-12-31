import { MoreTab, type AppLink } from "@/components/miniapp/views";
import { getCurrentUser } from "@/lib/auth/current-user";
import { pageIsOn } from "@/lib/menu";

export const metadata = { title: "Ещё" };

const PLACES: AppLink[] = [
  { href: "/social", label: "Лента", icon: "feed" },
  { href: "/social/chat", label: "Чат", icon: "chat" },
  { href: "/social/gallery", label: "Галерея", icon: "image" },
  { href: "/social/polls", label: "Голосования", icon: "poll" },
  { href: "/map", label: "Карта", icon: "map" },
  { href: "/players", label: "Игроки", icon: "users" },
  { href: "/dashboard/progress", label: "Достижения", icon: "trophy" },
];

export default async function MiniAppMore() {
  const user = await getCurrentUser();
  return (
    <MoreTab
      places={PLACES.filter((p) => pageIsOn(p.href))}
      help={[
        { href: "/guide", label: "Как играть", icon: "help" },
        { href: "/start", label: "Как подключиться", icon: "play" },
        { href: "/rules", label: "Правила", icon: "rules" },
      ]}
      staff={!!user && user.site_role !== "player"}
    />
  );
}
