import type { Metadata } from "next";
import Link from "next/link";
import {
  castVoteAction,
  closePollAction,
  createPollAction,
} from "@/app/actions/social";
import { Countdown } from "@/components/portal/countdown";
import { LocalDateTimeInput } from "@/components/social/local-datetime-input";
import { PendingButton } from "@/components/social/pending-button";
import { PollOptionsInput } from "@/components/social/poll-options-input";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button-styles";
import { Disclosure } from "@/components/ui/disclosure";
import { Icon } from "@/components/ui/icon";
import { DialogButton, Menu } from "@/components/ui/menu";
import { Page, PageHead } from "@/components/ui/page";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/tabs";
import { plural } from "@/lib/site/plural";
import { requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { listPolls, type PollView } from "@/lib/social/polls";
import { getViewer, type Viewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Голосования" };

const OK_TEXTS = {
  created: "Голосование создано.",
  voted: "Ваш голос учтён.",
  changed: "Голос изменён.",
  closed: "Голосование закрыто, итоги опубликованы.",
};

function Results({ poll }: { poll: PollView }) {
  const total = poll.options.reduce((s, o) => s + o.votes, 0) || 1;
  return (
    <ul className="flex flex-col gap-2" aria-label="Результаты">
      {poll.options.map((o) => (
        <li key={o.id}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words">
              {o.label}
              {poll.myOptionIds.includes(o.id) && (
                <span className="text-brand-700 ml-2 inline-flex items-center gap-1 text-sm font-semibold">
                  <Icon name="check" size={16} />
                  ваш голос
                </span>
              )}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {Math.round((o.votes / total) * 100)}%
            </span>
          </div>
          <div className="bg-line rounded-chip h-2 overflow-hidden">
            <div
              className="bg-brand-600 h-full"
              style={{ width: `${(o.votes / total) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function VoteForm({ poll, change }: { poll: PollView; change: boolean }) {
  const type = poll.multiChoice ? "checkbox" : "radio";
  return (
    <form action={castVoteAction} className="flex flex-col gap-3">
      <input type="hidden" name="poll_id" value={poll.id} />
      {change && <input type="hidden" name="change" value="1" />}
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">
          {poll.multiChoice
            ? `Выберите до ${poll.maxChoices ?? poll.options.length} вариантов`
            : "Выберите один вариант"}
        </legend>
        {poll.options.map((o) => (
          <label
            key={o.id}
            className="border-line hover:bg-well has-[:checked]:border-brand-600 has-[:checked]:bg-ok-bg rounded-btn flex min-h-11 cursor-pointer items-center gap-3 border px-3 py-2"
          >
            <input
              type={type}
              name="choice"
              value={o.id}
              required={!poll.multiChoice}
              defaultChecked={change && poll.myOptionIds.includes(o.id)}
              className="shrink-0"
            />
            <span className="break-words">{o.label}</span>
          </label>
        ))}
      </fieldset>
      {poll.multiChoice && (
        <p className="text-ink-muted text-sm">
          Можно выбрать до {poll.maxChoices ?? poll.options.length} вариантов.
        </p>
      )}
      <PendingButton className="self-start" pendingText="Отправляем голос…">
        {change ? "Изменить голос" : "Проголосовать"}
      </PendingButton>
    </form>
  );
}

function PollCard({ poll, viewer }: { poll: PollView; viewer: Viewer }) {
  const voted = poll.myOptionIds.length > 0;
  return (
    <Card className="flex h-full flex-col gap-4" data-poll-id={poll.id}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="break-words">{poll.question}</h2>
          <p className="text-ink-muted mt-0.5 text-sm">
            {poll.closed ? (
              poll.closedEarly ? (
                "Закрыто досрочно"
              ) : (
                "Завершено"
              )
            ) : (
              <>
                До конца <Countdown target={poll.closesAt} />
              </>
            )}
            {poll.showResults &&
              `, ${plural(poll.totalVoters, "голос", "голоса", "голосов")}`}
          </p>
        </div>
        {viewer.canModerate && !poll.closed && (
          <Menu
            label="Действия с голосованием"
            entries={[
              {
                label: "Закрыть досрочно",
                icon: "lock",
                danger: true,
                action: closePollAction,
                fields: { poll_id: poll.id },
              },
            ]}
          />
        )}
      </header>

      {poll.showResults ? (
        <Results poll={poll} />
      ) : !poll.closed && !voted ? (
        viewer.canPublish ? (
          <VoteForm poll={poll} change={false} />
        ) : viewer.cls === "restricted" ? (
          <p className="text-ink-muted">
            Доступ приостановлен: голосовать нельзя.
          </p>
        ) : (
          <p>
            Голосовать могут участники сервера.{" "}
            <Link
              href="/onboarding/minecraft"
              className="text-brand-700 font-semibold underline underline-offset-4"
            >
              Получить доступ
            </Link>
          </p>
        )
      ) : null}

      {!poll.closed && voted && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-ok inline-flex items-center gap-2 font-semibold">
            <Icon name="check" />
            Ваш голос учтён
          </p>
          {poll.resultsAfterClose && (
            <p className="text-ink-muted text-sm">
              Результаты появятся после завершения.
            </p>
          )}
          {poll.allowChange && (
            <DialogButton
              label="Изменить голос"
              title={poll.question}
              className={buttonClass("secondary")}
            >
              <VoteForm poll={poll} change />
            </DialogButton>
          )}
        </div>
      )}
    </Card>
  );
}

function NewPoll() {
  return (
    <DialogButton label="Новое голосование" className={buttonClass("primary")}>
      <form action={createPollAction} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 font-medium">
          Вопрос
          <input
            name="question"
            required
            minLength={3}
            maxLength={300}
            className="field min-h-11 font-normal"
          />
        </label>
        <PollOptionsInput />
        <LocalDateTimeInput
          label="Когда закончится"
          name="closes_at"
          withZone={false}
        />
        <Disclosure label="Правила голосования">
          <div className="flex flex-col gap-1">
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="multi" />
              Можно выбрать несколько вариантов
            </label>
            <label className="flex min-h-11 items-center gap-3">
              Не больше вариантов
              <input
                type="number"
                name="max_choices"
                min={1}
                max={10}
                className="field min-h-11 w-20"
              />
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="allow_change" />
              Разрешить менять голос
            </label>
            <label className="flex flex-col gap-1.5 font-medium">
              Когда видны итоги
              <select name="results" className="field min-h-11 font-normal">
                <option value="after_vote">Сразу после своего голоса</option>
                <option value="after_close">Только после завершения</option>
              </select>
            </label>
          </div>
        </Disclosure>
        <PendingButton pendingText="Создаём…">
          Создать голосование
        </PendingButton>
      </form>
    </DialogButton>
  );
}

function PollList({ polls, viewer }: { polls: PollView[]; viewer: Viewer }) {
  return (
    <ol className="grid items-stretch gap-4 lg:grid-cols-2">
      {polls.map((p) => (
        <li key={p.id}>
          <PollCard poll={p} viewer={viewer} />
        </li>
      ))}
    </ol>
  );
}

export default async function PollsPage({
  searchParams,
}: PageProps<"/social/polls">) {
  await requireFlag("ff_p1b_social");
  const sp = await searchParams;
  const viewer = await getViewer();
  const polls =
    viewer.cls === "guest"
      ? []
      : await safely("polls", () => listPolls(viewer), null);
  const now = polls?.filter((p) => !p.closed) ?? [];
  const over = polls?.filter((p) => p.closed) ?? [];

  return (
    <Page feedback={sp} okTexts={OK_TEXTS}>
      <PageHead
        title="Голосования"
        action={viewer.canModerate && <NewPoll />}
      />
      {viewer.cls === "guest" ? (
        <EmptyState
          title="Голосования видят вошедшие игроки"
          action={
            <ButtonLink href="/login?return_to=%2Fsocial%2Fpolls">
              Войти через Telegram
            </ButtonLink>
          }
        />
      ) : polls === null ? (
        <ErrorState
          title="Не удалось загрузить голосования"
          description="Обновите страницу через минуту."
        />
      ) : polls.length === 0 ? (
        <EmptyState
          title="Голосований пока нет"
          description="Когда модерация запустит первое, оно появится здесь."
        />
      ) : (
        <Tabs
          label="Какие голосования"
          tabs={[
            {
              id: "now",
              label: "Идут",
              count: now.length,
              content: now.length ? (
                <PollList polls={now} viewer={viewer} />
              ) : (
                <p className="text-ink-muted">Сейчас ничего не решаем.</p>
              ),
            },
            ...(over.length
              ? [
                  {
                    id: "over",
                    label: "Завершённые",
                    count: over.length,
                    content: <PollList polls={over} viewer={viewer} />,
                  },
                ]
              : []),
          ]}
        />
      )}
    </Page>
  );
}
