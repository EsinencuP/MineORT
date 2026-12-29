import { confirmGameLoginAction } from "@/app/actions/access";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";

/** The one-time code that the game shows in the chat at the first login. */
export function GameCodeForm({ back = "/dashboard" }: { back?: string }) {
  return (
    <form
      action={confirmGameLoginAction}
      className="flex flex-wrap items-end gap-3"
    >
      <input type="hidden" name="return_to" value={back} />
      <Field
        name="code"
        label="Код из игры"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        placeholder="000000"
        className="w-36 font-mono text-lg tracking-widest"
        required
      />
      <Button type="submit">Подтвердить</Button>
    </form>
  );
}
