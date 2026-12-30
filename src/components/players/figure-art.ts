import type { FeatCode } from "@/lib/community/achievements";
import type { Skin } from "@/lib/avatar";

/**
 * Own pixel drawings for the figure of a player, from the front, on a field of 36 × 40.
 * The head stands at 14–22 × 6–14, the body at 14–22 × 14–26, the arms at 10–14 and 22–26,
 * the legs at 14–22 × 26–38. One letter is one pixel, a dot is empty.
 */
export type Drawing = {
  x: number;
  y: number;
  rows: string[];
  colors: Record<string, string>;
  /** Drawn a second time, mirrored over the middle of the figure. */
  mirror?: boolean;
};
export type Outfit = { behind?: Drawing[]; front?: Drawing[] };

type Clothes = {
  skin: string;
  shade: string;
  shirt: string;
  fold: string;
  legs: string;
  dark: string;
  shoes: string;
};

/** Clothes for the six default faces: skin, shirt, trousers, shoes. */
export const CLOTHES: Record<Skin, Clothes> = {
  steve: {
    skin: "#aa7259",
    shade: "#94603e",
    shirt: "#2f9a9a",
    fold: "#257d80",
    legs: "#41479c",
    dark: "#343a82",
    shoes: "#5b5f66",
  },
  alex: {
    skin: "#efdabf",
    shade: "#dcc2a2",
    shirt: "#6f9d57",
    fold: "#5b8446",
    legs: "#6b4a34",
    dark: "#573b29",
    shoes: "#4a4d52",
  },
  ari: {
    skin: "#f1816e",
    shade: "#d96c5b",
    shirt: "#c9543f",
    fold: "#a94332",
    legs: "#3c4a63",
    dark: "#303c52",
    shoes: "#2b2f36",
  },
  kai: {
    skin: "#df9658",
    shade: "#c67f45",
    shirt: "#3f74b5",
    fold: "#336099",
    legs: "#2f3b4c",
    dark: "#25303e",
    shoes: "#d8d2c4",
  },
  noor: {
    skin: "#b9674a",
    shade: "#9f543a",
    shirt: "#8b5fb0",
    fold: "#744d95",
    legs: "#4b3a5e",
    dark: "#3c2e4c",
    shoes: "#2f2838",
  },
  sunny: {
    skin: "#f29f5f",
    shade: "#d8864a",
    shirt: "#e0b23c",
    fold: "#c4982c",
    legs: "#3e5a4a",
    dark: "#31483b",
    shoes: "#33383b",
  },
};

const SKULL = [".ddd.", "ddddd", "dedEd", "ddddd", ".dod."];
const skull = (x: number, y: number): Drawing => ({
  x,
  y,
  rows: SKULL,
  colors: { d: "#3d3f44", e: "#0c0d10", E: "#0c0d10", o: "#6a6e76" },
});

const FISH = ["t...bb..", "tt.bbbb.", "tttbbbeb", "tt.wwww.", "t...ww.."];
const fish = (x: number, y: number, body: string, tail: string): Drawing => ({
  x,
  y,
  rows: FISH,
  colors: { b: body, t: tail, w: "#f7f1e4", e: "#15181c" },
});

/** A glove over the hand and a part of the arm on the left of the picture. */
const glove = (l: string, a: string, m: string, d: string): Drawing => ({
  x: 8,
  y: 17,
  rows: [
    ".LLLLLL.",
    ".LAAAAa.",
    "..aAAm..",
    "..LAam..",
    "..LAam..",
    "..LAam..",
    ".LLAAam.",
    ".LAAAam.",
    ".LALAam.",
    ".aAaAmd.",
    "..mmdd..",
  ],
  colors: { L: l, A: a, a: m, m: m, d },
});

