import type { NextConfig } from "next";
import { basePolicy, framedBy } from "./src/lib/site/policy";

// Our own pictures never change under the same name for long, so the browser and the CDN may keep
// them for a week and refresh them in the background for another day (the default for files in
// public/ is to revalidate on every visit).
const STATIC_CACHE = "public, max-age=604800, stale-while-revalidate=86400";

const framing = (path: string) => [
  { key: "Content-Security-Policy", value: basePolicy(path) },
  ...(framedBy(path) === "'none'"
    ? [{ key: "X-Frame-Options", value: "DENY" }]
    : []),
];

// Sent with every response. The policy closes what the site never uses, pages get a stricter one
// from src/proxy.ts. The flags are read at build time, like all of this file. form-action is left
// out on purpose: browsers apply it to redirects as well, and a form may lead to the Telegram login.
const SECURITY_HEADERS = [
  ...framing("/"),
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // sections that the site no longer has: old links and messages of the bot lead to what replaced them
  async redirects() {
    return [
      ...["/wiki", "/map/collections"].map((source) => ({
        source: `${source}/:path*`,
        destination: "/map",
        permanent: false,
      })),
      {
        source: "/guilds",
        destination: "/players?tab=guilds",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: "/admin/:path*", headers: framing("/admin") },
      ...["art", "brand", "community", "avatars", "map/ui"].map((dir) => ({
        source: `/${dir}/:path*`,
        headers: [{ key: "Cache-Control", value: STATIC_CACHE }],
      })),
    ];
  },
};

export default nextConfig;
