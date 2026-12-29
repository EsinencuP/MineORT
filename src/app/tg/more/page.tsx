import { MoreTab } from "@/components/miniapp/views";
import { getCurrentUser } from "@/lib/auth/current-user";
import { pageIsOn } from "@/lib/menu";

export const metadata = { title: "Ещё" };

const PLACES = [
  { href: "/map", label: "Карта", icon: "compass" },
  { href: "/wiki", label: "Энциклопедия", icon: "book" },
  { href: "/social", label: "Лента", icon: "campfire" },
  { href: "/social/builds", label: "Постройки", icon: "house" },
  { href: "/social/projects", label: "Проекты", icon: "anvil" },
  { href: "/social/chronicle", label: "Хроника", icon: "hourglass" },
  { href: "/social/gallery", label: "Галерея", icon: "sun" },
  { href: "/social/polls", label: "Голосования", icon: "flag" },
  { href: "/players", label: "Игроки", icon: "shield" },
  { href: "/players?tab=guilds", label: "Гильдии", icon: "castle" },
  { href: "/map/collections", label: "Подборки мест", icon: "pin" },
  { href: "/dashboard/progress", label: "Достижения", icon: "trophy" },
];

export default async function MiniAppMore() {
  const user = await getCurrentUser();
  return (
    <MoreTab
      places={PLACES.filter((p) => pageIsOn(p.href))}
      help={[
        { href: "/guide", label: "Как играть", icon: "question" },
        { href: "/start", label: "Как подключиться", icon: "portal" },
        { href: "/rules", label: "Правила", icon: "banner_white" },
      ]}
      staff={!!user && user.site_role !== "player"}
    />
  );
}
