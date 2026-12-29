import type { Metadata } from "next";
import { ProjectListCard } from "@/components/projects/project-card";
import { ButtonLink } from "@/components/ui/button";
import { Page, PageHead } from "@/components/ui/page";
import { Pager } from "@/components/ui/pager";
import { SearchForm } from "@/components/ui/search-form";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import { requireFlag } from "@/lib/flags";
import { listProjects, STATUS_LABEL } from "@/lib/projects/store";
import { safely } from "@/lib/safe";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Проекты" };

const OK_TEXTS = { cancelled: "Проект закрыт." };
const FILTERS = [
  ["", "Все"],
  ["recruiting", STATUS_LABEL.recruiting],
  ["in_progress", STATUS_LABEL.in_progress],
  ["done", STATUS_LABEL.done],
] as const;

export default async function ProjectsPage({
  searchParams,
}: PageProps<"/social/projects">) {
  await requireFlag("ff_p1a");
  const sp = await searchParams;
  const viewer = await getViewer();
  const status = typeof sp.status === "string" ? sp.status : "";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const mine = sp.mine === "1" && !!viewer.userId;
  const page = Math.max(0, Number.parseInt(String(sp.p ?? "0"), 10) || 0);
  const result = await safely(
    "projects",
    () => listProjects(viewer, { status, q, mine, page }),
    null,
  );
  const href = (over: Record<string, string | number>) => {
    const u = new URLSearchParams();
    const all: Record<string, string | number> = {
      status,
      q,
      mine: mine ? "1" : "",
      p: page,
      ...over,
    };
    for (const [k, v] of Object.entries(all))
      if (v !== "" && v !== 0) u.set(k, String(v));
    const s = u.toString();
    return `/social/projects${s ? `?${s}` : ""}`;
  };

  return (
    <Page feedback={sp} okTexts={OK_TEXTS}>
      <PageHead
        title="Проекты"
        action={
          viewer.canPublish && (
            <ButtonLink href="/social/projects/new">Новый проект</ButtonLink>
          )
        }
      />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <TabLinks
          label="Какие проекты"
          items={[
            ...FILTERS.map(([id, label]) => ({
              label,
              href: href({ status: id, mine: "", p: 0 }),
              current: status === id && !mine,
            })),
            ...(viewer.userId
              ? [
                  {
                    label: "Мои",
                    href: href({ mine: "1", status: "", p: 0 }),
                    current: mine,
                  },
                ]
              : []),
          ]}
        />
        <SearchForm
          action="/social/projects"
          label="Название проекта"
          value={q}
          keep={{ status, mine: mine ? "1" : "" }}
          className="w-full sm:w-80"
        />
      </div>
      <div className="flex flex-col gap-4">
        {result === null ? (
          <ErrorState
            title="Не удалось загрузить проекты"
            description="Обновите страницу через минуту."
          />
        ) : result.projects.length === 0 ? (
          <EmptyState
            title={
              mine
                ? "У вас пока нет проектов"
                : q || status
                  ? "По выбранным условиям проектов нет"
                  : "Проектов пока нет"
            }
            description={
              viewer.canPublish
                ? "Опишите, что строите и что для этого нужно."
                : "Как только появятся проекты, они будут здесь."
            }
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {result.projects.map((p) => (
              <li key={p.id}>
                <ProjectListCard p={p} back={href({})} />
              </li>
            ))}
          </ul>
        )}
        <Pager
          newer={page > 0 && href({ p: page - 1 })}
          older={result?.hasMore && href({ p: page + 1 })}
        />
      </div>
    </Page>
  );
}
