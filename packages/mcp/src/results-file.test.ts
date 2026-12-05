import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "./config";
import {
  appendEvents,
  exclusive,
  readLocal,
  readLocalEvents,
  splitLines,
} from "./results-file";
import { answerEvent, doneEvent, idN, minutesPast9 } from "./testing/events";
import { failureOf } from "./testing/harness";

let dir: string;
let file: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "study-results-"));
  file = join(dir, "results", "events.jsonl");
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** The line separator and the paragraph separator, which JSON allows inside a string. */
const LS = String.fromCodePoint(0x2028);
const PS = String.fromCodePoint(0x2029);

const line = (n: number): string =>
  `${JSON.stringify(answerEvent({ id: idN(n), received: minutesPast9(n) }))}\n`;

async function put(text: string, mode = 0o644): Promise<void> {
  await mkdir(join(dir, "results"), { recursive: true });
  await writeFile(file, text);
  await chmod(file, mode);
}

describe("splitLines", () => {
  it("splits on a line feed only, so that U+2028 and U+2029 stay inside a line", () => {
    expect(splitLines(`a${LS}b${PS}c\nd`)).toEqual([`a${LS}b${PS}c`, "d"]);
  });

  it("drops the empty piece after a final line feed, and keeps a last line with none", () => {
    expect(splitLines("a\nb\n")).toEqual(["a", "b"]);
    expect(splitLines("a\nb")).toEqual(["a", "b"]);
    expect(splitLines("")).toEqual([]);
  });
});

describe("readLocalEvents", () => {
  it("is empty when the file is missing", async () => {
    expect(await readLocalEvents(file)).toEqual([]);
  });

  it("reads one event for each line, in the order of the file", async () => {
    await put(line(2) + line(1));
    expect((await readLocalEvents(file)).map((e) => e.id)).toEqual([
      idN(2),
      idN(1),
    ]);
  });

  it("reads a file with no final line feed, a CRLF file and a blank line", async () => {
    await put(`${line(1)}\n${line(2).trimEnd()}`);
    expect(await readLocalEvents(file)).toHaveLength(2);
    await put(line(1).replace("\n", "\r\n") + line(2));
    expect(await readLocalEvents(file)).toHaveLength(2);
  });

  it("names the line that is not JSON, counting from 1", async () => {
    await put(`${line(1)}{not json\n${line(3)}`);
    const error = await failureOf(readLocalEvents(file));
    expect(error.kind).toBe("local-file");
    expect(error.message).toContain("line 2");
    expect(error.message).toContain("not JSON");
  });

  it("names the line that is not an event, and the field", async () => {
    await put(
      `${line(1)}${JSON.stringify({ ...answerEvent({ received: minutesPast9(1) }), item: "Bad Id" })}\n`,
    );
    const error = await failureOf(readLocalEvents(file));
    expect(error.message).toContain("line 2");
    expect(error.message).toContain("item");
  });

  it("counts a line that holds U+2028 as one line", async () => {
    await put(`${line(1)}"a${LS}b"\n`);
    expect((await failureOf(readLocalEvents(file))).message).toContain(
      "line 2",
    );
  });

  it("says what is wrong with a file that is not UTF-8, and a path that is a folder", async () => {
    await put("");
    await writeFile(file, Buffer.from([0xff, 0xfe, 0x7b]));
    expect((await failureOf(readLocalEvents(file))).message).toContain("UTF-8");
    await rm(file);
    await mkdir(file);
    expect((await failureOf(readLocalEvents(file))).kind).toBe("local-file");
  });

  it("never repeats a line of the file in its message", async () => {
    await put('{"secret": "do-not-print-this"}\n');
    expect((await failureOf(readLocalEvents(file))).message).not.toContain(
      "do-not-print-this",
    );
  });
});

describe("appendEvents", () => {
  it("makes the folder, and writes each event as one line", async () => {
    const events = [
      answerEvent({ id: idN(1), received: minutesPast9(1) }),
      doneEvent({ id: idN(2), received: minutesPast9(2) }),
    ];
    await appendEvents(file, await readLocal(file), events);
    const text = await readFile(file, "utf8");
    expect(text.endsWith("\n")).toBe(true);
    expect(
      text
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l) as unknown),
    ).toEqual(events);
  });

  it("keeps the old bytes exactly and adds a line feed that was missing", async () => {
    const old = `${line(1)}${line(2).trimEnd()}`;
    await put(old);
    await appendEvents(file, await readLocal(file), [
      answerEvent({ id: idN(3), received: minutesPast9(3) }),
    ]);
    const text = await readFile(file, "utf8");
    expect(text.startsWith(old)).toBe(true);
    expect(text.slice(old.length)).toBe(`\n${line(3)}`);
  });

  it("keeps the mode of a file that is already there", async () => {
    await put(line(1), 0o600);
    await appendEvents(file, await readLocal(file), [
      answerEvent({ id: idN(2), received: minutesPast9(2) }),
    ]);
    expect((await stat(file)).mode & 0o777).toBe(0o600);
  });

  it("removes its temporary file, and says nothing was changed, when the rename fails", async () => {
    await put(line(1));
    const local = await readLocal(file);
    // A folder with something in it takes the place of the file: the rename cannot work.
    await rm(file);
    await mkdir(join(file, "inner"), { recursive: true });
    const error = await failureOf(
      appendEvents(file, local, [
        answerEvent({ id: idN(2), received: minutesPast9(2) }),
      ]),
    );
    expect(error.kind).toBe("local-file");
    expect(error.message).toContain("Nothing was changed");
    expect(await readdir(join(dir, "results"))).toEqual(["events.jsonl"]);
    expect((await stat(file)).isDirectory()).toBe(true);
  });
});

describe("exclusive", () => {
  it("runs the tasks for one file one after the other", async () => {
    const order: string[] = [];
    const task = (name: string, ms: number) => async () => {
      order.push(`${name} start`);
      await new Promise((resolve) => setTimeout(resolve, ms));
      order.push(`${name} end`);
    };
    await Promise.all([
      exclusive(file, task("a", 30)),
      exclusive(file, task("b", 1)),
    ]);
    expect(order).toEqual(["a start", "a end", "b start", "b end"]);
  });

  it("lets a task of another file run at the same time", async () => {
    const order: string[] = [];
    const task = (name: string, ms: number) => async () => {
      order.push(`${name} start`);
      await new Promise((resolve) => setTimeout(resolve, ms));
      order.push(`${name} end`);
    };
    await Promise.all([
      exclusive(file, task("a", 30)),
      exclusive(`${file}.other`, task("b", 1)),
    ]);
    expect(order).toEqual(["a start", "b start", "b end", "a end"]);
  });

  it("runs the next task when one fails, and gives each its own result or error", async () => {
    const failing = exclusive(file, () => Promise.reject(new Error("first")));
    const next = exclusive(file, () => Promise.resolve("second"));
    await expect(failing).rejects.toThrow("first");
    await expect(next).resolves.toBe("second");
  });
});

describe("the repo's results file", () => {
  it("parses on every line, and holds each event id once", async () => {
    // A missing file reads as empty, so this passes before the first sync.
    const { resultsFile } = loadConfig({ env: {} }).paths;
    const ids = (await readLocalEvents(resultsFile)).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
