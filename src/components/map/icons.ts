// The marker icons: what they are called, their groups and the search. The list and the pictures are
// made by scripts/build-map-icons.mjs from art-src/map-icons.
import list from "./icons.json";

export type IconInfo = {
  id: string;
  ru: string;
  en: string;
  group: string;
  /** Other words somebody may look for it by. */
  tags?: string;
};

export const ICONS: IconInfo[] = list.icons;
export const ICON_GROUPS: { id: string; ru: string }[] = list.groups;

const BY_ID = new Map(ICONS.map((i) => [i.id, i]));
export const iconName = (id: string) => BY_ID.get(id)?.ru ?? id;
export const iconGroup = (id: string) =>
  BY_ID.get(id)?.group ?? ICON_GROUPS[0].id;

const plain = (text: string) => text.toLowerCase().replaceAll("ё", "е");
const NAMES = new Map(ICONS.map((i) => [i.id, plain(`${i.ru} ${i.en}`)]));

/**
 * Icons that hold every word of the query, in the name, the id or the other words. Those whose name
 * begins with it come first, then those named so, then the rest. The ending of a longer Russian word
 * is ignored: "зелёная крыша" finds "с зелёной крышей".
 */
export function searchIcons(query: string): IconInfo[] {
  const words = plain(query)
    .split(/\s+/)
    .filter(Boolean)
    .map((w) =>
      w.length >= 4
        ? w.replace(/(ий|ый|ой|ая|яя|ое|ее|ые|ие|[аяыиуюеь])$/, "")
        : w,
    );
  if (!words.length) return ICONS;
  const rank = ({ id }: IconInfo) => {
    const name = NAMES.get(id)!;
    if (name.startsWith(words[0])) return 0;
    return words.every((w) => name.includes(w)) ? 1 : 2;
  };
  return ICONS.filter((i) => {
    const hay = `${i.id} ${NAMES.get(i.id)} ${plain(i.tags ?? "")}`;
    return words.every((w) => hay.includes(w));
  }).sort((a, b) => rank(a) - rank(b));
}
