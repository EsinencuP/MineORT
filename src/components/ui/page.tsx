import type { ReactNode } from "react";
import { BackLink, type Way } from "./back-link";
import { Notice } from "./notice";

/** The frame of a page: the way back, what has just happened, the content. */
export function Page({
  up,
  from,
  feedback,
  okTexts,
  narrow,
  wide,
  children,
}: {
  /** Only for a page that the menu does not have. */
  up?: Way;
  from?: Way | null;
  /** The search params of the page: ?ok= and ?error= become a message. */
  feedback?: { ok?: string | string[]; error?: string | string[] };
  okTexts?: Record<string, string>;
  /** For forms and reading. */
  narrow?: boolean;
  /** For two things side by side. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`mx-auto w-full px-4 pb-6 sm:px-8 ${up ? "pt-2 sm:pt-4" : "pt-5 sm:pt-7"} ${narrow ? "max-w-3xl" : wide ? "max-w-[88rem]" : "max-w-6xl"}`}
    >
      {up && <BackLink to={up} from={from} />}
      {feedback && (feedback.ok || feedback.error) && (
        <div className="mb-4">
          <Notice error={feedback.error} ok={feedback.ok} okTexts={okTexts} />
        </div>
      )}
      {children}
    </div>
  );
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1>{children}</h1>;
}

/** The first line of a page: its name and the one thing people come to do. */
export function PageHead({
  title,
  action,
  children,
}: {
  title: ReactNode;
  action?: ReactNode;
  /** One line under the name, only when the name does not say it. */
  children?: ReactNode;
}) {
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1>{title}</h1>
        {children && <div className="text-ink-muted mt-1">{children}</div>}
      </div>
      {action && (
        <div className="flex flex-wrap items-center gap-2">{action}</div>
      )}
    </header>
  );
}
