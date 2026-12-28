"use client";

import { useActionState } from "react";
import { issueKeyAction, type IssueKeyState } from "@/app/actions/bridge";
import { Button } from "@/components/ui/button";

/** Issues a key and shows the ready plugin settings once. */
export function IssueKeyForm({
  serverId,
  siteUrl,
  freeSlots,
}: {
  serverId: string;
  siteUrl: string;
  freeSlots: ("A" | "B")[];
}) {
  const [state, action, pending] = useActionState<IssueKeyState, FormData>(
    issueKeyAction,
    null,
  );
  const k = state?.issued;
  const config = k
    ? [
        `site-url: "${siteUrl}"`,
        `server-id: "${k.serverId}"`,
        `key-id: "${k.keyId}"`,
        `key-secret: "${k.secret}"`,
        "public-keys:",
        `  ${k.sigKid}: "${k.publicKey}"`,
      ].join("\n")
    : null;
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="server_id" value={serverId} />
        {freeSlots.length > 0 ? (
          <>
            <label className="flex flex-col gap-1.5 font-medium">
              Слот
              <select
                name="slot"
                className="border-line bg-paper text-ink min-h-11 rounded-lg border px-3"
              >
                {freeSlots.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <Button type="submit" variant="secondary" disabled={pending}>
              Выпустить ключ
            </Button>
          </>
        ) : (
          <p className="text-ink-muted text-sm">
            Оба слота заняты. Чтобы выпустить новый ключ, отзовите старый.
          </p>
        )}
      </form>
      {state?.error && (
        <p role="alert" className="text-danger">
          {state.error}
        </p>
      )}
      {config && (
        <div role="status" className="border-line rounded-lg border p-3">
          <p className="mb-2 text-sm font-medium">
            Секрет показан один раз. Вставьте эти строки в файл
            plugins/MineOrtBridge/config.yml вместо таких же строк и
            перезапустите игровой сервер:
          </p>
          <textarea
            readOnly
            rows={6}
            value={config}
            aria-label="Настройки плагина"
            className="border-line bg-paper text-ink w-full rounded-lg border p-3 font-mono text-sm"
          />
        </div>
      )}
    </div>
  );
}
