import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { silentMp3 } from "../templates/silent-mp3";
import {
  EDGE_TTS_VERSION,
  EdgeTtsError,
  edgeTtsSpeaker,
  type Run,
  type RunResult,
} from "./edge-tts";

const ok: RunResult = { code: 0, timedOut: false, stderr: "" };
const failed: RunResult = { code: 1, timedOut: false, stderr: "boom" };
const slow: RunResult = { code: 1, timedOut: true, stderr: "" };
const instant = () => Promise.resolve();
const missing = () =>
  Promise.reject(Object.assign(new Error("spawn uvx"), { code: "ENOENT" }));

/** The value that follows a flag in the arguments. */
function after(args: readonly string[], flag: string): string {
  const at = args.indexOf(flag);
  const value = args[at + 1];
  if (at < 0 || value === undefined) throw new Error(`no ${flag}`);
  return value;
}

const edgeFolders = async () =>
  (await readdir(tmpdir())).filter((name) => name.startsWith("edge-tts-"));

/** A fake run: writes the MP3 where `--write-media` says, unless `behave` answers a failure. */
function fake(behave?: (n: number) => RunResult) {
  const calls: { file: string; args: readonly string[]; timeoutMs: number }[] =
    [];
  const seen: { text: string; mode: number }[] = [];
  const run: Run = async (file, args, { timeoutMs }) => {
    calls.push({ file, args, timeoutMs });
    const textFile = after(args, "--file");
    seen.push({
      text: await readFile(textFile, "utf8"),
      mode: (await stat(textFile)).mode & 0o777,
    });
    const result = behave?.(calls.length) ?? ok;
    if (result.code === 0 && !result.timedOut) {
      await writeFile(after(args, "--write-media"), silentMp3(1));
    }
    return result;
  };
  return { run, calls, seen };
}

describe("edgeTtsSpeaker", () => {
  it("runs uvx with the pinned edge-tts and the voice, and answers the MP3", async () => {
    const f = fake();
    const bytes = await edgeTtsSpeaker({ run: f.run, sleep: instant }).speak(
      "Hello there.",
      "en-GB-RyanNeural",
    );
    expect(bytes.length).toBeGreaterThan(100);
    const [call] = f.calls;
    expect(call?.file).toBe("uvx");
    expect(call?.args.slice(0, 3)).toEqual([
      "--from",
      `edge-tts==${EDGE_TTS_VERSION}`,
      "edge-tts",
    ]);
    expect(after(call?.args ?? [], "--voice")).toBe("en-GB-RyanNeural");
  });

  it("pins an exact version", () => {
    expect(EDGE_TTS_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("refuses a voice that is not in the list before anything runs", async () => {
    const f = fake();
    await expect(
      edgeTtsSpeaker({ run: f.run, sleep: instant }).speak("Hi.", "Olivia"),
    ).rejects.toThrow(
      /"Olivia" is not one of en-GB-RyanNeural, en-GB-ThomasNeural/,
    );
    expect(f.calls).toHaveLength(0);
  });

  it("never puts the text on the command line, and keeps it in a 0600 file", async () => {
    const f = fake();
    const text = "Secret narration; then more words && and a `tick`.";
    await edgeTtsSpeaker({ run: f.run, sleep: instant }).speak(
      text,
      "en-GB-ThomasNeural",
    );
    for (const arg of f.calls[0]?.args ?? []) {
      expect(arg).not.toContain("Secret");
    }
    expect(f.seen[0]).toEqual({ text, mode: 0o600 });
  });

  it("gives each run 60 seconds by default, and the option otherwise", async () => {
    const a = fake();
    await edgeTtsSpeaker({ run: a.run }).speak("Hi.", "en-GB-RyanNeural");
    expect(a.calls[0]?.timeoutMs).toBe(60_000);
    const b = fake();
    await edgeTtsSpeaker({ run: b.run, timeoutMs: 5 }).speak(
      "Hi.",
      "en-GB-RyanNeural",
    );
    expect(b.calls[0]?.timeoutMs).toBe(5);
  });

  it("tries a failed run again, with a longer wait each time, and then succeeds", async () => {
    const f = fake((n) => (n < 3 ? failed : ok));
    const waits: number[] = [];
    await edgeTtsSpeaker({
      run: f.run,
      sleep: (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
    }).speak("Hi.", "en-GB-RyanNeural");
    expect(f.calls).toHaveLength(3);
    expect(waits).toEqual([1000, 2000]);
  });

  it("names the failure after 3 tries", async () => {
    const f = fake(() => ({ code: 7, timedOut: false, stderr: "no route" }));
    await expect(
      edgeTtsSpeaker({ run: f.run, sleep: instant }).speak(
        "Hi.",
        "en-GB-RyanNeural",
      ),
    ).rejects.toThrow(/failed 3 times.*exited with code 7: no route/);
    expect(f.calls).toHaveLength(3);
  });

  it("tries a slow run 3 times and names the timeout", async () => {
    const f = fake(() => slow);
    await expect(
      edgeTtsSpeaker({ run: f.run, sleep: instant, timeoutMs: 2000 }).speak(
        "Hi.",
        "en-GB-RyanNeural",
      ),
    ).rejects.toThrow(
      /failed 3 times.*took more than 2 seconds and was stopped/,
    );
    expect(f.calls).toHaveLength(3);
  });

  it("stops at once when uvx is missing, and says how to install uv", async () => {
    let calls = 0;
    const run: Run = () => {
      calls += 1;
      return missing();
    };
    const error = await edgeTtsSpeaker({ run, sleep: instant })
      .speak("Hi.", "en-GB-RyanNeural")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EdgeTtsError);
    expect((error as EdgeTtsError).missingUvx).toBe(true);
    expect((error as EdgeTtsError).message).toMatch(/Install uv/);
    expect(calls).toBe(1);
  });

  it("refuses output that is not MP3, and output that is missing", async () => {
    const run: Run = async (_file, args) => {
      await writeFile(after(args, "--write-media"), "<html>not sound</html>");
      return ok;
    };
    await expect(
      edgeTtsSpeaker({ run, sleep: instant }).speak("Hi.", "en-GB-RyanNeural"),
    ).rejects.toThrow(/not MP3 sound/);
    await expect(
      edgeTtsSpeaker({ run: () => Promise.resolve(ok), sleep: instant }).speak(
        "Hi.",
        "en-GB-RyanNeural",
      ),
    ).rejects.toThrow(/wrote no sound file/);
  });

  it("leaves no temp folder after a success or after any failure", async () => {
    const before = await edgeFolders();
    const runs: Run[] = [
      fake().run,
      fake(() => failed).run,
      fake(() => slow).run,
      missing,
      () => Promise.resolve(ok),
    ];
    for (const run of runs) {
      await edgeTtsSpeaker({ run, sleep: instant })
        .speak("Hi.", "en-GB-RyanNeural")
        .catch(() => undefined);
    }
    expect(await edgeFolders()).toEqual(before);
  });
});
