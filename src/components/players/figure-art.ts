import type { Skin } from "@/lib/avatar";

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
