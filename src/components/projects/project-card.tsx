import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { withBack } from "@/lib/nav/back";
import { STATUS_LABEL, type ProjectCardData } from "@/lib/projects/store";
import { PROJECT_TONE } from "./project-view";

/** A project in the list: what it is, how far it is, whether help is needed. */
export function ProjectListCard({
  p,
  back,
}: {
  p: ProjectCardData;
  back?: string;
}) {
  return (
    <Link
      href={withBack(`/social/projects/${p.id}`, back)}
      className="border-line bg-surface hover:border-brand-600 rounded-card flex h-full gap-4 border p-3"
    >
      <span className="bg-well text-brand-700 rounded-btn flex size-24 shrink-0 items-center justify-center overflow-hidden">
        {p.coverMediaId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/media/${p.coverMediaId}?size=thumb`}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <Icon name="hammer" size={32} />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <b className="line-clamp-2 leading-snug font-semibold break-words">
          {p.title}
        </b>
        <span className="text-ink-muted truncate text-sm">
          {[p.place, p.authorName].filter(Boolean).join(", ")}
        </span>
        <ProgressBar
          value={p.progress}
          label={`Готовность: ${p.title}`}
          className="mt-auto"
        />
        <span className="flex flex-wrap items-center gap-x-2 text-sm">
          <StatusBadge tone={PROJECT_TONE[p.status]}>
            {STATUS_LABEL[p.status]}
          </StatusBadge>
          {p.openNeeds > 0 && p.status !== "done" && (
            <span className="text-ink-muted">нужно ещё {p.openNeeds}</span>
          )}
        </span>
      </span>
    </Link>
  );
}
