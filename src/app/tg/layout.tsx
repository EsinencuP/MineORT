import type { Metadata } from "next";
import { requireFlag } from "@/lib/flags";

export const metadata: Metadata = {
  title: "Приложение",
  robots: { index: false },
};

export default async function MiniAppLayout({ children }: LayoutProps<"/tg">) {
  await requireFlag("ff_telegram_miniapp");
  return children;
}
