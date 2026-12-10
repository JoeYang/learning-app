import type { Settings } from "./types";

/**
 * The settings of the offline layer, kept in `localStorage`. A missing or throwing
 * `localStorage` (private browsing, a blocked page) is not an error: the defaults are used and
 * a change lasts until the page closes.
 */

const AUTO_SAVE_KEY = "study.autoSave";
const PICKS_KEY = "study.savedPicks";
const ADOPTED_KEY = "study.autoSaveAdopted";

/** The part of `Storage` that is used. */
export type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

export const DEFAULT_SETTINGS: Settings = { autoSave: true };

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

/** The settings. Auto-save is on unless it was turned off. */
export function readSettings(
  storage: SettingsStorage | null = pageStorage(),
): Settings {
  return { autoSave: read(storage, AUTO_SAVE_KEY) !== "off" };
}

/** Keeps the auto-save setting. False when it could not be kept. */
export function writeAutoSave(
  autoSave: boolean,
  storage: SettingsStorage | null = pageStorage(),
): boolean {
  return write(storage, AUTO_SAVE_KEY, autoSave ? "on" : "off");
}

/**
 * The ids of the items that were downloaded (Download, once the Save button), or null when there
 * is no record of them: a phone that never kept any, one with no `localStorage`, or a damaged
 * record.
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
