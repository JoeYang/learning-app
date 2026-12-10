import { describe, expect, it } from "vitest";
import { badgeView } from "./badge";
import type { SaveStatus } from "./types";

const saved: SaveStatus = { state: "saved" };
const saving: SaveStatus = { state: "saving" };
const notSaved = (reason: "storage-full" | "error" | "manual"): SaveStatus => ({
  state: "not-saved",
  reason,
});

describe("badgeView", () => {
  it("shows nothing for an item that no round has looked at yet", () => {
    expect(
      badgeView({ status: undefined, downloaded: false, online: true }),
    ).toBeNull();
  });

  it("says that a downloaded item is saved, and offers Remove", () => {
    expect(
      badgeView({ status: saved, downloaded: true, online: true }),
    ).toEqual({
      text: "Saved for offline",
      saved: true,
      download: false,
      remove: true,
    });
  });

  it("never says needs signal for a saved item, and still offers Remove with no signal", () => {
    const view = badgeView({ status: saved, downloaded: true, online: false });
    expect(view?.text).toBe("Saved for offline");
    expect(view?.remove).toBe(true);
  });

  it("says that the file of the session in progress is kept, with no Remove: it is no download", () => {
    expect(
      badgeView({ status: saved, downloaded: false, online: true }),
    ).toEqual({
      text: "Kept while its session is open",
      saved: true,
      download: false,
      remove: false,
    });
  });

  it("says Saving… while it is downloaded, and offers neither button", () => {
    expect(
      badgeView({ status: saving, downloaded: true, online: true }),
    ).toEqual({
      text: "Saving…",
      saved: false,
      download: false,
      remove: false,
    });
  });

  it("offers Download for an item that was not downloaded, with no words", () => {
    expect(
      badgeView({
        status: notSaved("manual"),
        downloaded: false,
        online: true,
      }),
    ).toEqual({ text: "", saved: false, download: true, remove: false });
  });

  it("says needs signal, and offers no Download, when there is no network", () => {
    expect(
      badgeView({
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
      badgeView({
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
      badgeView({ status: notSaved("error"), downloaded: false, online: true })
        ?.text,
    ).toBe("Not saved: the download failed");
    expect(
      badgeView({ status: notSaved("error"), downloaded: false, online: false })
        ?.text,
    ).toBe("Not saved: the download failed · needs signal");
  });

  it("offers Remove for a download that is not saved yet, to cancel it", () => {
    const view = badgeView({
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
        badgeView({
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
