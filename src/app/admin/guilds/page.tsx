import type { Metadata } from "next";
import Link from "next/link";
import {
  adminEditGuildAction,
  archiveGuildAction,
  createGuildAction,
  transferOwnerAction,
} from "@/app/actions/guilds";
import { PendingButton } from "@/components/social/pending-button";
import { buttonClass } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { DialogButton } from "@/components/ui/menu";
import { Notice } from "@/components/ui/notice";
import { PageHead } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireStaff } from "@/lib/auth/guards";
import { requireFlag } from "@/lib/flags";
import { listGuildsAdmin } from "@/lib/guilds/store";
import { plural } from "@/lib/site/plural";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Гильдии" };

const OK_TEXTS = {
  created: "Гильдия создана.",
  transferred: "Главенство передано.",
  archived: "Гильдия распущена.",
  edited: "Гильдия изменена.",
};

export default async function AdminGuildsPage({
  searchParams,
}: PageProps<"/admin/guilds">) {
  await requireFlag("ff_p1b_guilds");
  await requireStaff(["admin"]);
  const sp = await searchParams;
  const guilds = await listGuildsAdmin();
  const input = "field min-h-11 w-full";

  return (
    <>
      <Notice error={sp.error} ok={sp.ok} okTexts={OK_TEXTS} />
      <PageHead
        title="Гильдии"
        action={
          <DialogButton
            label="Создать гильдию"
            icon="plus"
            className={buttonClass("primary")}
          >
            <form
              action={createGuildAction}
              className="grid gap-3 sm:grid-cols-2"
            >
              <div className="flex flex-col gap-1.5">
                <label htmlFor="g-name" className="font-medium">
                  Название
                </label>
                <input
                  id="g-name"
                  name="name"
                  required
                  minLength={3}
                  maxLength={40}
                  className={input}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="g-slug" className="font-medium">
                  Адрес (латиница, цифры, дефис)
                </label>
                <input
                  id="g-slug"
                  name="slug"
                  required
                  maxLength={40}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  className={input}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="g-tag" className="font-medium">
                  Тег (2–5 символов A–Z, 0–9)
                </label>
                <input
                  id="g-tag"
                  name="tag"
                  required
                  minLength={2}
                  maxLength={5}
                  pattern="[A-Za-z0-9]{2,5}"
                  className={input}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="g-color" className="font-medium">
                  Цвет
                </label>
                <input
                  id="g-color"
                  name="color"
                  type="color"
                  defaultValue="#2fbf71"
                  className="field min-h-11 w-24"
                />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="g-desc" className="font-medium">
                  Описание
                </label>
                <textarea
                  id="g-desc"
                  name="description"
                  rows={3}
                  maxLength={1000}
                  className="field"
                />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="g-owner" className="font-medium">
                  Ник главы (подтверждённый игрок без гильдии)
                </label>
                <input
                  id="g-owner"
                  name="owner"
                  required
                  maxLength={16}
                  className={input}
                />
              </div>
              <div className="sm:col-span-2">
                <PendingButton pendingText="Создаём…">
                  Создать гильдию
                </PendingButton>
                <p className="text-ink-muted mt-2 text-sm">
                  Потребуется свежее подтверждение кодом из приложения.
                </p>
              </div>
            </form>
          </DialogButton>
        }
      />

      {guilds.length === 0 ? (
        <EmptyState title="Гильдий пока нет" />
      ) : (
        <ul className="flex flex-col gap-3">
          {guilds.map((g) => (
            <li key={g.id}>
              <Card className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/guilds/${g.slug}`}
                    className="text-lg underline underline-offset-4"
                  >
                    [{g.tag}] {g.name}
                  </Link>
                  {g.status === "archived" ? (
                    <StatusBadge>Распущена</StatusBadge>
                  ) : g.needsOwner ? (
                    <StatusBadge tone="warn">Нужен глава</StatusBadge>
                  ) : (
                    <StatusBadge tone="ok">Активна</StatusBadge>
                  )}
                  <span className="text-ink-muted text-sm">
                    {g.owner ? `Глава ${g.owner}, ` : ""}
                    {plural(g.members, "участник", "участника", "участников")}
                  </span>
                </div>
                {g.status === "active" && (
                  <div className="flex flex-wrap gap-2">
                    <DialogButton
                      label="Изменить"
                      title={`Изменить: ${g.name}`}
                      className={buttonClass("ghost")}
                    >
                      <form
                        action={adminEditGuildAction}
                        className="flex flex-col gap-2"
                      >
                        <input type="hidden" name="guild_id" value={g.id} />
                        <label className="font-medium" htmlFor={`en-${g.id}`}>
                          Название
                        </label>
                        <input
                          id={`en-${g.id}`}
                          name="name"
                          required
                          minLength={3}
                          maxLength={40}
                          defaultValue={g.name}
                          className={input}
                        />
                        <label className="font-medium" htmlFor={`ec-${g.id}`}>
                          Цвет
                        </label>
                        <input
                          id={`ec-${g.id}`}
                          name="color"
                          type="color"
                          defaultValue={g.color}
                          className="field min-h-11 w-24"
                        />
                        <label className="font-medium" htmlFor={`em-${g.id}`}>
                          Мест в гильдии
                        </label>
                        <input
                          id={`em-${g.id}`}
                          name="max_members"
                          type="number"
                          min={1}
                          max={500}
                          defaultValue={g.maxMembers}
                          className={input}
                        />
                        <label className="font-medium" htmlFor={`ed-${g.id}`}>
                          Описание
                        </label>
                        <textarea
                          id={`ed-${g.id}`}
                          name="description"
                          rows={3}
                          maxLength={1000}
                          defaultValue={g.description}
                          className="field"
                        />
                        <PendingButton
                          className="self-start"
                          pendingText="Сохраняем…"
                        >
                          Сохранить
                        </PendingButton>
                      </form>
                    </DialogButton>
                    <DialogButton
                      label="Передать главенство"
                      title={`Передать главенство: ${g.name}`}
                      className={buttonClass("ghost")}
                    >
                      <form
                        action={transferOwnerAction}
                        className="flex flex-col gap-2"
                      >
                        <input type="hidden" name="guild_id" value={g.id} />
                        <label className="font-medium" htmlFor={`t-${g.id}`}>
                          Ник нового главы (участник гильдии)
                        </label>
                        <input
                          id={`t-${g.id}`}
                          name="new_owner"
                          required
                          maxLength={16}
                          className={input}
                        />
                        <label className="flex min-h-11 items-center gap-2 text-sm">
                          <input type="checkbox" name="keep_vice" />
                          Оставить прежнего главу заместителем
                        </label>
                        <PendingButton
                          className="self-start"
                          pendingText="Передаём…"
                        >
                          Передать
                        </PendingButton>
                      </form>
                    </DialogButton>
                    <DialogButton
                      label="Распустить гильдию"
                      title={`Распустить гильдию: ${g.name}`}
                      className={buttonClass("ghost", "text-danger")}
                    >
                      <form
                        action={archiveGuildAction}
                        className="flex flex-col gap-2"
                      >
                        <input type="hidden" name="guild_id" value={g.id} />
                        <label className="font-medium" htmlFor={`a-${g.id}`}>
                          Введите название «{g.name}» для подтверждения
                        </label>
                        <input
                          id={`a-${g.id}`}
                          name="confirm"
                          required
                          className={input}
                        />
                        <label className="font-medium" htmlFor={`ar-${g.id}`}>
                          Причина
                        </label>
                        <input
                          id={`ar-${g.id}`}
                          name="reason"
                          required
                          minLength={3}
                          className={input}
                        />
                        <PendingButton
                          variant="danger"
                          className="self-start"
                          pendingText="Распускаем…"
                        >
                          Распустить
                        </PendingButton>
                      </form>
                    </DialogButton>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
