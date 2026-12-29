import Link from "next/link";
import { currentRules } from "@/lib/access/store";
import { ctaFor } from "@/lib/onboarding/stage";
import { getCurrentStage } from "@/lib/onboarding/server";
import { safely } from "@/lib/safe";
import {
  getPublicServerInfo,
  unknownServerInfo,
} from "@/lib/site/server-status";
import { FeaturedRow } from "@/components/home/featured-row";
import { ServerOverview } from "@/components/home/server-overview";
import { isEnabled } from "@/lib/flags";
import { listPublicGallery } from "@/lib/social/gallery";
import { ButtonLink, circleClass } from "@/components/ui/button";
import { ArrowRight, PlayIcon } from "@/components/ui/icons";
import {
  LEAF,
  LEAF_COLORS,
  PICKAXE,
  PICKAXE_COLORS,
  PixelSprite,
} from "@/components/ui/pixel-sprite";

export const dynamic = "force-dynamic"; // reads the session and live data on every request

const SKY = "art-bg";

const WORLDS = [
  { src: "/art/meadow.webp", alt: "Луга с ветряной мельницей" },
  { src: "/art/snow.webp", alt: "Снежные горы и ели" },
  { src: "/art/cherry.webp", alt: "Вишнёвая роща на острове" },
  { src: "/art/lava.webp", alt: "Лавовая пещера" },
];

function Eyebrow({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <p id={id} className="eyebrow">
      {children}
    </p>
  );
}

