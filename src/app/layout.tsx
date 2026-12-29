import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { Suspense } from "react";
import { NavProgress } from "@/components/layout/nav-progress";
import { PlatformRail } from "@/components/layout/platform-rail";
import { Shell } from "@/components/layout/shell";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { MiniApp } from "@/components/miniapp/mini-app";
import { ToastProvider } from "@/components/ui/toast";
import { isEnabled } from "@/lib/flags";
import {
  MINIAPP_INIT_SCRIPT,
  THEME_INIT_SCRIPT,
} from "@/lib/site/init-scripts";
import "./globals.css";

// Reading text (paragraphs, descriptions, statuses, forms) is set in a classic sans, Inter, which is
// easy to read in Cyrillic and Latin. The pixel faces are for headings and short labels only:
// Modula for section titles, buttons and menus, Pixar One for page titles. The pixel faces were
// supplied by the owner; see THIRD_PARTY_NOTICES.md for their licence terms.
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

/** Blurred voxel leaves and clouds frame the page card, like the reference background. */
function Decor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/art/leaves-a.webp"
        alt=""
        width={520}
        height={375}
        decoding="async"
        className="absolute -top-16 -right-24 w-[26rem] max-w-none rotate-12 opacity-90"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/art/leaves-b.webp"
        alt=""
        width={520}
        height={375}
        decoding="async"
        className="absolute top-[38%] -left-40 w-[22rem] max-w-none -rotate-12 opacity-60"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/art/clouds-a.webp"
        alt=""
        width={460}
        height={245}
        decoding="async"
        className="absolute top-24 -left-10 w-72 max-w-none opacity-80"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/art/clouds-b.webp"
        alt=""
        width={460}
        height={245}
        decoding="async"
        className="absolute right-[8%] bottom-24 w-64 max-w-none opacity-70"
      />
    </div>
  );
}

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
          <Shell
            decor={<Decor />}
            header={<SiteHeader />}
            footer={<SiteFooter />}
            rail={<PlatformRail />}
          >
            {children}
          </Shell>
          {miniApp && <MiniApp />}
        </ToastProvider>
      </body>
    </html>
  );
}
