"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import type { MarkerLinks as Links } from "@/lib/map/marker-links";
import { shortDate } from "@/lib/site/dates";
import { WikiFactLines } from "./wiki-panel";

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

const MARK = { done: "✓", now: "›", todo: "·" } as const;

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
      {links.projects.map((p) => (
        <Section key={p.id} title="Проект">
          <Line
            href={`/social/projects/${p.id}${back}`}
            title={p.title}
            note={p.status}
          />
          {p.stages.length > 0 && (
            <ol style={{ marginTop: "calc(var(--g) * 3)" }}>
              {p.stages.map((s, n) => (
                <li
                  key={n}
                  style={{
                    color: s.status === "todo" ? "var(--ink-soft)" : "",
                  }}
                >
                  {MARK[s.status]} {s.title}
                  {s.note && (
                    <span
                      className="block"
                      style={{ color: "var(--ink-soft)" }}
                    >
                      {s.note}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          )}
          {p.needs.length > 0 && (
            <dl
              className="grid grid-cols-[1fr_auto]"
              style={{
                marginTop: "calc(var(--g) * 3)",
                columnGap: "calc(var(--g) * 4)",
              }}
            >
              <dt className="col-span-2" style={{ color: "var(--ink-soft)" }}>
                Не хватает
              </dt>
              {p.needs.map((need, n) => (
                <Fragment key={n}>
                  <dt className="break-words">{need.title}</dt>
                  <dd>{need.amount}</dd>
                </Fragment>
              ))}
            </dl>
          )}
        </Section>
      ))}
      {links.events.length > 0 && (
        <Section title="Скоро здесь">
          {links.events.map((e) => (
            <Line
              key={e.id}
              href={`/social/calendar/${e.id}${back}`}
              title={e.title}
              note={shortDate(e.startsAt)}
            />
          ))}
        </Section>
      )}
      {links.wiki && (
        <Section title="Энциклопедия">
          <Line
            href={`/wiki/${links.wiki.code}${back}`}
            title={links.wiki.name}
          />
          <p style={{ marginTop: "calc(var(--g) * 3)" }}>{links.wiki.about}</p>
          <h4
            style={{
              color: "var(--ink-soft)",
              marginTop: "calc(var(--g) * 3)",
            }}
          >
            Что взять
          </h4>
          <p style={{ marginBottom: "calc(var(--g) * 3)" }}>
            {links.wiki.take}
          </p>
          <WikiFactLines facts={links.wiki.facts} />
        </Section>
      )}
      {links.guests && (
        <Section title="Книга гостей">
          {links.guests.map((g, n) => (
            <p key={n} className="break-words">
              <span style={{ color: "var(--ink-soft)" }}>{g.author}:</span>{" "}
              {g.body}
            </p>
          ))}
          <a
            href={`/social/discussion/marker/${id}`}
            className="atlas-text-btn w-full"
            style={{ marginTop: "calc(var(--g) * 3)" }}
          >
            {links.guests.length > 0 ? "Вся книга" : "Оставить запись"}
          </a>
        </Section>
      )}
      {(links.posts.length > 0 || links.canTell) && (
        <Section title="В ленте">
          {links.posts.map((p) => (
            <Line
              key={p.id}
              href={`/social/post/${p.id}`}
              title={p.body}
              note={p.author}
            />
          ))}
          {links.canTell && (
            <a
              href={`/social?about=${encodeURIComponent(`/map?m=${id}`)}#post-body`}
              className="atlas-text-btn w-full"
              style={{ marginTop: "calc(var(--g) * 3)" }}
            >
              Рассказать в ленте
            </a>
          )}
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
