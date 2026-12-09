import { RATINGS, type StudyEvent } from "@joes-learning-app/schema";

const MOST_ITEMS = 10;

const plural = (n: number, word: string): string =>
  `${String(n)} ${word}${n === 1 ? "" : "s"}`;

/**
 * The server's time of each item's latest reset among the events. Times are 24-character UTC
 * texts, so text order is time order.
 */
function latestResets(events: readonly StudyEvent[]): Map<string, string> {
  const latest = new Map<string, string>();
  for (const event of events) {
    const had = latest.get(event.item);
    if (event.type === "reset" && (had === undefined || event.received > had)) {
      latest.set(event.item, event.received);
    }
  }
  return latest;
}

/** The first names of a list, and how many more there are. */
function shortList(names: readonly string[]): string {
  const shown = names.slice(0, MOST_ITEMS).join(", ");
  return names.length > MOST_ITEMS
    ? `${shown} and ${String(names.length - MOST_ITEMS)} more`
    : shown;
}

/**
 * A short account of the new events, for Claude: how many and where they were written, then
 * the sessions, the dates, the resets, the answers, the ratings and the items. `total` is the
 * number of events in the file after the sync, `file` is the path to show, and `earlier` are
 * the events the file had before.
 *
 * The sessions, the answers and the ratings count only what the server got after the latest
 * reset of the item (of the new events or the earlier ones), as the owner's scores do: an
 * event in the reset's own millisecond is before it. A reset is not a session. The dates and
 * the items count every new event.
 */
export function summarize(
  fresh: readonly StudyEvent[],
  total: number,
  file: string,
  earlier: readonly StudyEvent[] = [],
): string {
  if (fresh.length === 0) {
    return `0 new events; ${file} is as it was (${plural(total, "event")} in the file)`;
  }
  const resetAt = latestResets([...earlier, ...fresh]);
  const counted = fresh.filter((event) => {
    const reset = resetAt.get(event.item);
    return (
      event.type !== "reset" && (reset === undefined || event.received > reset)
    );
  });
  const lines = [
    `${plural(fresh.length, "new event")} → ${file} (${plural(total, "event")} in the file)`,
    `sessions: ${String(new Set(counted.map((event) => event.session)).size)}`,
  ];
  const days = fresh.map((event) => event.received.slice(0, 10)).sort();
  const [first, last] = [days[0] ?? "", days.at(-1) ?? ""];
  lines.push(`received: ${first === last ? first : `${first} to ${last}`}`);

  const reset = [
    ...new Set(
      fresh.filter((event) => event.type === "reset").map((e) => e.item),
    ),
  ].sort();
  if (reset.length > 0) {
    lines.push(
      `resets: ${shortList(reset)}; the counts below are of what came after`,
    );
  }
  const answers = counted.filter((event) => event.type === "answer");
  if (answers.length > 0) {
    const correct = answers.filter((event) => event.data.correct).length;
    const firstTry = answers.filter(
      (event) => event.data.correct && event.data.firstTry,
    ).length;
    lines.push(
      `answers: ${String(answers.length)}, correct: ${String(correct)}, first-try correct: ${String(firstTry)}`,
    );
  }
  const ratings = counted.filter((event) => event.type === "rating");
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
