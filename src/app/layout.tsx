import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { Suspense } from "react";
import { NavProgress } from "@/components/layout/nav-progress";
import { PlatformRail } from "@/components/layout/platform-rail";
import { Shell } from "@/components/layout/shell";
import { SiteFooter } from "@/components/layout/site-footer";
import { MiniApp } from "@/components/miniapp/mini-app";
import { ToastProvider } from "@/components/ui/toast";
import { isEnabled } from "@/lib/flags";
import {
  MINIAPP_INIT_SCRIPT,
  THEME_INIT_SCRIPT,
} from "@/lib/site/init-scripts";
import "./globals.css";

// Everything that is read is set in Inter. Pixar One is the wordmark; Modula belongs to the map.
// The pixel faces were supplied by the owner; see THIRD_PARTY_NOTICES.md for their licence terms.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

const modula = localFont({
  src: "../fonts/Modula.woff2",
  variable: "--font-modula",
  display: "swap",
  fallback: ["system-ui", "Segoe UI", "Arial", "sans-serif"],
});

const pixar = localFont({
  src: [
    { path: "../fonts/PixarOne-Regular.woff2", weight: "400" },
    { path: "../fonts/PixarOne-Bold.woff2", weight: "700" },
  ],
  variable: "--font-pixar",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

const mono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: { default: "MineOrt V", template: "%s · MineOrt V" },
  description: "Сообщество MineOrt V: сервер Minecraft, игроки и карта мира.",
  openGraph: {
    title: "MineOrt V",
    description: "Сообщество MineOrt V: сервер Minecraft, игроки и карта мира.",
    images: [
      { url: "/brand/og.png", width: 1200, height: 630, alt: "MineOrt V" },
    ],
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const miniApp = isEnabled("ff_telegram_miniapp");
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="ru"
      data-theme="dark"
      suppressHydrationWarning
      className={`${inter.variable} ${modula.variable} ${pixar.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        <script
          nonce={nonce}
          // the browser hides the nonce from the page, so React would see a difference
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: THEME_INIT_SCRIPT + (miniApp ? MINIAPP_INIT_SCRIPT : ""),
          }}
        />
      </head>
      <body className="min-h-full">
        <ToastProvider>
          <Suspense fallback={null}>
            <NavProgress />
          </Suspense>
          <Shell footer={<SiteFooter />} rail={<PlatformRail />}>
            {children}
          </Shell>
          {miniApp && <MiniApp />}
        </ToastProvider>
      </body>
    </html>
  );
}
