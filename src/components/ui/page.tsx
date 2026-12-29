import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "./breadcrumbs";
import { Notice } from "./notice";

/** The frame of a page of the platform: where you are, what has just happened, the content. */
export function Page({
  crumbs,
  back,
  feedback,
  okTexts,
  narrow,
  children,
}: {
  crumbs: Crumb[];
  back?: { href: string; label: string };
  /** The search params of the page: ?ok= and ?error= become a message. */
  feedback?: { ok?: string | string[]; error?: string | string[] };
  okTexts?: Record<string, string>;
  /** For forms and reading. */
  narrow?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`mx-auto w-full px-4 py-6 sm:px-8 ${narrow ? "max-w-3xl" : "max-w-6xl"}`}
    >
      <Breadcrumbs items={crumbs} back={back} />
      <div className="mt-3 mb-4 empty:hidden">
        {feedback && (
          <Notice error={feedback.error} ok={feedback.ok} okTexts={okTexts} />
        )}
      </div>
      {children}
    </div>
  );
}

export function PageTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] leading-tight break-words">
      {children}
    </h1>
  );
}
