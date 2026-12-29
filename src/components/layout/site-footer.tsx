import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-chrome border-line text-ink-muted mx-4 mt-10 flex flex-wrap items-center justify-between gap-3 border-t py-6 text-sm sm:mx-8">
      <p>MineOrt V · сообщество Minecraft</p>
      <nav aria-label="Служебные ссылки" className="flex flex-wrap gap-x-5">
        <Link
          href="/rules"
          className="hover:text-ink inline-flex min-h-11 items-center underline-offset-4 hover:underline"
        >
          Правила
        </Link>
        <Link
          href="/guide"
          className="hover:text-ink inline-flex min-h-11 items-center underline-offset-4 hover:underline"
        >
          Как играть
        </Link>
        <Link
          href="/start"
          className="hover:text-ink inline-flex min-h-11 items-center underline-offset-4 hover:underline"
        >
          Подключение
        </Link>
      </nav>
    </footer>
  );
}
