export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

// One solid green button in a window; the others are quieter.
const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-btn px-4 py-2 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-progress aria-busy:opacity-70";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-brand-600 text-on-brand hover:brightness-110",
  secondary: "border border-edge bg-surface text-ink hover:bg-well",
  ghost: "text-brand-700 hover:bg-well",
  danger: "bg-danger text-on-danger hover:brightness-110",
};

export function buttonClass(variant: ButtonVariant = "primary", extra = "") {
  return `${base} ${variants[variant]} ${extra}`.trim();
}
