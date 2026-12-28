"use client";

// The encyclopedia in the paper of the map: the same articles as on /wiki, next to the world they
// are about. A place in an article opens its marker.

import { useEffect, useState } from "react";
import { DIM_NAMES, type Dim } from "@/lib/map/dims";
import { fullDate } from "@/lib/site/dates";
import { plural } from "@/lib/site/plural";
import {
  WIKI,
  WIKI_GROUPS,
  wikiEntry,
  type WikiEntry,
} from "@/lib/wiki/catalogue";
import type { WikiFacts } from "@/lib/wiki/facts";
import { toolIcon, type AtlasTheme } from "./atlas-theme";
import { IconButton, Panel, TextButton } from "./atlas-ui";

type Article = {
  about: string;
  take: string;
  places: { id: string; name: string }[];
};

const soft = { color: "var(--ink-soft)" } as const;
const gap = (n: number) => `calc(var(--g) * ${n})`;

/** Who has been there: the same lines in the panel and on the card of a marker. */
export function WikiFactLines({ facts }: { facts: WikiFacts | null }) {
  if (!facts) return <div style={soft}>На сервере здесь ещё не были.</div>;
  return (
    <div style={soft}>
      <div>
        Открыто {fullDate(facts.firstAt)}
        {facts.finder && `, ${facts.finder}`}
      </div>
      <div>
        {plural(
          facts.visitors,
          "игрок побывал",
          "игрока побывали",
          "игроков побывали",
        )}
        {facts.mineAt && ", вы тоже"}
      </div>
    </div>
  );
}

function ArticleView(props: {
  entry: WikiEntry;
  facts: WikiFacts | null | undefined;
  onPlace: (id: string) => void;
}) {
  const { entry } = props;
  const [article, setArticle] = useState<Article | "error" | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/map/wiki?code=${entry.code}`, { signal: controller.signal })
      .then((r): Promise<Article | "error"> | "error" =>
        r.ok ? r.json() : "error",
      )
      .catch(() => "error" as const)
      .then((body) => !controller.signal.aborted && setArticle(body));
    return () => controller.abort();
  }, [entry.code]);
  return (
    <>
      <div className="flex items-center" style={{ gap: gap(5) }}>
        <span
          className="atlas-inset grid flex-none place-items-center"
          style={{ width: gap(26), height: gap(26) }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/map/ui/markers/${entry.icon}.png`}
            alt=""
            style={{ width: gap(20), height: gap(20) }}
          />
        </span>
        <div className="min-w-0">
          <div className="break-words">{entry.name}</div>
          <div style={soft}>{DIM_NAMES[entry.dim]}</div>
        </div>
      </div>
      {props.facts !== undefined && (
        <div style={{ marginTop: gap(4) }}>
          <WikiFactLines facts={props.facts} />
        </div>
      )}
      {article === null && (
        <p role="status" style={{ ...soft, marginTop: gap(4) }}>
          Загрузка…
        </p>
      )}
      {article === "error" && (
        <p role="alert" style={{ marginTop: gap(4) }}>
          Не удалось открыть статью.
        </p>
      )}
      {article && article !== "error" && (
        <>
          <p style={{ marginTop: gap(4) }}>{article.about}</p>
          <h3 style={{ ...soft, marginTop: gap(5) }}>Что взять</h3>
          <p>{article.take}</p>
          <h3 style={{ ...soft, marginTop: gap(5) }}>Где на карте</h3>
          {article.places.length === 0 && (
            <p>
              Пока не отмечено. Свяжите свою метку со статьёй в её настройках.
            </p>
          )}
          {article.places.map((place) => (
            <button
              key={place.id}
              type="button"
              className="atlas-text-btn w-full"
              style={{ marginTop: gap(2) }}
              onClick={() => props.onPlace(place.id)}
            >
              <span className="truncate">{place.name}</span>
            </button>
          ))}
        </>
      )}
      <a
        href={`/wiki/${entry.code}?back=${encodeURIComponent("/map")}`}
        className="atlas-text-btn"
        style={{ marginTop: gap(6) }}
      >
        Статья на сайте
      </a>
    </>
  );
}

