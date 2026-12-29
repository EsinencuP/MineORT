import Link from "next/link";
import { playersNamed } from "@/lib/community/profile";
import { safely } from "@/lib/safe";
import { piecesOf, tagHref } from "@/lib/social/rich-text";
import { getViewer } from "@/lib/social/viewer";

const LINK = "text-brand-700 font-medium underline-offset-4 hover:underline";

const ownPath = (href: string) => {
  const url = new URL(href);
  const site = process.env.APP_URL && URL.parse(process.env.APP_URL)?.origin;
  return url.origin === site ? url.pathname + url.search + url.hash : null;
};

const short = (href: string) => {
  const text = href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
};

/** The words of a player: #tags lead to the feed, @names to the profile, addresses are links. */
export async function RichText({ body }: { body: string }) {
  const pieces = piecesOf(body);
  const named = pieces.filter((p) => p.kind === "player");
  // a name nobody has, or one the viewer may not open, stays plain text
  const players = named.length
    ? await safely(
        "players in a text",
        async () =>
          playersNamed(
            await getViewer(),
            named.map((p) => p.text.slice(1)),
          ),
        new Map<string, string>(),
      )
    : new Map<string, string>();
  return pieces.map(({ kind, text }, n) => {
    if (kind === "tag")
      return (
        <Link
          key={n}
          href={tagHref(text.slice(1).toLowerCase())}
          className={LINK}
        >
          {text}
        </Link>
      );
    if (kind === "player") {
      const nick = players.get(text.slice(1).toLowerCase());
      if (!nick) return text;
      return (
        <Link key={n} href={`/players/${nick}`} className={LINK}>
          {text}
        </Link>
      );
    }
    if (kind === "link") {
      const path = ownPath(text);
      return path ? (
        <Link key={n} href={path} className={`${LINK} break-all`}>
          {short(text)}
        </Link>
      ) : (
        <a
          key={n}
          href={text}
          target="_blank"
          rel="noreferrer nofollow ugc"
          className={`${LINK} break-all`}
        >
          {short(text)}
        </a>
      );
    }
    return text;
  });
}
