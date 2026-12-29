import Link from "next/link";

/** What the menu does not have. */
export function SiteFooter() {
  return (
    <footer className="site-chrome text-ink-muted mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-5 px-4 py-4 text-sm sm:px-8">
      <p>MineOrt V, сервер Minecraft</p>
      <Link
        href="/privacy"
        className="hover:text-ink inline-flex min-h-11 items-center underline-offset-4 hover:underline"
      >
        Конфиденциальность
      </Link>
    </footer>
  );
}
