import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  readPicks,
  readSettings,
  writeAutoSave,
  writePicks,
  type SettingsStorage,
} from "./settings";

function memory(): SettingsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const throwing: SettingsStorage = {
  getItem: () => {
    throw new DOMException("blocked", "SecurityError");
  },
  setItem: () => {
    throw new DOMException("full", "QuotaExceededError");
  },
};

describe("auto-save", () => {
  it("is on by default", () => {
    expect(DEFAULT_SETTINGS.autoSave).toBe(true);
    expect(readSettings(memory())).toEqual({ autoSave: true });
  });

  it("is kept when turned off, and when turned on again", () => {
    const storage = memory();
    expect(writeAutoSave(false, storage)).toBe(true);
    expect(readSettings(storage)).toEqual({ autoSave: false });
    expect(writeAutoSave(true, storage)).toBe(true);
    expect(readSettings(storage)).toEqual({ autoSave: true });
  });

  it("falls back to on when there is no localStorage", () => {
    expect(readSettings(null)).toEqual({ autoSave: true });
    expect(writeAutoSave(false, null)).toBe(false);
  });

  it("falls back to on when localStorage throws, and says that it could not keep a change", () => {
    expect(readSettings(throwing)).toEqual({ autoSave: true });
    expect(writeAutoSave(false, throwing)).toBe(false);
  });

  it("reads any other value as on", () => {
    const storage = memory();
    storage.setItem("study.autoSave", "garbage");
    expect(readSettings(storage)).toEqual({ autoSave: true });
  });
});

describe("the picks of the Save button", () => {
  it("start empty, and are kept", () => {
    const storage = memory();
    expect(readPicks(storage)).toEqual([]);
    expect(writePicks(["a", "b"], storage)).toBe(true);
    expect(readPicks(storage)).toEqual(["a", "b"]);
  });

  it("read a damaged record as no picks, and keep only the strings of a list", () => {
    const storage = memory();
    storage.setItem("study.savedPicks", "{not json");
    expect(readPicks(storage)).toEqual([]);
    storage.setItem("study.savedPicks", '{"a":1}');
    expect(readPicks(storage)).toEqual([]);
    storage.setItem("study.savedPicks", '["a",3,null,"b"]');
    expect(readPicks(storage)).toEqual(["a", "b"]);
  });

  it("are none when there is no localStorage or it throws", () => {
    expect(readPicks(null)).toEqual([]);
    expect(readPicks(throwing)).toEqual([]);
    expect(writePicks(["a"], null)).toBe(false);
    expect(writePicks(["a"], throwing)).toBe(false);
  });
});
