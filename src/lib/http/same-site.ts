import { NextResponse, type NextRequest } from "next/server";

/**
 * 403 for a write from another site, otherwise null: a cross-site form cannot send JSON without a
 * preflight, and a browser says where a request came from.
 */
export function foreignWrite(req: NextRequest) {
  return req.headers.get("sec-fetch-site") === "cross-site" ||
    !(req.headers.get("content-type") ?? "").startsWith("application/json")
    ? NextResponse.json({ error: "forbidden" }, { status: 403 })
    : null;
}
