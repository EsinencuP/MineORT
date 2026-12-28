import type { NextConfig } from "next";

// Our own pictures never change under the same name for long, so the browser and the CDN may keep
// them for a week and refresh them in the background for another day (the default for files in
// public/ is to revalidate on every visit).
const STATIC_CACHE = "public, max-age=604800, stale-while-revalidate=86400";

// Sent with every response. The policy closes what the site never uses: framing (clickjacking on
// the admin pages), plugins and a changed <base>. Two limits are left out on purpose:
// - form-action: browsers apply it to redirects as well, and a form may lead to the Telegram login;
// - script-src: the theme script is inline, a strict policy needs nonces (roadmap 6.8).
const SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'",
  },
  { key: "X-Frame-Options", value: "DENY" },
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
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      ...["art", "brand", "community", "avatars"].map((dir) => ({
        source: `/${dir}/:path*`,
        headers: [{ key: "Cache-Control", value: STATIC_CACHE }],
      })),
    ];
  },
};

export default nextConfig;
