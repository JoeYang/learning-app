import { afterEach, vi } from "vitest";
import { refuse, takeViolations } from "./src/testing/guard";

// No test of the deploy tools may start a process or reach the network: the tools run
// `aws` and `terraform`, and a slip would touch a real account. Every function of
// node:child_process, and fetch, refuses to run here. The code under test is given
// fakes instead.
//
// Not covered: esbuild, which a test of the Lambda's packaging uses on purpose. It is a
// node_modules package that Node loads by itself, and it starts only its own bundler.
//
// One exception, made by hand: `makeFifo` (src/testing/fifo.ts) takes the real `execFile` to
// run `mkfifo`, for the tests of the dev site that a named pipe is never read.

vi.mock("node:child_process", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:child_process")>();
  const guarded: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(real)) {
    guarded[name] =
      typeof value === "function" ? refuse(`child_process.${name}`) : value;
  }
  return { ...guarded, default: guarded };
});

globalThis.fetch = refuse("fetch");

afterEach(() => {
  const noted = takeViolations();
  if (noted.length > 0) {
    throw new Error(`a real call was made in a test:\n${noted.join("\n")}`);
  }
});
