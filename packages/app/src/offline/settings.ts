/**
 * What the offline layer keeps in `localStorage`: which items were downloaded. A missing or
 * throwing `localStorage` (private browsing, a blocked page) is not an error: there is no record,
 * and a change is reported as not kept.
 *
 * Older versions also kept `study.autoSave` there. Nothing reads or writes it now, and it is left
 * where it is: an old stored setting is ignored.
 */

const PICKS_KEY = "study.savedPicks";
const ADOPTED_KEY = "study.autoSaveAdopted";

/** The part of `Storage` that is used. */
export type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

/** The `localStorage` of this page, or null when there is none or it will not be named. */
export function pageStorage(): SettingsStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function read(storage: SettingsStorage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(
  storage: SettingsStorage | null,
  key: string,
  value: string,
): boolean {
  try {
    if (storage === null) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/**
 * The ids of the items that were downloaded, or null when there is no record of them: a phone
 * that never kept any, one with no `localStorage`, or a damaged record.
 */
export function readPicks(
  storage: SettingsStorage | null = pageStorage(),
): string[] | null {
  const raw = read(storage, PICKS_KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : null;
  } catch {
    return null;
  }
}

/** Keeps the picks, an empty list too. False when they could not be kept. */
export function writePicks(
  picks: readonly string[],
  storage: SettingsStorage | null = pageStorage(),
): boolean {
  return write(storage, PICKS_KEY, JSON.stringify(picks));
}

/**
 * Whether the saved items of a phone from before were adopted as downloads (see `createSync`).
 * It is its own record, and not whether the downloads exist, because a phone that already has
 * downloads can still have items that auto-save saved.
 */
export function readAdopted(
  storage: SettingsStorage | null = pageStorage(),
): boolean {
  return read(storage, ADOPTED_KEY) === "yes";
}

/** Keeps that they were. False when it could not be kept. */
export function writeAdopted(
  storage: SettingsStorage | null = pageStorage(),
): boolean {
  return write(storage, ADOPTED_KEY, "yes");
}
