import { manifestSchema, type Manifest } from "@joes-learning-app/schema";
import { chromium, type Browser } from "playwright";
import { afterEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { bridgeClientScript } from "../bridge-client";
import { runHeadless } from "./headless";
import type { CheckProblem } from "./types";

/** Starting Chromium takes a moment, and some tests wait for a cap to fire. */
const TIMEOUT = 60_000;

const fields = {
  id: "test-item",
  version: 1,
  title: "A test item",
  track: "Tests",
  kind: "html",
  entry: "index.html",
  minutes: 1,
};

const manifest: Manifest = manifestSchema.parse({
  ...fields,
  questions: [
    {
      id: "obs-3",
      prompt: "Who is told?",
      options: ["The observers", "The subject"],
      answer: 0,
      why: "The subject tells every observer.",
    },
    {
      id: "obs-4",
      prompt: "Who tells?",
      options: ["The observers", "The subject"],
      answer: 1,
      why: "The subject holds the list.",
    },
  ],
});

/** The browser that a spy on `chromium.launch` saw start. */
async function launched(
  launch: MockInstance<typeof chromium.launch>,
): Promise<Browser> {
  const result = launch.mock.results[0];
  if (result?.type !== "return") throw new Error("launch was not called");
  return result.value;
}

/** An item page: the bridge script, then `body`, then `script`. */
function item(body: string, script = ""): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>t</title></head><body>
${body}
${bridgeClientScript()}
<script>${script}</script></body></html>`;
}

const FINISH = `<button data-study-next onclick="study.done()">Finish</button>`;

/** Runs the item with caps small enough for a test, and returns the messages with their checks. */
async function run(
  html: string,
  options: Parameters<typeof runHeadless>[2] = {},
): Promise<CheckProblem[]> {
  return runHeadless(html, manifest, { timeoutMs: 20_000, ...options });
}

const messages = (problems: CheckProblem[]) =>
  problems.map((p) => `${p.check}: ${p.message}`);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("an item that passes", { timeout: TIMEOUT }, () => {
  it("finishes a minimal item with one button", async () => {
    expect(await run(item(FINISH))).toEqual([]);
  });

  it("answers a question of the manifest, with progress, and finishes", async () => {
    const html = item(
      `<button data-study-choice id="c0">A</button><button data-study-choice id="c1">B</button>
<button data-study-next id="n">Next</button>`,
      `document.getElementById("c0").onclick = function () {
         study.progress({ at: 1, of: 2 });
         study.answer({ q: "obs-3", choice: 0, correct: true, firstTry: true });
       };
       document.getElementById("n").onclick = function () { study.done(); };`,
    );
    expect(await run(html)).toEqual([]);
  });

  it("clicks the first choice once, then next, on each screen", async () => {
    // The item finishes only if the first choice was clicked once and no other choice was.
    const html = item(
      `<button data-study-choice id="c0">A</button><button data-study-choice id="c1">B</button>
<button data-study-next id="n" disabled>Next</button>`,
      `var clicks = [];
       function pick(i) { return function () {
         clicks.push(i);
         document.getElementById("n").disabled = false;
       }; }
       document.getElementById("c0").onclick = pick(0);
       document.getElementById("c1").onclick = pick(1);
       document.getElementById("n").onclick = function () {
         if (clicks.join() === "0") study.done();
       };`,
    );
    expect(await run(html)).toEqual([]);
  });
});

describe("an item that never finishes", { timeout: TIMEOUT }, () => {
  it("stops an item that loops forever when the time cap fires, and closes the browser", async () => {
    const launch = vi.spyOn(chromium, "launch");
    const started = Date.now();
    const result = await run(item(FINISH, `while (true) {}`), {
      timeoutMs: 1500,
    });
    expect(messages(result)).toEqual([
      "done: study.done() was not called within 1.5 s. The item may be stuck in a loop, or it may need more time than the checker gives.",
    ]);
    expect(Date.now() - started).toBeLessThan(15_000);
    expect((await launched(launch)).isConnected()).toBe(false);
  });
});

describe("the messages an item sends", { timeout: TIMEOUT }, () => {
  const press = (code: string) =>
    item(
      `<button data-study-next id="n">Go</button>`,
      `document.getElementById("n").onclick = function () { ${code} };`,
    );

  it("refuses an unknown bridge version, and names the known ones", async () => {
    const html = press(`parent.postMessage({ bridge: 2, type: "done" }, "*");`);
    expect(messages(await run(html))).toEqual([
      'bridge: a "done" message has bridge version 2. The known versions are 1. Embed the bridge script from a template (npm run new-item) and do not write the message by hand.',
    ]);
  });

  it("refuses an answer for a question that is not in the manifest", async () => {
    const html = press(
      `study.answer({ q: "nope", choice: 0, correct: true, firstTry: true }); study.done();`,
    );
    expect(messages(await run(html))).toEqual([
      'bridge: study.answer was called for "nope", which is not a question in manifest.json. Its questions are: obs-3, obs-4.',
    ]);
  });

  it("ignores a message that did not come from the item's frame", async () => {
    // A frame inside the item posts "done" to the page on top. The checker must not count it.
    const html = item(
      `<iframe srcdoc="<script>top.postMessage({ bridge: 1, type: 'done' }, '*')</script>"></iframe>
<p>No button.</p>`,
    );
    const result = await run(html, { timeoutMs: 3000 });
    expect(result.map((p) => p.check)).toEqual(["done"]);
  });
});

describe("the browser", { timeout: TIMEOUT }, () => {
  it("says to install Chromium when it will not start", async () => {
    const result = await run(item(FINISH), {
      executablePath: "/nonexistent/chromium",
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.check).toBe("browser");
    expect(result[0]?.message).toMatch(
      /^Chromium would not start: .+\. Run "npx playwright install chromium", then check again\.$/,
    );
    expect(result[0]?.message).not.toContain("\n");
  });

  it("closes the browser after a run that passes", async () => {
    const launch = vi.spyOn(chromium, "launch");
    expect(await run(item(FINISH))).toEqual([]);
    expect((await launched(launch)).isConnected()).toBe(false);
  });
});
