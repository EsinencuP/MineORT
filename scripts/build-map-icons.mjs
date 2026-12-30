// Draws the marker icons of the map from the text pictures in art-src/map-icons/*.txt and writes the
// list the icon chooser reads. Run after changing a picture: `node scripts/build-map-icons.mjs`.
//
// One file is one group of the chooser. In it:
//   # group | name in the chooser
//   * pin flag star            icons that already have a PNG, in this order
//   @id mode | Имя | Name | other words to find it by
//   ..RR.                      the picture, one letter is one pixel (PALETTE), a dot is empty
//   + 3 5 kk                   letters put over the finished picture from column 3, row 5
// Modes: `.` as drawn, `=` the right half mirrors the left, `-` the same with the last column in the
// middle once, `<id A=B` a copy of another icon in other colours. An `s` after the mode darkens the
// right and lower edges. A dark outline is added around everything except the letter O.
import fs from "node:fs";
import sharp from "sharp";

const SRC = "art-src/map-icons";
const OUT = "public/map/ui/markers";
const TINT = "public/map/ui/markers_tint";
const LIST = "src/components/map/icons.json";
const ORDER = [
  "signs",
  "homes",
  "world",
  "nature",
  "monsters",
  "animals",
  "things",
  "text",
];
const SIZE = 16;

// The colours of the AtlasMap icons, with a few more for the newer parts of the game.
const PALETTE = {
  O: "#3a2616",
  W: "#f0ece2",
  w: "#d6d6ce",
  L: "#aaa292",
  S: "#706a60",
  K: "#34302e",
  k: "#18100a",
  C: "#f6ecd0",
  T: "#c8a670",
  t: "#a07850",
  B: "#6b4a2b",
  b: "#4e341e",
  R: "#9c3b2a",
  r: "#cc6242",
  D: "#641e16",
  E: "#ce5a46",
  e: "#aa3028",
  A: "#cc6826",
  a: "#e8966c",
  c: "#c46c40",
  F: "#e0481e",
  Y: "#eaca6c",
  y: "#b88c2c",
  u: "#96681e",
  G: "#80a04e",
  g: "#4f6b2e",
  l: "#34502c",
  N: "#70ce78",
  n: "#268c42",
  Z: "#609656",
  J: "#8a9a8c",
  j: "#bcc6b8",
  I: "#7aa2ba",
  i: "#375f7d",
  x: "#cfe4ea",
  Q: "#96e4da",
  q: "#248482",
  d: "#163c46",
  z: "#38b8ac",
  P: "#a076c8",
  p: "#623c82",
  V: "#2c1a3a",
  M: "#ec9ca0",
  m: "#c86e78",
  H: "#b23a44",
  h: "#74202c",
  X: "#e4d294",
  U: "#d8c450",
};
const DARKER = {
  W: "w",
  w: "L",
  L: "S",
  S: "K",
  C: "T",
  T: "t",
  t: "B",
  B: "b",
  r: "R",
  R: "D",
  E: "R",
  A: "R",
  a: "c",
  c: "R",
  Y: "y",
  y: "u",
  G: "g",
  g: "l",
  N: "n",
  n: "g",
  Z: "g",
  j: "J",
  J: "S",
  I: "i",
  x: "I",
  Q: "z",
  z: "q",
  q: "d",
  P: "p",
  p: "V",
  M: "m",
  m: "R",
  H: "h",
  X: "T",
  U: "y",
  F: "e",
};
const rgb = (letter) =>
  [1, 3, 5].map((i) => parseInt(PALETTE[letter].slice(i, i + 2), 16));

const fail = (id, text) => {
  throw new Error(`${id}: ${text}`);
};

/** An existing PNG as letters, so that it can be recoloured like the drawn ones. */
async function lettersOf(id) {
  const file = `${OUT}/${id}.png`;
  const px = await sharp(file).ensureAlpha().raw().toBuffer();
  const names = Object.keys(PALETTE);
  return Array.from({ length: SIZE }, (_, y) =>
    Array.from({ length: SIZE }, (_, x) => {
      const i = (y * SIZE + x) * 4;
      if (!px[i + 3]) return ".";
      const far = (n) =>
        rgb(n).reduce((sum, v, k) => sum + (v - px[i + k]) ** 2, 0);
      return names.reduce((best, n) => (far(n) < far(best) ? n : best));
    }),
  );
}

function shade(grid) {
  const empty = (x, y) => (grid[y]?.[x] ?? ".") === "." || grid[y][x] === "O";
  return grid.map((row, y) =>
    row.map((c, x) =>
      c !== "." && (empty(x + 1, y) || empty(x, y + 1)) ? (DARKER[c] ?? c) : c,
    ),
  );
}

