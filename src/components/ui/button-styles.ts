export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

// Solid grass-green primary, outlined secondary. Pills on the home page, 10 px corners on the
// platform: the tokens in globals.css decide.
const base =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-btn px-6 py-2.5 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-progress aria-busy:opacity-70";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-brand-600 text-on-brand shadow-sm hover:brightness-110",
  secondary:
    "border-2 border-(--btn-line) bg-transparent text-(--btn-ink) hover:bg-brand-50",
  ghost: "text-brand-700 hover:bg-brand-50",
  danger: "bg-danger text-on-danger shadow-sm hover:opacity-90",
};

export function buttonClass(variant: ButtonVariant = "primary", extra = "") {
  return `${base} ${variants[variant]} ${extra}`.trim();
}

/** Round icon-only button (arrows, play), 48 px touch target. */
export const circleClass =
  "inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-brand-500/60 bg-paper text-ink shadow-sm transition-colors hover:bg-brand-50";
