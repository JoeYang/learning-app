import { readFile, readdir, stat, utimes } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { answerEvent, idN, minutesPast9 } from "../testing/events";
import { clientFor } from "../testing/harness";
import { event, useHookWorld } from "../testing/hook-world";
import { countNewResults, formatDay } from "./session-start";

const { world, sessionFile, sync, hook } = useHookWorld();

describe("formatDay", () => {
  it.each([
    ["2026-12-01T12:00:00Z", "UTC", "Tue 1 Dec"],
    ["2026-12-04T12:00:00Z", "UTC", "Fri 4 Dec"],
    ["2026-01-31T12:00:00Z", "UTC", "Sat 31 Jan"],
    ["2026-12-04T22:30:00Z", "Pacific/Auckland", "Sat 5 Dec"],
    ["2026-12-04T22:30:00Z", "America/Los_Angeles", "Fri 4 Dec"],
    ["2026-12-04T23:59:59Z", "UTC", "Fri 4 Dec"],
    ["2026-12-05T00:00:00Z", "UTC", "Sat 5 Dec"],
  ])("shows %s in %s as %s", (time, zone, shown) => {
    expect(formatDay(Date.parse(time), zone)).toBe(shown);
  });

  it("uses the time zone of the machine when none is given", () => {
    expect(formatDay(Date.parse("2026-12-04T12:00:00Z"))).toMatch(
      /^(Thu|Fri|Sat) \d{1,2} Dec$/,
    );
  });
});

describe("the note", () => {
  it("says how many results are new, and the day of the newest that is synced", async () => {
    await sync(event(1, 1), event(2, 5));
    world.fake.store.events.push(
      event(1, 1),
      event(2, 5),
      event(3, 8),
      event(4, 9),
    );
    const { lines, code } = await hook();
    expect(lines).toEqual(["2 new results since Fri 4 Dec"]);
    expect(code).toBe(0);
  });

  it("says the day in the local time zone of the newest synced event", async () => {
    await sync(
      answerEvent({ id: idN(1), received: "2026-12-04T22:30:00.000Z" }),
    );
    expect((await hook({ timeZone: "Pacific/Auckland" })).lines).toEqual([
      "0 new results since Sat 5 Dec",
    ]);
    expect((await hook({ timeZone: "America/Los_Angeles" })).lines).toEqual([
      "0 new results since Fri 4 Dec",
    ]);
  });

  it("says 0 when nothing is new", async () => {
    await sync(event(1), event(2));
    world.fake.store.events.push(event(1), event(2));
    expect((await hook()).lines).toEqual(["0 new results since Fri 4 Dec"]);
  });

  it("counts every page, not only the first", async () => {
    await sync(event(1, 1));
    world.fake.store.events.push(
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => event(n, n)),
    );
    expect((await hook()).lines).toEqual(["8 new results since Fri 4 Dec"]);
  });

  it("counts a late event inside the overlap, which the same ask as sync_results finds", async () => {
    await sync(event(1, 1), event(2, 40));
    world.fake.store.events.push(event(1, 1), event(2, 40), event(3, 30));
    expect((await hook()).lines).toEqual(["1 new results since Fri 4 Dec"]);
    const asked = world.fake.requestsTo("/api/owner/results")[0]?.query.since;
    expect(asked).toBe(minutesPast9(25));
  });

  it("says that none are synced yet when there is no results file", async () => {
    world.fake.store.events.push(event(1), event(2), event(3));
    expect((await hook()).lines).toEqual(["3 new results (none synced yet)"]);
    world.fake.store.events.length = 0;
    expect((await hook()).lines).toEqual(["0 new results (none synced yet)"]);
  });

  it("prints one line, and nothing else", async () => {
    await sync(event(1));
    const { lines } = await hook();
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain("\n");
  });

  it("counts, with a client of its own, through countNewResults", async () => {
    await sync(event(1));
    world.fake.store.events.push(event(1), event(2));
    expect(
      await countNewResults(clientFor(world.fake), world.repo.paths, "UTC"),
    ).toBe("1 new results since Fri 4 Dec");
  });
});

describe("it changes nothing", () => {
  /** Bytes, modes and times of the files that the hook could touch, and the list of every file. */
  async function snapshot() {
    const info = async (file: string) => {
      const stats = await stat(file).catch(() => null);
      return stats === null
        ? null
        : {
            bytes: (await readFile(file)).toString("base64"),
            mtime: stats.mtimeMs,
            mode: stats.mode,
          };
    };
    return {
      results: await info(world.repo.paths.resultsFile),
      session: await info(sessionFile()),
      files: (await readdir(world.repo.root, { recursive: true })).sort(),
    };
  }

  it("not the results file, not the session file, and the site sees only GETs", async () => {
    await sync(event(1));
    world.fake.store.events.push(event(1), event(2), event(3), event(4));
    // The files are given a time in the past: a write would change it.
    const past = new Date("2026-01-01T00:00:00Z");
    await utimes(world.repo.paths.resultsFile, past, past);
    await utimes(sessionFile(), past, past);
    const before = await snapshot();
    const { lines } = await hook();
    expect(lines[0]).toContain("3 new results");
    expect(await snapshot()).toEqual(before);
    expect(world.fake.requests.length).toBeGreaterThan(0);
    expect(world.fake.requests.every((r) => r.method === "GET")).toBe(true);
  });

  it("not the session file, even when the site renews the cookies", async () => {
    await sync(event(1));
    world.fake.renewCookies = true;
    const before = await snapshot();
    await hook();
    expect(world.fake.cookieSets.length).toBeGreaterThan(1);
    expect(await snapshot()).toEqual(before);
  });
});
