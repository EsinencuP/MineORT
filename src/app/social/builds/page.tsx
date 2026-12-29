import type { Metadata } from "next";
import { WorkGrid } from "@/components/players/profile-view";
import { ButtonLink } from "@/components/ui/button";
import { AuthorFilter, GalleryTabs } from "@/components/social/gallery-tabs";
import { Page, PageHead } from "@/components/ui/page";
import { Pager } from "@/components/ui/pager";
import { SearchForm } from "@/components/ui/search-form";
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

  return (
    <Page
      feedback={sp}
      okTexts={{ deleted: "Постройка удалена.", hidden: "Постройка скрыта." }}
    >
      <PageHead
        title="Галерея"
        action={
          viewer.canPublish && (
            <ButtonLink href="/social/builds/new">
              Показать постройку
            </ButtonLink>
          )
        }
      />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <GalleryTabs current="builds" canPublish={viewer.canPublish} />
        <SearchForm
          action="/social/builds"
          label="Название постройки"
          value={f.q}
          keep={{ author: f.author }}
          className="w-full lg:w-auto"
        >
          <select
            name="category"
            defaultValue={f.category}
            aria-label="Категория"
            className="field min-h-11"
          >
            <option value="">Все категории</option>
            {Object.entries(BUILD_CATEGORIES).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </SearchForm>
      </div>
      <AuthorFilter author={f.author} clear={href({ author: "", p: "" })} />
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
              ? "Ничего не нашли"
              : "Построек пока нет"
          }
          description="Здесь появится то, что игроки построили в мире."
        />
      )}
      <Pager
        newer={f.page > 0 && href({ p: f.page > 1 ? String(f.page - 1) : "" })}
        older={result?.hasMore && href({ p: String(f.page + 1) })}
      />
    </Page>
  );
}
