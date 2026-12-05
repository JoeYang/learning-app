import { describe, expect, it } from "vitest";
import { statusLine, type StatusInput } from "./status";

const ZONE = "Australia/Sydney";
// 08:12 in Sydney (UTC+11 in December) on 5 December is 21:12 UTC on the 4th.
const SYNCED = "2026-12-04T21:12:00.000Z";
const NOW = new Date("2026-12-05T01:00:00.000Z");

const line = (
  over: Partial<StatusInput>,
  now = NOW,
  zone: string | undefined = ZONE,
) =>
  statusLine(
    { lastSyncedAt: SYNCED, waiting: 0, refused: 0, signedOut: false, ...over },
    now,
    zone,
  );

describe("statusLine", () => {
  it("says when it synced, and how many wait", () => {
    expect(line({ waiting: 3 })).toBe("Synced 08:12 · 3 waiting");
  });

  it("says only when it synced when nothing waits", () => {
    expect(line({})).toBe("Synced 08:12");
  });

  it("says that it never synced", () => {
    expect(line({ lastSyncedAt: null, waiting: 3 })).toBe(
      "Not synced yet · 3 waiting",
    );
    expect(line({ lastSyncedAt: null })).toBe("Not synced yet");
  });

  it("names the day when the last sync was on another day", () => {
    const next = new Date("2026-12-06T01:00:00.000Z");
    expect(line({ waiting: 1 }, next)).toBe("Synced 5 Dec 08:12 · 1 waiting");
    expect(line({}, new Date("2027-01-02T01:00:00.000Z"))).toBe(
      "Synced 5 Dec 08:12",
    );
  });

  it("uses the day of the phone's own zone, not of UTC", () => {
    // It is 5 Dec in Sydney both times, but the 4th in UTC at the first.
    expect(line({}, new Date("2026-12-05T10:00:00.000Z"))).toBe("Synced 08:12");
    expect(line({}, new Date("2026-12-05T10:00:00.000Z"), "UTC")).toBe(
      "Synced 4 Dec 21:12",
    );
  });

  it("says signed out, with what waits", () => {
    expect(line({ signedOut: true, waiting: 3 })).toBe(
      "Signed out · 3 waiting",
    );
    expect(line({ signedOut: true })).toBe("Signed out");
  });

  it("adds the refused events at the end", () => {
    expect(line({ waiting: 3, refused: 1 })).toBe(
      "Synced 08:12 · 3 waiting · 1 refused",
    );
    expect(line({ refused: 2 })).toBe("Synced 08:12 · 2 refused");
    expect(line({ signedOut: true, waiting: 1, refused: 1 })).toBe(
      "Signed out · 1 waiting · 1 refused",
    );
    expect(line({ lastSyncedAt: null, refused: 1 })).toBe(
      "Not synced yet · 1 refused",
    );
  });

  it("reads a time that does not parse as never synced", () => {
    expect(line({ lastSyncedAt: "yesterday" })).toBe("Not synced yet");
  });

  it("pads the clock to two digits and uses 24 hours", () => {
    expect(line({ lastSyncedAt: "2026-12-05T00:05:00.000Z" })).toBe(
      "Synced 11:05",
    );
    expect(
      line(
        { lastSyncedAt: "2026-12-05T13:07:00.000Z" },
        new Date("2026-12-05T13:30:00.000Z"),
        "UTC",
      ),
    ).toBe("Synced 13:07");
    expect(
      line(
        { lastSyncedAt: "2026-12-05T00:00:00.000Z" },
        new Date("2026-12-05T00:30:00.000Z"),
        "UTC",
      ),
    ).toBe("Synced 00:00");
  });
});
