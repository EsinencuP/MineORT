// What people write in posts and comments: words, #tags, @players and web addresses.

export type Piece = { kind: "text" | "tag" | "player" | "link"; text: string };

const WORD = String.raw`\p{L}\p{N}_`;
const TAG = String.raw`(?=[\p{N}_]*\p{L})[${WORD}]{2,30}`;
const PIECES = new RegExp(
  String.raw`https?:\/\/[^\s<>"«»]+|(?<![${WORD}/&#@.])(?:#${TAG}|@[A-Za-z0-9_]{3,16})(?![${WORD}])`,
  "gu",
);
const ONE_TAG = new RegExp(`^#?(${TAG})$`, "u");

/** The full stop after an address belongs to the sentence, not to the address. */
const address = (raw: string) => raw.replace(/[.,!?;:)\]]+$/, "");

export function piecesOf(body: string): Piece[] {
  const pieces: Piece[] = [];
  let at = 0;
  for (const match of body.matchAll(PIECES)) {
    const link = match[0].startsWith("http");
    const text = link ? address(match[0]) : match[0];
    if (link && !URL.canParse(text)) continue;
    if (match.index > at)
      pieces.push({ kind: "text", text: body.slice(at, match.index) });
    pieces.push({
      kind: link ? "link" : text[0] === "#" ? "tag" : "player",
      text,
    });
    at = match.index + text.length;
  }
  if (at < body.length) pieces.push({ kind: "text", text: body.slice(at) });
  return pieces;
}

/** "#Ледяная_дорога" → "ледяная_дорога"; null for anything that is not a tag. */
export const cleanTag = (raw: unknown) =>
  (typeof raw === "string" && ONE_TAG.exec(raw.trim())?.[1].toLowerCase()) ||
  null;

/** The tags of a text, each one once. */
export const tagsIn = (body: string) => [
  ...new Set(
    piecesOf(body)
      .filter((p) => p.kind === "tag")
      .map((p) => p.text.slice(1).toLowerCase()),
  ),
];

export const tagHref = (tag: string) =>
  `/social?tag=${encodeURIComponent(tag)}`;
