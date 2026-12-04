import { RATINGS, type StudyEvent } from "@joes-learning-app/schema";

const MOST_ITEMS = 10;

const plural = (n: number, word: string): string =>
  `${String(n)} ${word}${n === 1 ? "" : "s"}`;

/**
 * A short account of the new events, for Claude: how many and where they were written, then
 * the sessions, the dates, the answers, the ratings and the items. `total` is the number of
 * events in the file after the sync, and `file` is the path to show.
 */
export function summarize(
  fresh: readonly StudyEvent[],
  total: number,
  file: string,
): string {
  if (fresh.length === 0) {
    return `0 new events; ${file} is as it was (${plural(total, "event")} in the file)`;
  }
  const lines = [
    `${plural(fresh.length, "new event")} → ${file} (${plural(total, "event")} in the file)`,
    `sessions: ${String(new Set(fresh.map((event) => event.session)).size)}`,
  ];
  const days = fresh.map((event) => event.received.slice(0, 10)).sort();
  const [first, last] = [days[0] ?? "", days.at(-1) ?? ""];
  lines.push(`received: ${first === last ? first : `${first} to ${last}`}`);

  const answers = fresh.filter((event) => event.type === "answer");
  if (answers.length > 0) {
    const correct = answers.filter((event) => event.data.correct).length;
    const firstTry = answers.filter(
      (event) => event.data.correct && event.data.firstTry,
    ).length;
    lines.push(
      `answers: ${String(answers.length)}, correct: ${String(correct)}, first-try correct: ${String(firstTry)}`,
    );
  }
  const ratings = fresh.filter((event) => event.type === "rating");
  if (ratings.length > 0) {
    const counts = RATINGS.map(
      (rating) =>
        [
          rating,
          ratings.filter((event) => event.data.rating === rating).length,
        ] as const,
    ).filter(([, count]) => count > 0);
    lines.push(
      `ratings: ${counts.map(([rating, count]) => `${rating} ${String(count)}`).join(", ")}`,
    );
  }
  const perItem = new Map<string, number>();
  for (const event of fresh) {
    perItem.set(event.item, (perItem.get(event.item) ?? 0) + 1);
  }
  const items = [...perItem].sort(
    (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1),
  );
  const shown = items
    .slice(0, MOST_ITEMS)
    .map(([item, count]) => `${item} (${String(count)})`);
  if (items.length > MOST_ITEMS) {
    shown.push(`and ${String(items.length - MOST_ITEMS)} more`);
  }
  lines.push(`items: ${shown.join(", ")}`);
  return lines.join("\n");
}
