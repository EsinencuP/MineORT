"use client";

import { useActionState, type ComponentProps } from "react";

/**
 * A form with something to lose. What the site refuses is said under the button, and everything
 * typed stays where it is. The action answers with that refusal, or leads to the next page.
 */
export function KeepForm({
  action,
  children,
  ...rest
}: Omit<ComponentProps<"form">, "action"> & {
  action: (form: FormData) => Promise<string>;
}) {
  const [refusal, send] = useActionState(
    (_: string, form: FormData) => action(form),
    "",
  );
  return (
    <form
      {...rest}
      action={send}
      // React empties a form after its action; this one is left only by going to the next page
      onReset={(e) => e.preventDefault()}
    >
      {children}
      {refusal && (
        <p
          role="alert"
          className="bg-danger-bg text-danger rounded-btn px-4 py-3 font-medium"
        >
          {refusal}
        </p>
      )}
    </form>
  );
}
