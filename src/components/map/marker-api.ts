export type Answer = { ok: boolean; data: Record<string, unknown> };

/** One change of a marker on the site. A lost connection comes back as an ordinary refusal. */
export async function sendMarker(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<Answer> {
  try {
    const res = await fetch(`/api/map/markers${path}`, {
      method,
      headers:
        body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  } catch {
    return {
      ok: false,
      data: { message: "Нет связи с сайтом. Попробуйте ещё раз." },
    };
  }
}