/** Puts the picture in the middle of the 16 x 16 cell and draws its outline. */
function finish(id, rows) {
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  if (w > SIZE || h > SIZE) fail(id, `${w} x ${h} does not fit`);
  const left = Math.floor((SIZE - w) / 2);
  const top = Math.floor((SIZE - h) / 2);
  const cell = Array.from({ length: SIZE }, () => Array(SIZE).fill("."));
  rows.forEach((row, y) =>
    row.forEach((c, x) => (cell[y + top][x + left] = c)),
  );
  const inked = (x, y) => {
    const c = cell[y]?.[x] ?? ".";
    return c !== "." && c !== "O";
  };
  return cell.map((row, y) =>
    row.map((c, x) =>
      c === "." &&
      (inked(x - 1, y) || inked(x + 1, y) || inked(x, y - 1) || inked(x, y + 1))
        ? "O"
        : c,
    ),
  );
}

async function write(id, cell) {
  const colour = Buffer.alloc(SIZE * SIZE * 4);
  const grey = Buffer.alloc(SIZE * SIZE * 4);
  const light = cell.map((row) =>
    row.map((c) => {
      if (c === ".") return 0;
      const [r, g, b] = rgb(c);
      return 0.299 * r + 0.587 * g + 0.114 * b;
    }),
  );
  // The grey copy is multiplied by the ink a player picks: its bright tone is the same in every icon.
  const seen = light.flat().filter(Boolean);
  seen.sort((a, b) => a - b);
  const bright = seen[Math.round((seen.length - 1) * 0.85)];
  cell.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c === ".") return;
      const i = (y * SIZE + x) * 4;
      colour.set([...rgb(c), 255], i);
      const v = Math.min(255, Math.round((light[y][x] * 235) / bright));
      grey.set([v, v, v, 255], i);
    }),
  );
  const raw = { raw: { width: SIZE, height: SIZE, channels: 4 } };
  const png = { palette: true, compressionLevel: 9 };
  await sharp(colour, raw).png(png).toFile(`${OUT}/${id}.png`);
  await sharp(grey, raw).png(png).toFile(`${TINT}/${id}.png`);
}

const list = JSON.parse(fs.readFileSync(LIST, "utf8"));
const known = new Map(list.icons.map((i) => [i.id, i]));
const cells = new Map();
const groups = [];
const icons = [];

for (const name of ORDER) {
  const group = { id: name, ru: "" };
  let icon = null;
  const close = async () => {
    if (!icon) return;
    const { id, mode, rows, patches } = icon;
    let cell;
    if (mode.startsWith("<")) {
      const [from, ...swaps] = mode.slice(1).split(" ");
      const to = new Map(swaps.map((s) => s.split("=")));
      const base = cells.get(from) ?? (await lettersOf(from));
      cell = base.map((row) => row.map((c) => to.get(c) ?? c));
    } else {
      let grid = rows.map((r) => [...r]);
      const w = Math.max(...grid.map((r) => r.length));
      grid = grid.map((r) => [...r, ...Array(w - r.length).fill(".")]);
      if (mode[0] === "=") grid = grid.map((r) => [...r, ...[...r].reverse()]);
      else if (mode[0] === "-")
        grid = grid.map((r) => [...r, ...[...r].reverse().slice(1)]);
      if (mode.includes("s")) grid = shade(grid);
      cell = finish(id, grid);
    }
    for (const [x, y, text] of patches)
      [...text].forEach((c, i) => c !== " " && (cell[+y][+x + i] = c));
    for (const c of cell.flat())
      if (c !== "." && !PALETTE[c]) fail(id, `no colour "${c}"`);
    cells.set(id, cell);
    await write(id, cell);
    icon = null;
  };
  const text = fs.readFileSync(`${SRC}/${name}.txt`, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const part = line.slice(1).split("|");
    if (line.startsWith("#")) group.ru ||= part[1]?.trim() ?? "";
    else if (line.startsWith("*"))
      for (const id of line.slice(1).trim().split(/\s+/)) {
        await close();
        const { ru, en, tags } = known.get(id) ?? fail(id, "has no name yet");
        icons.push({ id, ru, en, group: name, ...(tags && { tags }) });
      }
    else if (line.startsWith("@")) {
      await close();
      const [id, ...mode] = part[0].trim().split(" ");
      const [, ru, en, tags = ""] = part.map((p) => p.trim());
      if (!ru || !en) fail(id, "needs both names");
      icon = { id, mode: mode.join(" "), rows: [], patches: [] };
      icons.push({ id, ru, en, group: name, ...(tags && { tags }) });
    } else if (line.startsWith("+")) {
      const [x, y, letters] = line.slice(1).trim().split(" ");
      icon.patches.push([x, y, letters]);
    } else if (line.trim()) icon.rows.push(line.trimEnd());
  }
  await close();
  groups.push(group);
}

const twice = icons.find((a, n) => icons.findIndex((b) => b.id === a.id) < n);
if (twice) fail(twice.id, "is listed twice");
const lost = list.icons.filter((i) => !icons.some((n) => n.id === i.id));
if (lost.length) fail(lost.map((i) => i.id).join(" "), "left out of the list");
fs.writeFileSync(
  LIST,
  `${JSON.stringify({ ...list, groups, icons }, null, 2)}\n`,
);
console.log(`${icons.length} icons, ${cells.size} drawn here`);
