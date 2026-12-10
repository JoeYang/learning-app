import { describe, expect, it } from "vitest";
import * as settings from "./settings";
import {
  readAdopted,
  readPicks,
  writeAdopted,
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

describe("the downloads", () => {
  it("have no record at first, and are kept", () => {
    const storage = memory();
    expect(readPicks(storage)).toBeNull();
    expect(writePicks(["a", "b"], storage)).toBe(true);
    expect(readPicks(storage)).toEqual(["a", "b"]);
  });

  it("keep an empty list as a record: nothing is downloaded, and that is known", () => {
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

  it("have no record when there is no localStorage or it throws, and say that a change was not kept", () => {
    expect(readPicks(null)).toBeNull();
    expect(readPicks(throwing)).toBeNull();
    expect(writePicks(["a"], null)).toBe(false);
    expect(writePicks(["a"], throwing)).toBe(false);
  });
});

describe("the auto-save setting that older versions kept", () => {
  it("is ignored: nothing reads it, whatever it says", () => {
    for (const old of ["on", "off", "garbage"]) {
      const storage = memory();
      storage.setItem("study.autoSave", old);
      expect(readPicks(storage)).toBeNull();
      expect(writePicks(["a"], storage)).toBe(true);
      expect(readPicks(storage)).toEqual(["a"]);
      // It is not read, and it is not touched.
      expect(storage.getItem("study.autoSave")).toBe(old);
    }
  });

  it("has no reader or writer any more", () => {
    expect(Object.keys(settings).sort()).toEqual([
      "pageStorage",
      "readAdopted",
      "readPicks",
      "writeAdopted",
      "writePicks",
    ]);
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