export const OUTFITS: Record<FeatCode, Outfit> = {
  feat_dragon: {
    behind: [
      {
        x: 0,
        y: 3,
        mirror: true,
        colors: { b: "#2b2433", B: "#4a3d5c", m: "#7c4bb3", M: "#9a63d6" },
        rows: [
          "..........BB...",
          "........BBbbB..",
          "......BBMMMbbB.",
          "....BBMMMMMMbbB",
          "...BMMMMbMMMMbb",
          "..BMMMMbMMMMMbb",
          ".BMMMMbMMMMbMbb",
          ".BMMMbmMMMMbMMb",
          "BMMMbmmMMMbmMMb",
          "BMMMbmmmMMbmmMb",
          "BMMbmmmmMbmmmmb",
          "BMMbmmmmMbmmmmb",
          "BMbmmmmmbmmmmb.",
          "BMbmmmmmbmmmmb.",
          "BbmmmmmbmmmmmB.",
          "Bbm.mmmbmmmmb..",
          "Bb..mmbmmmmmb..",
          "B...mmbmmmmb...",
          "B....mbmmmb....",
          ".....bmmmb.....",
          ".....b.mb......",
          ".....b..b......",
        ],
      },
    ],
  },
  feat_bee: {
    front: [
      {
        x: 23,
        y: 6,
        rows: [
          "...ww.ww.",
          "a..wwwww.",
          ".ayyKyyK.",
          ".yyyKyyKk",
          ".eyyKyyKk",
          ".yyyKyyK.",
          "..b.b.b..",
        ],
        colors: {
          a: "#3b2a16",
          y: "#f2b632",
          K: "#3b2a16",
          k: "#23180c",
          e: "#17202a",
          w: "#d9ecf5",
          b: "#6b4a24",
        },
      },
    ],
  },
  feat_diamond: { front: [glove("#d4fdf7", "#6ee7dd", "#37c4bd", "#1f8f91")] },
  feat_midas: { front: [glove("#fff3a8", "#ffd23e", "#eaa91f", "#b87410")] },
  feat_debris: {
    front: [
      {
        x: 13,
        y: 2,
        rows: [
          "g...gg...g",
          "n..nnnn..n",
          "nn.nNNn.nn",
          "nNNNrrNNNn",
          "nggggggggn",
        ],
        colors: { g: "#e9b93c", n: "#3a3238", N: "#5a4e57", r: "#e2543c" },
      },
    ],
  },
  feat_warden: {
    front: [
      {
        x: 8,
        y: 1,
        mirror: true,
        rows: [
          "t.....",
          "tT..t.",
          "tT.tT.",
          "cT.tT.",
          "ccTTT.",
          ".cccTT",
          "..cccT",
          "....cc",
        ],
        colors: { t: "#7bf0ea", T: "#2ea6ac", c: "#12414d" },
      },
    ],
  },
  feat_wither: { front: [skull(3, 9), skull(28, 5), skull(29, 22)] },
  feat_fish: {
    front: [
      fish(0, 8, "#f08a3c", "#c75f1c"),
      fish(28, 12, "#7fa7d8", "#4f79ae"),
      fish(1, 26, "#e8d04a", "#b99a1e"),
      fish(27, 28, "#d8697a", "#a8414f"),
    ],
  },
  feat_farm: {
    front: [
      {
        x: 23,
        y: 6,
        rows: [
          ".yyyy...",
          ".yeyy...",
          "ooyyy.yy",
          ".ryyyyyy",
          ".yyYYyy.",
          "..yyyy..",
          "...o.o..",
        ],
        colors: {
          y: "#fdf0a0",
          Y: "#e9d271",
          e: "#1b1d20",
          o: "#ef9426",
          r: "#d8423a",
        },
      },
    ],
  },
  feat_raid: {
    behind: [
      {
        x: 23,
        y: 0,
        rows: [
          "pppppppppppp",
          "p.cccccccccc",
          "p.cCCCCCCCCc",
          "p.cCCwwwwCCc",
          "p.cCwkwwkwCc",
          "p.cCwwwwwwCc",
          "p.cCCwggwCCc",
          "p.cCCCwwCCCc",
          "p.cCrCCCCrCc",
          "p.cCCrrrrCCc",
          "p.cCCCCCCCCc",
          "p.ccCCCCCCcc",
          "p.c.cCCCCc.c",
          "p....cCCc...",
          "p.....cc....",
          "p...........",
          "p...........",
          "p...........",
          "p...........",
          "p...........",
          "p...........",
        ],
        colors: {
          p: "#6f5230",
          c: "#1f5a36",
          C: "#2f8a50",
          w: "#ece7da",
          k: "#1d2326",
          g: "#9aa39c",
          r: "#e0b23c",
        },
      },
    ],
  },
  feat_sky: {
    behind: [
      {
        x: 0,
        y: 28,
        mirror: true,
        rows: [
          "......ww......",
          "....wwwwww....",
          "..wwwwwwwwww..",
          ".wwwwwwwwwwwww",
          "wwwwwwwwwwwwww",
          "sswwwwwwwwwwww",
          ".ssssswwwwwwww",
          "...sssssswwwww",
        ],
        colors: { w: "#eaf3fb", s: "#b9cfe2" },
      },
    ],
    front: [
      {
        x: 11,
        y: 34,
        mirror: true,
        rows: ["..ww...", "wwwwwww", "wwwwwww", "sswwwww", ".ssssss"],
        colors: { w: "#f6fafd", s: "#c8dae9" },
      },
    ],
  },
  feat_miner: {
    behind: [
      {
        x: 21,
        y: 1,
        rows: [
          "...iIIIi....",
          "....iiIIIi..",
          "......hIIIi.",
          ".....hHhiII.",
          "....hHh..iIi",
          "...hHh...iIi",
          "..hHh.....Ii",
          ".hHh......Ii",
          "hHh.......i.",
          "Hh..........",
        ],
        colors: { i: "#4d5560", I: "#b9c3cc", h: "#6b4a28", H: "#9a6f3f" },
      },
      {
        x: 7,
        y: 25,
        rows: ["...hH", "..hHh", ".hHh.", "hHh..", "hh..."],
        colors: { h: "#6b4a28", H: "#9a6f3f" },
      },
    ],
  },
};
