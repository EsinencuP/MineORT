/** The usual numbers of a player. They come from the vanilla statistics. */
export const METRICS: Record<string, string> = {
  play_seconds: "Время в игре",
  walked_blocks: "Пройдено блоков",
  elytra_blocks: "Блоков на элитрах",
  mined_blocks: "Сломано блоков",
  mob_kills: "Побеждено мобов",
  deaths: "Смертей",
  discovered_regions: "Открыто районов",
};

/** Everything the game server counts: the usual numbers and what the heavy achievements need. */
export const COUNTERS: Record<string, string> = {
  ...METRICS,
  dragon_kills: "Побед над драконом",
  wither_kills: "Побед над визером",
  warden_kills: "Побед над варденом",
  raids_won: "Отбито набегов",
  diamond_ore: "Алмазной руды",
  gold_ore: "Золотой руды",
  ancient_debris: "Древних обломков",
  honey_harvests: "Собрано ульев",
  animals_bred: "Разведено животных",
  fish_caught: "Поймано рыб",
};

const number = new Intl.NumberFormat("ru");

export function formatMetric(metric: string, value: number): string {
  if (metric !== "play_seconds") return number.format(value);
  const minutes = Math.floor(value / 60);
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  return hours < 100 && minutes % 60
    ? `${hours} ч ${minutes % 60} мин`
    : `${number.format(hours)} ч`;
}

/** The known metrics in the order of the list above. */
export function orderedMetrics(rows: { metric: string; value: number }[]) {
  const values = new Map(rows.map((r) => [r.metric, Number(r.value)]));
  return Object.entries(METRICS)
    .filter(([metric]) => values.has(metric))
    .map(([metric, label]) => ({
      metric,
      label,
      text: formatMetric(metric, values.get(metric)!),
    }));
}
