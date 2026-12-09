import { describe, expect, it } from "vitest";
import type { DiscardOutcome } from "./discard";
import { discardNote } from "./discard-note";

describe("discardNote: the words on Home", () => {
  const title = "Design patterns";
  const note = (outcome: DiscardOutcome) => discardNote(outcome, title);

  it("says the topic starts again from 0, and reloads the topics", () => {
    expect(note({ kind: "discarded", session: "cleared" })).toEqual({
      ok: true,
      text: "Design patterns was discarded: it starts again from 0.",
      reload: true,
      signIn: false,
    });
    expect(note({ kind: "discarded", session: "none" }).text).toBe(
      "Design patterns was discarded: it starts again from 0.",
    );
  });

  it("says when the session in progress could not be cleared on this phone", () => {
    expect(note({ kind: "discarded", session: "kept" })).toEqual({
      ok: false,
      text: "Design patterns was discarded, but its session in progress could not be cleared on this phone.",
      reload: true,
      signIn: false,
    });
  });

  it("says that answers not sent yet will count when they arrive, when the outbox could not be sent first", () => {
    expect(note({ kind: "discarded", session: "none", unsent: true })).toEqual({
      ok: false,
      text: "Design patterns was discarded. Answers on this phone that are not sent yet will count when they arrive, so it may not show 0.",
      reload: true,
      signIn: false,
    });
    expect(
      note({ kind: "discarded", session: "kept", unsent: true }).text,
    ).toBe(
      "Design patterns was discarded, but its session in progress could not be cleared on this phone. Answers on this phone that are not sent yet will count when they arrive, so it may not show 0.",
    );
  });

  it("says Discard needs signal, offline", () => {
    expect(note({ kind: "needs-signal" })).toEqual({
      ok: false,
      text: "Discard needs signal. Nothing was changed: try again when the phone is online.",
      reload: false,
      signIn: false,
    });
  });

  it("says plainly that a topic has too many items to reset, and loads the topics again", () => {
    expect(note({ kind: "too-many", count: 40 })).toEqual({
      ok: false,
      text: "Design patterns has 40 items, and Discard can reset at most 33. Nothing was changed.",
      // The topic may have grown past 33 on the server: the phone's copy shows it then.
      reload: true,
      signIn: false,
    });
  });

  it.each([
    [
      { kind: "failed", reason: "not-found", status: 404 },
      "Design patterns is no longer in the Library, so there was nothing to discard.",
      true,
    ],
    [
      { kind: "failed", reason: "conflict", status: 409 },
      "Design patterns was changing while Discard ran. Nothing was changed: try again.",
      // A 409 may be a topic that grew past 33 items: loaded again, the next try says so.
      true,
    ],
    [
      { kind: "failed", reason: "unavailable", status: 503 },
      "Discard did not work: the server could not be reached just now (503). Nothing was changed: try again in a moment.",
      false,
    ],
    [
      { kind: "failed", reason: "offline" },
      "Discard did not work: there is no connection. Nothing was changed on this phone: try again when it has signal.",
      false,
    ],
    [
      { kind: "failed", reason: "timeout" },
      "Discard did not work: the server was too slow. Nothing was changed on this phone: try again.",
      false,
    ],
    [
      { kind: "failed", reason: "status", status: 400 },
      "Discard did not work: the server answered 400. Nothing was changed.",
      false,
    ],
    [
      { kind: "failed", reason: "invalid" },
      "Discard got an answer the app does not understand. The topics are loaded again to show where it stands.",
      true,
    ],
  ] as [DiscardOutcome, string, boolean][])(
    "%o: %s",
    (outcome, text, reload) => {
      expect(note(outcome)).toEqual({ ok: false, text, reload, signIn: false });
    },
  );

  it("asks to sign in when the gate said no", () => {
    expect(note({ kind: "failed", reason: "signed-out", status: 403 })).toEqual(
      {
        ok: false,
        text: "Discard did not work: you are signed out. Sign in, then try again.",
        reload: false,
        signIn: true,
      },
    );
  });
});
