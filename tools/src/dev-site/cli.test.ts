import { describe, expect, it, vi } from "vitest";
import { cli } from "./cli";
import type { LaunchOptions } from "./launch";

/** A launcher that writes down how it was called, and a server that writes down its urls. */
function pretend(fail?: Error) {
  const started: LaunchOptions[] = [];
  let urlsPrinted = 0;
  const out: string[] = [];
  const err: string[] = [];
  const go = (...argv: string[]) =>
    cli(argv, {
      say: (line) => out.push(line),
      complain: (line) => err.push(line),
      start: (options) => {
        started.push(options);
        if (fail !== undefined) {
          return Promise.reject(fail);
        }
        return Promise.resolve({
          printUrls: () => {
            urlsPrinted += 1;
          },
        });
      },
    });
  return { go, started, out, err, urlsPrinted: () => urlsPrinted };
}

describe("cli: npm run dev", () => {
  it("starts the dev site with its defaults, shows where it is, and exits 0", async () => {
    const c = pretend();
    expect(await c.go()).toBe(0);
    expect(c.started).toHaveLength(1);
    expect(c.started[0]?.host).toBeUndefined();
    expect(c.started[0]?.port).toBeUndefined();
    expect(c.urlsPrinted()).toBe(1);
    expect(c.err).toEqual([]);
  });

  it("hands its terminal to the launcher, so that the lines of the seed show", async () => {
    const c = pretend();
    await c.go();
    c.started[0]?.log?.("serving 5 items from content/");
    expect(c.out).toEqual(["dev site: serving 5 items from content/"]);
  });

  it.each([
    ["a host", ["--host", "0.0.0.0"]],
    ["a port", ["--port", "8080"]],
    ["a word", ["now"]],
  ])(
    "refuses %s, says how it is used, exits 2 and starts nothing",
    async (_what, argv) => {
      const c = pretend();
      expect(await c.go(...argv)).toBe(2);
      expect(c.started).toEqual([]);
      expect(c.err.join("\n")).toContain("Usage: npm run dev");
      expect(c.err.join("\n")).toContain("takes no options");
    },
  );

  it("says why it could not start, exits 1, and shows no address", async () => {
    const c = pretend(new Error("Port 5173 is already in use"));
    expect(await c.go()).toBe(1);
    expect(c.err).toEqual([
      "dev site: it could not start: Port 5173 is already in use",
    ]);
    expect(c.urlsPrinted()).toBe(0);
  });

  it("says why when the fault is not an Error, too", async () => {
    const c = pretend();
    const code = await cli([], {
      say: () => undefined,
      complain: (line) => c.err.push(line),
      start: vi.fn().mockRejectedValue("odd"),
    });
    expect(code).toBe(1);
    expect(c.err).toEqual(["dev site: it could not start: odd"]);
  });
});
