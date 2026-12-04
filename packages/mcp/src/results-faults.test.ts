import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { StudyEvent } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { syncResults } from "./results";
import { answerEvent, idN, minutesPast9 } from "./testing/events";
import { FakeApi } from "./testing/fake-api";
import { clientFor, failureOf } from "./testing/harness";
import type { Paths } from "./types";

let fake: FakeApi;
let dir: string;
let paths: Paths;
beforeEach(async () => {
  fake = await FakeApi.start({ pageSize: 3 });
  dir = await mkdtemp(join(tmpdir(), "study-sync-"));
  paths = {
    repoRoot: dir,
    resultsFile: join(dir, "results", "events.jsonl"),
    contentDir: join(dir, "content"),
    sessionFile: join(dir, "session.json"),
  };
});
afterEach(async () => {
  await fake.close();
  await rm(dir, { recursive: true, force: true });
});

const sync = () => syncResults(clientFor(fake), paths);
const event = (n: number, minute = n): StudyEvent =>
  answerEvent({ id: idN(n), received: minutesPast9(minute) });

describe("syncResults", () => {
  describe("when something fails, it writes nothing", () => {
    const faults = [
      ["the site goes down", "reset"],
      [
        "the site answers 503",
        {
          status: 503,
          body: { error: "the study data cannot be reached just now" },
        },
      ],
      ["the answer is broken JSON", "malformed"],
      ["the answer is cut short", "partial"],
      ["the site shows the login page", "html"],
    ] as const;

    it.each(faults)("with a file: %s on page 2", async (_name, reaction) => {
      fake.store.events.push(...[1, 2].map((n) => event(n, 1)));
      await sync();
      const before = await readFile(paths.resultsFile);
      fake.store.events.push(...[3, 4, 5, 6, 7].map((n) => event(n, 50)));
      fake.fail("/api/owner/results", reaction, { skip: 1 });
      const error = await failureOf(sync());
      expect(error.message).not.toBe("");
      expect(await readFile(paths.resultsFile)).toEqual(before);
      expect(await readdir(join(dir, "results"))).toEqual(["events.jsonl"]);
    });

    it.each(faults)("with no file: %s on page 2", async (_name, reaction) => {
      fake.store.events.push(...[1, 2, 3, 4, 5].map((n) => event(n)));
      fake.fail("/api/owner/results", reaction, { skip: 1 });
      await failureOf(sync());
      await expect(readdir(join(dir, "results"))).rejects.toThrow();
    });

    it("when the site is down from the start", async () => {
      await fake.stop();
      const error = await failureOf(sync());
      expect(error.kind).toBe("unavailable");
      await expect(readdir(join(dir, "results"))).rejects.toThrow();
    });

    it("when the file has a bad line: no request is sent, and the file is the same", async () => {
      await mkdir(join(dir, "results"));
      await writeFile(
        paths.resultsFile,
        `${JSON.stringify(event(1))}\nnot json\n`,
      );
      const before = await readFile(paths.resultsFile);
      const error = await failureOf(sync());
      expect(error.kind).toBe("local-file");
      expect(error.message).toContain("line 2");
      expect(fake.requests).toEqual([]);
      expect(await readFile(paths.resultsFile)).toEqual(before);
    });
  });

  it("goes on with the next sync after one failed", async () => {
    fake.store.events.push(event(1));
    fake.fail("/api/owner/results", "reset", { times: 1 });
    await failureOf(sync());
    expect(await sync()).toContain("1 new event");
  });
});
