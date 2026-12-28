import type { Metadata } from "next";
import Link from "next/link";
import { WorkGrid } from "@/components/players/profile-view";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { requireFlag } from "@/lib/flags";
import { withBack } from "@/lib/nav/back";
import { safely } from "@/lib/safe";
import { BUILD_CATEGORIES } from "@/lib/social/build-rules";
import { buildTile, listBuilds } from "@/lib/social/builds";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Постройки" };

export default async function BuildsPage({
  searchParams,
}: PageProps<"/social/builds">) {
  await requireFlag("ff_community_builds");
  const [sp, viewer] = await Promise.all([searchParams, getViewer()]);
  const text = (key: string) =>
    typeof sp[key] === "string" ? sp[key].slice(0, 60) : "";
  const f = {
    q: text("q"),
    category: text("category"),
    author: text("author"),
    page: Math.max(0, Number.parseInt(text("p"), 10) || 0),
  };
  const result = await safely("builds", () => listBuilds(f), null);
  const href = (over: Record<string, string>) => {
    const all = {
      q: f.q,
      category: f.category,
      author: f.author,
      p: f.page ? String(f.page) : "",
      ...over,
    };
    const u = new URLSearchParams(
      Object.entries(all).filter(([, value]) => value),
    ).toString();
    return `/social/builds${u ? `?${u}` : ""}`;
  };
  const field =
    "bg-paper text-ink border-line min-h-11 w-full rounded-xl border px-3 text-base font-normal";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
          Постройки
        </h1>
        {viewer.canPublish && (
          <ButtonLink href="/social/builds/new">Показать постройку</ButtonLink>
        )}
      </header>
      <form
        role="search"
        className="my-5 grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <label className="flex flex-col gap-1 text-sm font-medium">
          Название
          <input name="q" defaultValue={f.q} maxLength={60} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Категория
          <select name="category" defaultValue={f.category} className={field}>
            <option value="">Все</option>
            {Object.entries(BUILD_CATEGORIES).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Ник автора
          <input
            name="author"
            defaultValue={f.author}
            maxLength={16}
            className={field}
          />
        </label>
        <button
          type="submit"
          className="hover:bg-well rounded-btn min-h-11 border border-(--btn-line) px-5 font-semibold text-(--btn-ink)"
        >
          Найти
        </button>
      </form>
      <div className="mb-4 empty:hidden">
        <Notice
          error={sp.error}
          ok={sp.ok}
          okTexts={{
            deleted: "Постройка удалена.",
            hidden: "Постройка скрыта.",
          }}
        />
      </div>
      {!result ? (
        <ErrorState
          title="Не удалось загрузить постройки"
          description="Обновите страницу через минуту."
        />
      ) : result.builds.length ? (
        <WorkGrid
          works={result.builds.map((b) => {
            const tile = buildTile(b);
            return { ...tile, href: withBack(tile.href, href({})) };
          })}
        />
      ) : (
        <EmptyState
          title={
            f.q || f.category || f.author
              ? "По этим условиям построек нет"
              : "Построек пока нет"
          }
          description="Участники показывают здесь то, что построили в мире MineOrt."
        />
      )}
      {result && (f.page > 0 || result.hasMore) && (
        <nav
          aria-label="Страницы"
          className="mt-6 flex justify-between font-semibold"
        >
          {f.page > 0 ? (
            <Link
              href={href({ p: f.page > 1 ? String(f.page - 1) : "" })}
              className="underline underline-offset-4"
            >
              ← Новее
            </Link>
          ) : (
            <span />
          )}
          {result.hasMore && (
            <Link
              href={href({ p: String(f.page + 1) })}
              className="underline underline-offset-4"
            >
              Раньше →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
