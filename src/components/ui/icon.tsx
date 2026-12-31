import type { SVGProps } from "react";

/**
 * The one icon set of the site. Every icon is drawn on a 24 px grid with a 2 px line, from straight
 * lines and 45° cuts only: that is the voxel look, and it stays sharp at 16, 20 and 24 px.
 * Pixel items (/map/ui/markers) are pictures of things from the game, never signs of the interface.
 */
const PATHS = {
  // sections
  home: "M3 12l9-8 9 8M6 10v10h12V10M10 20v-6h4v6",
  feed: "M4 4h16v16H4zM8 9h8M8 12.5h8M8 16h4",
  chat: "M3 4h13v9H9l-3 3v-3H3zM19 9h2v9h-2v3l-3-3h-6",
  image: "M4 5h16v14H4zM4 16l5-5 7 7M13 15l3-3 4 4M8 8.5h1",
  cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9",
  calendar: "M4 6h16v14H4zM4 11h16M8 3v5M16 3v5",
  poll: "M4 20h16M7 17v-5M12 17V5M17 17V9",
  layers: "M12 3L3 7.5l9 4.5 9-4.5zM3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5",
  hourglass: "M5 3h14M5 21h14M7 3v5l4 4-4 4v5M17 3v5l-4 4 4 4v5",
  clock: "M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 7v5l3 3",
  map: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14",
  book: "M12 6L4 4v14l8 2 8-2V4zM12 6v14",
  hammer: "M4 9l6-6 4 4-6 6zM11 10l9 9-2 2-9-9",
  users: "M6 4h6v6H6zM2 20v-3l3-3h8l3 3v3M16 4h2l2 2v2l-2 2h-2M19 14l3 3v3",
  user: "M9 4h6v6H9zM4 20v-3l3-3h10l3 3v3",
  shield: "M5 4h14v9l-7 7-7-7z",
  help: "M8 3h8l5 5v8l-5 5H8l-5-5V8zM9 10V8h6v3h-3v2.5M12 16.5h.01",
  rules: "M6 3h9l4 4v14H6zM14.5 3v4.5H19M9.5 12h6M9.5 16h6",
  play: "M7 4l12 8-12 8z",
  crown: "M4 7l4 5 4-7 4 7 4-5v12H4z",
  menu: "M4 7h16M4 12h16M4 17h16",
  // the player
  bell: "M6 17v-7l3-4h6l3 4v7M4 17h16M10 21h4M12 3v3",
  "bell-off": "M6 17v-7l3-4h6l3 4v7M4 17h16M10 21h4M3 3l18 18",
  mail: "M3 6h18v13H3zM3 7l9 7 9-7",
  trophy: "M8 4h8v7l-2 3h-4l-2-3zM8 6H4v3l3 3M16 6h4v3l-3 3M12 14v6M8 20h8",
  bookmark: "M6 4h12v16l-6-5-6 5z",
  settings: "M3 7h9M18 7h3M12 4h5v6h-5zM3 17h3M12 17h9M6 14h5v6H6z",
  logout: "M10 4H5v16h5M9 12h11M16 8l4 4-4 4",
  // actions
  heart: "M12 20l-8-8V7l3-3h2l3 3 3-3h2l3 3v5z",
  comment: "M4 4h16v12h-9l-4 4v-4H4z",
  share: "M12 15V4M8 8l4-4 4 4M5 13v7h14v-7",
  edit: "M4 20v-4L16 4l4 4L8 20zM13 7l4 4",
  trash: "M4 7h16M9 7V4h6v3M6 7v13h12V7M10 11v5M14 11v5",
  flag: "M6 21V4h12l-3 4 3 4H6",
  pin: "M12 21l-6-7V7l3-3h6l3 3v7zM10.5 8.5h3v3h-3z",
  tack: "M8 4h8M9 4v6l-3 4h12l-3-4V4M12 14v6",
  copy: "M9 9h11v11H9zM15 9V4H4v11h5",
  filter: "M4 6h16M7 12h10M10 18h4",
  search: "M8 4h5l4 4v5l-4 4H8l-4-4V8zM15.5 15.5L20 20",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  check: "M4 12.5l5 5L20 6.5",
  eye: "M2 12l5-5h10l5 5-5 5H7zM10.5 10.5h3v3h-3z",
  lock: "M5 11h14v9H5zM8 11V7l3-3h2l3 3v4",
  link: "M10 7H4v10h6M14 7h6v10h-6M8 12h8",
  download: "M12 4v11M8 11l4 4 4-4M5 16v4h14v-4",
  // states and directions
  info: "M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 11v5.5M12 7.5h.01",
  warning: "M12 4l9 16H3zM12 10v4.5M12 17h.01",
  "arrow-right": "M4 12h15M13 6l6 6-6 6",
  "arrow-left": "M20 12H5M11 6l-6 6 6 6",
  "arrow-up-right": "M7 17L17 7M8 7h9v9",
  "chevron-right": "M9 5l7 7-7 7",
  "chevron-left": "M15 5l-7 7 7 7",
  "chevron-down": "M5 9l7 7 7-7",
  sun: "M9 9h6v6H9zM12 3v2M12 19v2M3 12h2M19 12h2M5.5 5.5l1 1M17.5 17.5l1 1M18.5 5.5l-1 1M6.5 17.5l-1 1",
  moon: "M13 4H9L4 9v6l5 5h6l4-4h-4l-4-4V8z",
  more: "M5 12h.01M12 12h.01M19 12h.01",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 20,
  filled = false,
  ...props
}: Omit<SVGProps<SVGSVGElement>, "name"> & {
  name: IconName;
  size?: number;
  /** The chosen state: a like that is given, a bookmark that is kept. */
  filled?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={name === "more" ? 3.5 : size < 24 ? 2.25 : 2}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      {...props}
      className={`shrink-0 ${props.className ?? ""}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
