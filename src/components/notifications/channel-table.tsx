"use client";

import { Fragment, useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { Channel } from "@/lib/community/preferences";

type Kind = { kind: string; title: string; on: Record<Channel, boolean> };

/** What to tell about and where: one row for a section, its details on demand. */
export function ChannelTable({
  channels,
  groups,
}: {
  channels: [Channel, string][];
  groups: { id: string; name: string; kinds: Kind[] }[];
}) {
  const [on, setOn] = useState(
    () =>
      new Set(
        groups.flatMap((g) =>
          g.kinds.flatMap((k) =>
            channels
              .filter(([channel]) => k.on[channel])
              .map(([channel]) => `${k.kind}:${channel}`),
          ),
        ),
      ),
  );
  const [open, setOpen] = useState<string | null>(null);
  const set = (keys: string[], value: boolean) => {
    const next = new Set(on);
    for (const key of keys) {
      if (value) next.add(key);
      else next.delete(key);
    }
    setOn(next);
  };
  const cell =
    "flex min-h-12 cursor-pointer items-center justify-center hover:bg-well";
  return (
    <table className="w-full border-collapse max-[22.4rem]:text-sm">
      <caption className="sr-only">
        Отметьте, куда присылать уведомления каждого раздела
      </caption>
      <thead>
        <tr className="text-ink-muted text-sm">
          <th scope="col">
            <span className="sr-only">О чём</span>
          </th>
          {channels.map(([channel, name]) => (
            <th
              key={channel}
              scope="col"
              className="h-9 w-22 font-medium max-sm:w-17 max-[22.4rem]:w-11"
            >
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {groups.map((group) => {
          const shown = open === group.id;
          const several = group.kinds.length > 1;
          return (
            <Fragment key={group.id}>
              <tr className="border-line border-t">
                <th scope="row" className="text-left font-semibold">
                  {several ? (
                    <button
                      type="button"
                      aria-expanded={shown}
                      onClick={() => setOpen(shown ? null : group.id)}
                      className="flex min-h-12 w-full items-center gap-1.5 text-left"
                    >
                      {group.name}
                      <Icon
                        name="chevron-down"
                        className={`text-ink-muted transition-transform ${shown ? "rotate-180" : ""}`}
                      />
                    </button>
                  ) : (
                    group.name
                  )}
                </th>
                {channels.map(([channel, where]) => {
                  const keys = group.kinds.map((k) => `${k.kind}:${channel}`);
                  const chosen = keys.filter((key) => on.has(key)).length;
                  return (
                    <td key={channel} className="p-0">
                      <label className={cell}>
                        <input
                          type="checkbox"
                          checked={chosen === keys.length}
                          ref={(box) => {
                            if (box)
                              box.indeterminate =
                                chosen > 0 && chosen < keys.length;
                          }}
                          onChange={(e) => set(keys, e.target.checked)}
                          aria-label={`${group.name}: ${where}`}
                        />
                      </label>
                      {/* what the form sends, also when the details are closed */}
                      {keys
                        .filter((key) => on.has(key))
                        .map((key) => (
                          <input
                            key={key}
                            type="hidden"
                            name={key}
                            value="on"
                          />
                        ))}
                    </td>
                  );
                })}
              </tr>
              {shown &&
                several &&
                group.kinds.map((k) => (
                  <tr key={k.kind}>
                    <th
                      scope="row"
                      className="text-ink-muted py-1 pr-2 pl-4 text-left font-normal"
                    >
                      {k.title}
                    </th>
                    {channels.map(([channel, where]) => {
                      const key = `${k.kind}:${channel}`;
                      return (
                        <td key={channel} className="p-0">
                          <label className={cell}>
                            <input
                              type="checkbox"
                              checked={on.has(key)}
                              onChange={(e) => set([key], e.target.checked)}
                              aria-label={`${k.title}: ${where}`}
                            />
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
