import { describe, expect, it } from "vitest";
import { badgeView, type BadgeInput } from "./badge";
import type { SaveStatus } from "./types";

/** `badgeView`, for an item that is not the one of the session in progress unless it says so. */
const show = (input: Omit<BadgeInput, "inSession"> & { inSession?: boolean }) =>
  badgeView({ inSession: false, ...input });

const saved: SaveStatus = { state: "saved" };
const saving: SaveStatus = { state: "saving" };
const notSaved = (reason: "storage-full" | "error" | "manual"): SaveStatus => ({
  state: "not-saved",
  reason,
});

describe("badgeView", () => {
  it("shows nothing for an item that no round has looked at yet", () => {
    expect(
      show({ status: undefined, downloaded: false, online: true }),
    ).toBeNull();
  });

  it("says that a downloaded item is saved, and offers Remove", () => {
    expect(show({ status: saved, downloaded: true, online: true })).toEqual({
      text: "Saved for offline",
      saved: true,
      download: false,
      remove: true,
    });
  });

  it("never says needs signal for a saved item, and still offers Remove with no signal", () => {
    const view = show({ status: saved, downloaded: true, online: false });
    expect(view?.text).toBe("Saved for offline");
    expect(view?.remove).toBe(true);
  });

  it("says that the file of the session in progress is kept, with no Remove: it is no download", () => {
    expect(
      show({ status: saved, downloaded: false, inSession: true, online: true }),
    ).toEqual({
      text: "Kept while its session is open",
      saved: true,
      download: false,
      remove: false,
    });
  });

  it("says that an item saved for no session is saved, and offers Remove: only the item of the session in progress is kept for it", () => {
    expect(show({ status: saved, downloaded: false, online: true })).toEqual({
      text: "Saved for offline",
      saved: true,
      download: false,
      remove: true,
    });
  });

  it("says that a download is saved when it is the item of the session in progress too, and offers Remove", () => {
    expect(
      show({ status: saved, downloaded: true, inSession: true, online: true }),
    ).toEqual({
      text: "Saved for offline",
      saved: true,
      download: false,
      remove: true,
    });
  });

  it("says Saving… while it is downloaded, and offers neither button", () => {
    expect(show({ status: saving, downloaded: true, online: true })).toEqual({
      text: "Saving…",
      saved: false,
      download: false,
      remove: false,
    });
  });

  it("offers Download for an item that was not downloaded, with no words", () => {
    expect(
      show({
        status: notSaved("manual"),
        downloaded: false,
        online: true,
      }),
    ).toEqual({ text: "", saved: false, download: true, remove: false });
  });

  it("says needs signal, and offers no Download, when there is no network", () => {
    expect(
      show({
        status: notSaved("manual"),
        downloaded: false,
        online: false,
      }),
    ).toEqual({
      text: "needs signal",
      saved: false,
      download: false,
      remove: false,
    });
  });

  it("says that the phone is full, and offers Download again", () => {
    expect(
      show({
        status: notSaved("storage-full"),
        downloaded: true,
        online: true,
      }),
    ).toEqual({
      text: "Not saved: phone storage is full",
      saved: false,
      download: true,
      remove: true,
    });
  });

  it("says that the download failed, and with no signal that it needs signal", () => {
    expect(
      show({ status: notSaved("error"), downloaded: false, online: true })
        ?.text,
    ).toBe("Not saved: the download failed");
    expect(
      show({ status: notSaved("error"), downloaded: false, online: false })
        ?.text,
    ).toBe("Not saved: the download failed · needs signal");
  });

  it("offers Remove for a download that is not saved yet, to cancel it", () => {
    const view = show({
      status: notSaved("manual"),
      downloaded: true,
      online: false,
    });
    expect(view).toEqual({
      text: "needs signal",
      saved: false,
      download: false,
      remove: true,
    });
  });

  it("says that it could not remove, and offers Remove again, with or without signal", () => {
    for (const online of [true, false]) {
      expect(
        show({
          status: { state: "remove-failed" },
          downloaded: true,
          online,
        }),
      ).toEqual({
        text: "Could not remove: try again",
        saved: false,
        download: false,
        remove: true,
      });
    }
  });
});
