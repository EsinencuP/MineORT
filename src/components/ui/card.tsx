import type { ComponentProps } from "react";

export function Card({
  as: Tag = "section",
  className = "",
  ...props
}: Omit<ComponentProps<"section">, "ref"> & { as?: "section" | "li" }) {
  return (
    <Tag
      className={`bg-surface [:where(&)]:border-line rounded-card border p-4 sm:p-5 ${className}`}
      {...props}
    />
  );
}
