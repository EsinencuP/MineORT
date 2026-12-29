import { NextResponse, type NextRequest } from "next/server";
import { basePolicy } from "@/lib/site/policy";

/**
 * Only the scripts of the site run on its pages: a script that somebody manages to put into a text
 * has no nonce, so the browser refuses it. A trusted script may load others ("strict-dynamic"),
 * which is how the script of Telegram gets into the Mini App. Next.js takes the nonce for its own
 * scripts from this header; the layout reads it from x-nonce.
 */
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  // React rebuilds the stacks of errors with eval, in development only
  const dev = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  const policy = `${basePolicy(request.nextUrl.pathname)}; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev}`;
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    {
      // pages only: not the API, not the files
      source: "/((?!api/|_next/|.*\\.[a-z0-9]+$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