export default async function Home() {
  const [stage, server, rules] = await Promise.all([
    safely("stage", getCurrentStage, "guest" as const),
    safely("server status", () => getPublicServerInfo(true), unknownServerInfo),
    safely("rules", currentRules, null),
  ]);
  const shots = isEnabled("ff_p1a")
    ? await safely("home gallery", () => listPublicGallery({}, 8), null)
    : null;
  const cta = ctaFor(stage);
  const excerpt = rules
    ? rules.body.slice(0, 280).trim() + (rules.body.length > 280 ? "…" : "")
    : null;

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section
        aria-labelledby="hero"
        className="art-bg @container relative isolate overflow-hidden rounded-t-[1.75rem]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/art/hero.webp"
          alt=""
          width={1200}
          height={952}
          decoding="async"
          className="pointer-events-none absolute -right-16 -bottom-24 -z-10 hidden w-lg opacity-40 sm:block"
        />
        <div className="relative mx-auto grid max-w-6xl items-start gap-6 px-4 pt-7 pb-8 sm:px-8 sm:py-10 @min-[47rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div>
            <Eyebrow>Сервер Minecraft</Eyebrow>
            <h1
              id="hero"
              className="font-display mt-3 text-[clamp(2.1rem,5vw,3.8rem)] leading-tight"
            >
              MineOrt V
            </h1>
            <p className="mt-3 max-w-sm text-base leading-relaxed">
              Общий мир Minecraft с проектами, постройками и событиями игроков.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <ButtonLink href={cta.href} className="min-h-14 px-8 text-base">
                {cta.label}
                <ArrowRight className="size-5" />
              </ButtonLink>
              {cta.secondary && (
                <Link
                  href={cta.secondary.href}
                  className="inline-flex items-center gap-3 text-sm font-medium"
                >
                  <span className={circleClass}>
                    <PlayIcon className="size-5" />
                  </span>
                  {cta.secondary.label}
                </Link>
              )}
            </div>
          </div>
          <ServerOverview info={server} />
        </div>
      </section>

      {/* ---------- About ---------- */}
      <section
        aria-labelledby="about"
        id="about"
        className="relative px-4 py-10 sm:px-8 lg:py-16"
      >
        <div className="grid items-center gap-14 lg:grid-cols-[1.1fr_.9fr]">
          <div className="relative pr-6 pb-28 lg:pr-0">
            <div
              className={`${SKY} ring-paper relative aspect-video overflow-hidden rounded-[1.75rem] shadow-[var(--shadow-card)] ring-4`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/community/gathering.webp"
                alt="Игроки MineOrt собрались вместе в подземелье"
                width={960}
                height={540}
                loading="lazy"
                decoding="async"
                className="size-full object-cover"
              />
            </div>
            <figure
              className={`${SKY} ring-paper absolute right-0 bottom-0 h-36 w-52 overflow-hidden rounded-3xl shadow-[var(--shadow-card)] ring-4 sm:h-40 sm:w-60 lg:right-[-1.5rem]`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/art/house.webp"
                alt="Воксельный дом на холме"
                loading="lazy"
                decoding="async"
                className="size-full object-cover"
              />
            </figure>
            <PixelSprite
              rows={LEAF}
              colors={LEAF_COLORS}
              size={6}
              className="absolute -top-4 right-2 hidden rotate-12 opacity-80 lg:block"
            />
          </div>

          <div className="border-line relative lg:border-l lg:pl-12">
            <Eyebrow>О проекте</Eyebrow>
            <h2
              id="about-title"
              className="font-pixel mt-4 text-4xl leading-tight sm:text-5xl"
            >
              Мир, который строим вместе
            </h2>
            <p className="text-ink-muted mt-5 max-w-md text-base leading-relaxed">
              Строим, исследуем и придумываем новое вместе. Вход через Telegram,
              ясные правила и допуск по приглашению или заявке.
            </p>
            <Link
              href="/guide"
              className="border-ink mt-6 inline-flex items-center gap-2 border-b-2 pb-0.5 text-sm font-semibold"
            >
              Как играть
              <ArrowRight className="size-4" />
            </Link>
            <PixelSprite
              rows={PICKAXE}
              colors={PICKAXE_COLORS}
              size={7}
              className="pointer-events-none absolute -right-2 bottom-[-3.5rem] hidden opacity-90 xl:block"
            />
          </div>
        </div>
      </section>

      {/* ---------- Worlds ---------- */}
      <section aria-labelledby="worlds-title" className="px-4 py-6 sm:px-8">
        <div className="mb-6 flex items-center gap-5">
          <span className="bg-line h-px flex-1" aria-hidden="true" />
          <h2 id="worlds-title" className="eyebrow">
            Миры сервера
          </h2>
          <span className="bg-line h-px flex-1" aria-hidden="true" />
        </div>
        <FeaturedRow items={WORLDS} />
      </section>

      {/* ---------- Community screenshots ---------- */}
      {shots && shots.items.length > 0 && (
        <section aria-labelledby="shots-title" className="px-4 pt-10 sm:px-8">
          <div className="mb-6 flex items-center gap-5">
            <span className="bg-line h-px flex-1" aria-hidden="true" />
            <h2 id="shots-title" className="eyebrow">
              Из галереи сообщества
            </h2>
            <span className="bg-line h-px flex-1" aria-hidden="true" />
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {shots.items.slice(0, 8).map((g) => (
              <li key={g.id}>
                <Link
                  href={`/social/gallery/${g.id}`}
                  className="border-line lift block overflow-hidden rounded-2xl border"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/media/${g.id}`}
                    alt={g.caption || `Скриншот игрока ${g.owner}`}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-center">
            <Link
              href="/social/gallery"
              className="text-brand-700 font-semibold underline underline-offset-4"
            >
              Открыть галерею
            </Link>
          </p>
        </section>
      )}

      {/* ---------- Quote ---------- */}
      <section
        aria-label="Девиз"
        className="relative mt-12 overflow-hidden px-4 sm:px-8"
      >
        <div className="grid items-center lg:grid-cols-[.85fr_1.15fr]">
          <figure className="relative z-10 py-6 lg:py-16">
            <span
              aria-hidden="true"
              className="font-pixel text-accent block text-6xl leading-none"
            >
              “
            </span>
            <blockquote className="font-pixel -mt-2 max-w-md text-3xl leading-tight sm:text-4xl">
              Маленькие идеи — в большие миры.
            </blockquote>
            <span aria-hidden="true" className="bg-ink mt-5 block h-px w-16" />
          </figure>
          <div className="relative -mx-4 sm:-mx-8 lg:mx-0 lg:-mr-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/art/landscape.webp"
              width={1100}
              height={671}
              loading="lazy"
              decoding="async"
              alt="Панорама: горы со снежными вершинами и лес"
              className="w-full"
              style={{
                WebkitMaskImage:
                  "linear-gradient(to right, transparent, #000 30%), linear-gradient(to bottom, #000 62%, transparent)",
                maskImage:
                  "linear-gradient(to right, transparent, #000 30%), linear-gradient(to bottom, #000 62%, transparent)",
                WebkitMaskComposite: "source-in",
                maskComposite: "intersect",
              }}
            />
          </div>
        </div>
      </section>

      {/* ---------- Rules ---------- */}
      <section aria-labelledby="rules" className="px-4 pt-12 sm:px-8">
        <div className="bg-surface border-line rounded-[1.75rem] border p-6 sm:p-8">
          <Eyebrow>Для новичков</Eyebrow>
          <h2 id="rules" className="font-pixel mt-3 text-3xl sm:text-4xl">
            Правила сервера
          </h2>
          {excerpt ? (
            <>
              <p className="text-ink-muted mt-4 max-w-2xl whitespace-pre-wrap">
                {excerpt}
              </p>
              <Link
                href="/rules"
                className="border-ink mt-5 inline-flex items-center gap-2 border-b-2 pb-0.5 text-sm font-semibold"
              >
                Читать правила полностью
                <ArrowRight className="size-4" />
              </Link>
            </>
          ) : (
            <p className="text-ink-muted mt-4">
              Правила скоро будут опубликованы.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