export function WikiPanel(props: {
  theme: AtlasTheme;
  g: number;
  left: number;
  width: number;
  dim: Dim;
  /** The open article, null for the list. */
  code: string | null;
  onCode: (code: string | null) => void;
  onPlace: (markerId: string) => void;
  onClose: () => void;
}) {
  const { theme, g } = props;
  const u = (n: number) => `${n * g}px`;
  const [facts, setFacts] = useState<Record<string, WikiFacts> | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    // the articles are complete without it, so a failure is not shown
    fetch("/api/map/wiki", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { facts: Record<string, WikiFacts> } | null) => {
        if (body && !controller.signal.aborted) setFacts(body.facts);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const entry = wikiEntry(props.code);
  const q = query.toLowerCase().trim();
  const found = WIKI.filter((e) =>
    q ? e.name.toLowerCase().includes(q) : e.dim === props.dim,
  );
  return (
    <Panel
      className="flex flex-col"
      role="region"
      aria-label="Энциклопедия"
      style={{
        left: u(props.left),
        top: u(6),
        bottom: u(6),
        width: u(props.width),
        padding: `${u(4)} ${u(7)} ${u(6)}`,
        zIndex: 1,
      }}
    >
      <div className="atlas-title" style={{ marginBottom: u(5) }}>
        Энциклопедия
      </div>
      <div className="absolute" style={{ right: u(4), top: u(4) }}>
        <IconButton
          theme={theme}
          icon="close"
          label="Закрыть энциклопедию"
          size={13}
          onClick={props.onClose}
        />
      </div>
      {entry ? (
        <>
          <TextButton
            theme={theme}
            icon="left"
            onClick={() => props.onCode(null)}
          >
            Все статьи
          </TextButton>
          <div
            className="atlas-scroll min-h-0 flex-1"
            style={{ marginTop: u(5) }}
          >
            <ArticleView
              key={entry.code}
              entry={entry}
              facts={facts ? (facts[entry.code] ?? null) : undefined}
              onPlace={props.onPlace}
            />
          </div>
        </>
      ) : (
        <>
          <label
            className="atlas-inset flex flex-none items-center"
            style={{ height: u(14), gap: u(3), padding: `0 ${u(2)}` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={toolIcon(theme, "zoom_in")}
              alt=""
              style={{ width: u(10), height: u(10) }}
            />
            <input
              className="atlas-input"
              placeholder="Биом или строение…"
              aria-label="Поиск по энциклопедии"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div
            className="atlas-scroll min-h-0 flex-1"
            style={{ marginTop: u(4) }}
          >
            {found.length === 0 && (
              <p style={{ ...soft, padding: u(3) }}>Ничего не найдено.</p>
            )}
            {Object.entries(WIKI_GROUPS).map(([group, title]) => {
              const entries = found.filter((e) => e.group === group);
              if (!entries.length) return null;
              return (
                <section key={group} style={{ marginBottom: u(4) }}>
                  <h3 className="atlas-section">{title}</h3>
                  {entries.map((e) => (
                    <button
                      key={e.code}
                      type="button"
                      className="atlas-row flex w-full items-center text-left"
                      style={{
                        minHeight: u(18),
                        gap: u(3),
                        padding: `${u(1)} ${u(2)}`,
                      }}
                      onClick={() => props.onCode(e.code)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/map/ui/markers/${e.icon}.png`}
                        alt=""
                        style={{ width: u(14), height: u(14) }}
                      />
                      <span className="min-w-0 flex-1 break-words">
                        {e.name}
                      </span>
                      {facts?.[e.code]?.mineAt && (
                        <span style={{ color: "var(--gold)" }} title="Вы были">
                          ✓<span className="sr-only">вы были</span>
                        </span>
                      )}
                    </button>
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}
    </Panel>
  );
}
