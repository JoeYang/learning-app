import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  readAdopted,
  readPicks,
  readSettings,
  writeAdopted,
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
  it("have no record at first, and are kept", () => {
    const storage = memory();
    expect(readPicks(storage)).toBeNull();
    expect(writePicks(["a", "b"], storage)).toBe(true);
    expect(readPicks(storage)).toEqual(["a", "b"]);
  });

  it("keep an empty list as a record", () => {
    const storage = memory();
    expect(writePicks([], storage)).toBe(true);
    expect(readPicks(storage)).toEqual([]);
  });

  it("read a damaged record as no record, and keep only the strings of a list", () => {
    const storage = memory();
    storage.setItem("study.savedPicks", "{not json");
    expect(readPicks(storage)).toBeNull();
    storage.setItem("study.savedPicks", '{"a":1}');
    expect(readPicks(storage)).toBeNull();
    storage.setItem("study.savedPicks", '["a",3,null,"b"]');
    expect(readPicks(storage)).toEqual(["a", "b"]);
  });

  it("have no record when there is no localStorage or it throws", () => {
    expect(readPicks(null)).toBeNull();
    expect(readPicks(throwing)).toBeNull();
    expect(writePicks(["a"], null)).toBe(false);
    expect(writePicks(["a"], throwing)).toBe(false);
  });
});

describe("the record that the saved items were adopted", () => {
  it("is not there at first, and is kept", () => {
    const storage = memory();
    expect(readAdopted(storage)).toBe(false);
    expect(writeAdopted(storage)).toBe(true);
    expect(readAdopted(storage)).toBe(true);
    expect(storage.getItem("study.autoSaveAdopted")).toBe("yes");
  });

  it("is not the auto-save setting: that key is not read for it", () => {
    const storage = memory();
    storage.setItem("study.autoSave", "yes");
    expect(readAdopted(storage)).toBe(false);
  });

  it("is not there when there is no localStorage or it throws, and says that it was not kept", () => {
    expect(readAdopted(null)).toBe(false);
    expect(readAdopted(throwing)).toBe(false);
    expect(writeAdopted(null)).toBe(false);
    expect(writeAdopted(throwing)).toBe(false);
  });
});
