const rules = new Intl.PluralRules("ru-RU");

/** 1 день, 2 дня, 5 дней */
export function plural(n: number, one: string, few: string, many: string) {
  const form = rules.select(n);
  return `${n} ${form === "one" ? one : form === "few" ? few : many}`;
}
