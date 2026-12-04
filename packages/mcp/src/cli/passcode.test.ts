import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { readPasscode, type InputStream } from "./passcode";

/** A stream that looks like stdin: a pipe, or a terminal when `tty` is true. */
function stdin(tty: boolean) {
  const stream = new PassThrough() as PassThrough & {
    isTTY?: boolean;
    setRawMode?: (mode: boolean) => void;
  };
  const rawModes: boolean[] = [];
  if (tty) {
    stream.isTTY = true;
    stream.setRawMode = (mode) => {
      rawModes.push(mode);
    };
  }
  return { stream: stream as unknown as InputStream, input: stream, rawModes };
}

/** What the prompt wrote. */
function prompt() {
  const written: string[] = [];
  return {
    write: (text: string) => {
      written.push(text);
    },
    written,
  };
}

describe("readPasscode from a pipe", () => {
  it("reads the first line", async () => {
    const { stream, input } = stdin(false);
    const asked = readPasscode(stream, prompt());
    input.end("correct horse\nsecond line\n");
    expect(await asked).toBe("correct horse");
  });

  it("takes a line with no line feed, and drops a carriage return", async () => {
    const one = stdin(false);
    const first = readPasscode(one.stream, prompt());
    one.input.end("no line feed");
    expect(await first).toBe("no line feed");
    const two = stdin(false);
    const second = readPasscode(two.stream, prompt());
    two.input.end("with cr\r\n");
    expect(await second).toBe("with cr");
  });

  it("keeps spaces inside and at the ends of the line", async () => {
    const { stream, input } = stdin(false);
    const asked = readPasscode(stream, prompt());
    input.end(" a b \n");
    expect(await asked).toBe(" a b ");
  });

  it("is empty when the pipe has nothing", async () => {
    const { stream, input } = stdin(false);
    const asked = readPasscode(stream, prompt());
    input.end();
    expect(await asked).toBe("");
  });

  it("does not write a prompt: it is not a terminal", async () => {
    const out = prompt();
    const { stream, input } = stdin(false);
    const asked = readPasscode(stream, out);
    input.end("x\n");
    await asked;
    expect(out.written).toEqual([]);
  });

  it("refuses a line that is far too long, in place of reading it all", async () => {
    const { stream, input } = stdin(false);
    const asked = readPasscode(stream, prompt());
    input.end("x".repeat(100_000));
    await expect(asked).rejects.toThrow(/too long/);
  });
});

describe("readPasscode from a terminal", () => {
  it("prompts, reads the keys without echo until Enter, and puts the terminal back", async () => {
    const out = prompt();
    const { stream, input, rawModes } = stdin(true);
    const asked = readPasscode(stream, out);
    input.write("pass");
    input.write("word\r");
    expect(await asked).toBe("password");
    expect(rawModes).toEqual([true, false]);
    expect(out.written[0]).toContain("Passcode");
    // Nothing of the keys was written back.
    expect(out.written.join("")).not.toContain("pass");
  });

  it("lets Backspace delete the last character", async () => {
    const { stream, input } = stdin(true);
    const asked = readPasscode(stream, prompt());
    input.write("abcx\u007f\u007fd\n");
    expect(await asked).toBe("abd");
  });

  it("ignores an escape sequence, such as an arrow key", async () => {
    const { stream, input } = stdin(true);
    const asked = readPasscode(stream, prompt());
    input.write("a\u001b[Ab\n");
    expect(await asked).toBe("ab");
  });

  it("stops at Ctrl-C and puts the terminal back", async () => {
    const { stream, input, rawModes } = stdin(true);
    const asked = readPasscode(stream, prompt());
    input.write("ab\u0003");
    await expect(asked).rejects.toThrow(/cancelled/);
    expect(rawModes).toEqual([true, false]);
  });

  it("is empty at the end of the input, and puts the terminal back", async () => {
    const { stream, input, rawModes } = stdin(true);
    const asked = readPasscode(stream, prompt());
    input.end();
    expect(await asked).toBe("");
    expect(rawModes).toEqual([true, false]);
  });

  it("takes keys that come in one chunk with the Enter", async () => {
    const { stream, input } = stdin(true);
    const asked = readPasscode(stream, prompt());
    input.write("whole line\r");
    expect(await asked).toBe("whole line");
  });
});
