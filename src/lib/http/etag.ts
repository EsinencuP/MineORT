import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/** JSON that is sent only when it differs from what the browser already has; otherwise 304. */
export function jsonIfChanged(
  req: NextRequest,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const text = JSON.stringify(body);
  const etag = `"${createHash("sha256").update(text).digest("base64url").slice(0, 22)}"`;
  // a proxy that compresses the answer may mark the tag as weak
  const known = req.headers.get("if-none-match")?.replace(/^W\//, "");
  return known === etag
    ? new NextResponse(null, { status: 304, headers: { ...headers, etag } })
    : new NextResponse(text, {
        headers: { ...headers, etag, "content-type": "application/json" },
      });
}
