import { describe, expect, it } from "vitest";
import { removeAllNote } from "./remove-note";

describe("removeAllNote", () => {
  it("says that every saved item was removed, and that the answers that wait are kept", () => {
    expect(removeAllNote({ worked: true, keptForSession: false })).toEqual({
      ok: true,
      text: "Every saved item was removed from this phone. The answers that wait to be sent are kept.",
    });
  });

  it("says that one item stays while its session is open, when the file of the session was kept", () => {
    const note = removeAllNote({ worked: true, keptForSession: true });
    expect(note.ok).toBe(true);
    expect(note.text).toBe(
      "Every saved item was removed from this phone, except one that is kept while its session is open. The answers that wait to be sent are kept.",
    );
  });

  it("says that it could not remove every saved item, and to try again", () => {
    for (const keptForSession of [false, true]) {
      const note = removeAllNote({ worked: false, keptForSession });
      expect(note.ok).toBe(false);
      expect(note.text).toBe(
        "Could not remove every saved item. Try again. The answers that wait to be sent are kept.",
      );
    }
  });
});
