import type { Metadata } from "next";
import {
  CATEGORIES,
  listPublished,
  searchPublished,
  sanitizeQuery,
} from "@/lib/guides/store";
import { withBack } from "@/lib/nav/back";
import { safely } from "@/lib/safe";
import { ButtonLink } from "@/components/ui/button";
import { Page, PageHead } from "@/components/ui/page";
import { RowLink, RowList } from "@/components/ui/row";
import { SearchForm } from "@/components/ui/search-form";
import { Tabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/states";

export const dynamic = "force-dynamic"; // reads the session and live data on every request

export const metadata: Metadata = { title: "Как играть" };

function Articles({
  items,
  back = null,
}: {
  items: { id: string; slug: string; title: string; summary: string | null }[];
  back?: string | null;
}) {
  return (
    <RowList className="max-w-3xl">
      {items.map((a) => (
        <li key={a.id}>
          <RowLink
            href={withBack(`/guide/${a.slug}`, back)}
            icon="book"
            title={a.title}
            note={a.summary}
          />
        </li>
      ))}
    </RowList>
  );
}

export default async function GuidePage({ searchParams }: PageProps<"/guide">) {
  const sp = await searchParams;
  const raw = typeof sp.q === "string" ? sp.q : "";
  const q = sanitizeQuery(raw);
  const searching = raw.trim() !== "";
  const results =
    searching && q
      ? await safely("guide search", () => searchPublished(q), [])
      : [];
  const all = searching ? [] : await safely("guide list", listPublished, []);
  // Articles opened from a search remember it, so "back" returns to the same results.
  const back = searching ? `/guide?q=${encodeURIComponent(raw.trim())}` : null;

  return (
    <Page>
      <PageHead
        title="Как играть"
        action={
          <SearchForm
            action="/guide"
            label="Например: установка"
            value={raw}
            className="w-full sm:w-80"
          />
        }
      />

      {searching ? (
        <section aria-live="polite">
          <h2 className="mb-3">Нашли по запросу «{q || raw.trim()}»</h2>
          {results.length === 0 ? (
            <EmptyState
              title="Ничего не найдено"
              description="Попробуйте другое слово."
              action={
                <ButtonLink href="/guide" variant="secondary">
                  Показать все статьи
                </ButtonLink>
              }
            />
          ) : (
            <Articles items={results} back={back} />
          )}
        </section>
      ) : all.length === 0 ? (
        <EmptyState
          title="Статьи скоро появятся"
          description="Мы готовим инструкции."
        />
      ) : (
        <Tabs
          label="Разделы"
          tabs={CATEGORIES.map((c) => ({
            id: c.id,
            label: c.title,
            items: all.filter((a) => a.category === c.id),
          }))
            .filter((c) => c.items.length > 0)
            .map(({ items, ...c }) => ({
              ...c,
              count: items.length,
              content: <Articles items={items} />,
            }))}
        />
      )}
    </Page>
  );
}
