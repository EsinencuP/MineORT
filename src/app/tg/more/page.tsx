import { MoreTab, type AppLink } from "@/components/miniapp/views";
import { getCurrentUser } from "@/lib/auth/current-user";
import { pageIsOn } from "@/lib/menu";

export const metadata = { title: "Ещё" };

const PLACES: AppLink[] = [
  { href: "/map", label: "Карта", icon: "map" },
  { href: "/wiki", label: "Энциклопедия", icon: "book" },
  { href: "/social", label: "Лента", icon: "feed" },
  { href: "/social/builds", label: "Постройки", icon: "cube" },
  { href: "/social/projects", label: "Проекты", icon: "hammer" },
  { href: "/social/chronicle", label: "Хроника", icon: "hourglass" },
  { href: "/social/gallery", label: "Галерея", icon: "image" },
  { href: "/social/polls", label: "Голосования", icon: "poll" },
  { href: "/players", label: "Игроки", icon: "users" },
  { href: "/players?tab=guilds", label: "Гильдии", icon: "shield" },
  { href: "/map/collections", label: "Подборки мест", icon: "layers" },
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
