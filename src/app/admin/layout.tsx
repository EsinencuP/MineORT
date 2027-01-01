import { AdminNav } from "@/components/admin/admin-nav";
import { requireStaff } from "@/lib/auth/guards";
import { isEnabled } from "@/lib/flags";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // The layout must not redirect to /admin/security itself (that page lives under it): each page checks TOTP.
  const user = await requireStaff(undefined, { allowWithoutTotp: true });
  const isAdmin = user.site_role === "admin";
  const links = [
    { href: "/admin/applications", label: "Заявки" },
    { href: "/admin/moderation", label: "Модерация" },
    ...(isAdmin
      ? [
          { href: "/admin/players", label: "Игроки" },
          ...(isEnabled("ff_invitations")
            ? [{ href: "/admin/invitations", label: "Приглашения" }]
            : []),
          ...(isEnabled("ff_p1b_guilds")
            ? [{ href: "/admin/guilds", label: "Гильдии" }]
            : []),
          { href: "/admin/rules", label: "Правила" },
          { href: "/admin/guides", label: "Гайдбук" },
          { href: "/admin/audit", label: "Аудит" },
          { href: "/admin/bridge", label: "Сервер" },
          { href: "/admin/system", label: "Состояние" },
        ]
      : []),
    { href: "/admin/security", label: "Безопасность" },
  ];
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-6 sm:px-8">
      <AdminNav links={links} />
      {children}
    </div>
  );
}
