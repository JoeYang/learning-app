/** What the status line says. Pure: the clock and the time zone are parameters. */

export interface StatusInput {
  /** An ISO time, or null when the app never synced. */
  readonly lastSyncedAt: string | null;
  /** Events that wait in the outbox. */
  readonly waiting: number;
  /** Events the server refused, which are kept. */
  readonly refused: number;
  /** The gate said no at the last try. */
  readonly signedOut: boolean;
}

function parts(date: Date, timeZone: string | undefined) {
  const get = (options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(date);
  return {
    day: get({ year: "numeric", month: "2-digit", day: "2-digit" }),
    clock: get({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    label: get({ day: "numeric", month: "short" }),
  };
}

/**
 * The line under the title of Home:
 *
 * - `Synced 08:12 · 3 waiting`, or `Synced 08:12` with nothing waiting;
 * - `Synced 2 Dec 08:12` when the last sync was on another day;
 * - `Not synced yet · 3 waiting`;
 * - `Signed out · 3 waiting`;
 * - and `· 1 refused` at the end when an event was refused.
 *
 * Times are in `timeZone` (the phone's own when it is undefined).
 */
export function statusLine(
  { lastSyncedAt, waiting, refused, signedOut }: StatusInput,
  now: Date,
  timeZone?: string,
): string {
  let head: string;
  if (signedOut) {
    head = "Signed out";
  } else if (lastSyncedAt === null) {
    head = "Not synced yet";
  } else {
    const at = new Date(lastSyncedAt);
    if (Number.isNaN(at.getTime())) {
      head = "Not synced yet";
    } else {
      const then = parts(at, timeZone);
      const today = parts(now, timeZone);
      head =
        then.day === today.day
          ? `Synced ${then.clock}`
          : `Synced ${then.label} ${then.clock}`;
    }
  }
  const tail: string[] = [];
  if (waiting > 0) tail.push(`${String(waiting)} waiting`);
  if (refused > 0) tail.push(`${String(refused)} refused`);
  return [head, ...tail].join(" · ");
}
