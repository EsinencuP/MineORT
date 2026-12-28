"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { MarkerLinks as Links } from "@/lib/map/marker-links";
import { shortDate } from "@/lib/site/dates";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: "calc(var(--g) * 4)" }}>
      <h3 style={{ color: "var(--ink-soft)" }}>{title}</h3>
      {children}
    </section>
  );
}

/** A line of the card that opens a page of the site. */
function Line({
  href,
  image,
  title,
  note,
}: {
  href: string;
  image?: string | null;
  title: string;
  note?: string;
}) {
  return (
    <a
      href={href}
      className="atlas-inset flex items-center hover:border-(--gold)"
      style={{
        gap: "calc(var(--g) * 3)",
        padding: "calc(var(--g) * 2)",
        marginTop: "calc(var(--g) * 2)",
      }}
    >
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          className="flex-none object-cover"
          style={{
            width: "calc(var(--g) * 22)",
            height: "calc(var(--g) * 16)",
          }}
        />
      )}
      <span className="min-w-0">
        <span className="block break-words underline">{title}</span>
        {note && (
          <span className="block" style={{ color: "var(--ink-soft)" }}>
            {note}
          </span>
        )}
      </span>
    </a>
  );
}

/** What the site has about the place of this marker, in the paper of the map. */
export function MarkerLinks({ id }: { id: string }) {
  const [links, setLinks] = useState<Links | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // the card is complete without it, so a failure is not shown
    fetch(`/api/map/markers/${id}/links`, { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Links>) : null))
      .then((body) => !controller.signal.aborted && setLinks(body))
      .catch(() => undefined);
    return () => controller.abort();
  }, [id]);

  if (!links) return null;
  const back = `?back=${encodeURIComponent(`/map?m=${id}`)}`;
  return (
    <div className="atlas-scroll min-h-0 overflow-y-auto">
      {links.builds.length > 0 && (
        <Section title={links.builds.length > 1 ? "Постройки" : "Постройка"}>
          {links.builds.map((b) => (
            <Line
              key={b.id}
              href={`/social/builds/${b.id}${back}`}
              image={b.image && `/api/media/${b.image}?size=thumb`}
              title={b.title}
              note={b.authors.join(", ")}
            />
          ))}
        </Section>
      )}
      {links.events.length > 0 && (
        <Section title="Скоро здесь">
          {links.events.map((e) => (
            <Line
              key={e.id}
              href={`/social/calendar/${e.id}`}
              title={e.title}
              note={shortDate(e.startsAt)}
            />
          ))}
        </Section>
      )}
      {links.canAddBuild && links.builds.length === 0 && (
        <a
          href={`/social/builds/new?marker=${id}`}
          className="atlas-text-btn w-full"
          style={{ marginTop: "calc(var(--g) * 4)" }}
        >
          Показать постройку
        </a>
      )}
    </div>
  );
}
