import { manifestSchema, type Manifest } from "@joes-learning-app/schema";
import { chromium, type Browser } from "playwright";
import { afterEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { bridgeClientScript } from "../bridge-client";
import { NO_DNS, runHeadless } from "./headless";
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

  it("walks a second screen after the first", async () => {
    const html = item(
      `<div id="a"><button data-study-next id="n1">Next</button></div>
<div id="b" hidden><button data-study-next id="n2">Finish</button></div>`,
      `document.getElementById("n1").onclick = function () {
         document.getElementById("a").hidden = true;
         document.getElementById("b").hidden = false;
       };
       document.getElementById("n2").onclick = function () { study.done(); };`,
    );
    expect(await run(html)).toEqual([]);
  });

  it("sends the item a start for the first slide in the day theme, as the app does", async () => {
    const html = item(
      `<button data-study-next hidden id="n">Finish</button>`,
      `study.onStart(function (s) {
         if (s.at === 1 && s.theme === "day") document.getElementById("n").hidden = false;
       });
       document.getElementById("n").onclick = function () { study.done(); };`,
    );
    expect(await run(html)).toEqual([]);
  });

  it("sends the start once the frame has loaded, so a handler that is added late gets it", async () => {
    const html = item(
      `<button data-study-next hidden id="n">Finish</button>`,
      `document.getElementById("n").onclick = function () { study.done(); };
       window.addEventListener("load", function () {
         setTimeout(function () {
           study.onStart(function (s) {
             if (s.at === 1 && s.theme === "day") document.getElementById("n").hidden = false;
           });
         }, 100);
       });`,
    );
    expect(await run(html)).toEqual([]);
  });

  it("waits for a button that is shown after a delay", async () => {
    const html = item(
      `<button data-study-next id="n" hidden>Finish</button>`,
      `setTimeout(function () { document.getElementById("n").hidden = false; }, 600);
       document.getElementById("n").onclick = function () { study.done(); };`,
    );
    expect(await run(html)).toEqual([]);
  });
});

describe("an item that never finishes", { timeout: TIMEOUT }, () => {
  it("refuses an item that never calls study.done(), after the click cap", async () => {
    const html = item(`<button data-study-next>Next</button>`);
    expect(messages(await run(html, { maxClicks: 4 }))).toEqual([
      "done: study.done() was not called after 4 clicks. The checker clicks only [data-study-choice] and [data-study-next]. Call study.done() when the last screen is finished.",
    ]);
  });

  it("refuses an item with no [data-study-next]", async () => {
    const html = item(`<p>No button here.</p>`);
    expect(messages(await run(html))).toEqual([
      "done: study.done() was not called, and the checker found nothing to click for 2 s. On each screen it clicks the first visible, enabled [data-study-choice], then the first visible, enabled [data-study-next]. Give each screen a [data-study-next] button, and call study.done() on the last one.",
    ]);
  });

  it("does not click a button that is hidden or disabled", async () => {
    const html = item(
      `<button data-study-next hidden onclick="study.done()">Hidden</button>
<button data-study-next disabled onclick="study.done()">Disabled</button>
<button data-study-next aria-disabled="true" onclick="study.done()">Aria</button>`,
    );
    const result = await run(html);
    expect(result.map((p) => p.check)).toEqual(["done"]);
  });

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

  it("refuses a message with a wrong field, and names the field", async () => {
    const html = press(`study.progress({ at: 6, of: 5 }); study.done();`);
    expect(messages(await run(html))).toEqual([
      'bridge: a message is malformed: {"bridge":1,"type":"progress","at":6,"of":5}. at: must not be greater than of. Call study.progress({ at, of }), study.answer({ q, choice, correct, firstTry }) or study.done(), and send nothing else.',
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

  it("refuses a message that cannot be written as JSON", async () => {
    const html = press(
      `var loop = {}; loop.self = loop; parent.postMessage(loop, "*"); study.done();`,
    );
    expect(messages(await run(html))).toEqual([
      "bridge: a message is malformed: it cannot be written as JSON. Call study.progress({ at, of }), study.answer({ q, choice, correct, firstTry }) or study.done(), and send nothing else.",
    ]);
  });

  it("ignores a message that did not come from the item's frame", async () => {
    // A frame inside the item posts "done" to the page on top. The checker must not count it.
    const html = item(
      `<iframe srcdoc="<script>top.postMessage({ bridge: 1, type: 'done' }, '*')</script>"></iframe>
<p>No button.</p>`,
    );
    const result = await run(html);
    expect(result.map((p) => p.check)).toEqual(["done"]);
  });
});

describe("what an item does while it runs", { timeout: TIMEOUT }, () => {
  it("blocks and reports a request to an outside URL", async () => {
    const html = item(
      `<button data-study-next id="n" hidden onclick="study.done()">Go</button>`,
      `fetch("https://example.com/data.json")
         .catch(function () {})
         .then(function () { document.getElementById("n").hidden = false; });`,
    );
    expect(messages(await run(html))).toEqual([
      "runtime: the item asked for https://example.com/data.json while it ran. An item must work offline and from one file, so remove the request.",
    ]);
  });

  it("blocks and reports an outside image that a script builds", async () => {
    const html = item(
      `<button data-study-next id="n" hidden onclick="study.done()">Go</button>`,
      `var img = new Image();
       img.onload = img.onerror = function () { document.getElementById("n").hidden = false; };
       img.src = "https://" + "images.example.org/a.png";`,
    );
    const result = messages(await run(html));
    expect(result).toHaveLength(1);
    expect(result[0]).toContain("https://images.example.org/a.png");
  });

  it("blocks and reports an outside web socket", async () => {
    const html = item(
      `<button data-study-next id="n" hidden onclick="study.done()">Go</button>`,
      `var ws = new WebSocket("wss://socket.example.net/live");
       ws.onclose = ws.onerror = function () { document.getElementById("n").hidden = false; };`,
    );
    const result = messages(await run(html));
    expect(result).toHaveLength(1);
    expect(result[0]).toContain("wss://socket.example.net/live");
  });

  it("allows a data: and a blob: URL", async () => {
    const html = item(
      `<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<button data-study-next id="n" hidden onclick="study.done()">Go</button>`,
      `var url = URL.createObjectURL(new Blob(["x"], { type: "text/plain" }));
       fetch(url).then(function (r) { return r.text(); }).then(function () {
         document.getElementById("n").hidden = false;
       });`,
    );
    expect(await run(html)).toEqual([]);
  });

  it("reports an uncaught error", async () => {
    const html = item(
      `<button data-study-next id="n" hidden onclick="study.done()">Go</button>`,
      `setTimeout(function () { throw new Error("boom in the item"); }, 0);
       setTimeout(function () { document.getElementById("n").hidden = false; }, 400);`,
    );
    const result = messages(await run(html));
    expect(result).toHaveLength(1);
    expect(result[0]).toMatch(
      /^runtime: the item threw an uncaught error: .*boom in the item.* Fix it, then check again\.$/,
    );
  });

  it("reports an unhandled promise rejection", async () => {
    const html = item(
      `<button data-study-next id="n" hidden onclick="study.done()">Go</button>`,
      `Promise.reject(new Error("rejected in the item"));
       setTimeout(function () { document.getElementById("n").hidden = false; }, 400);`,
    );
    const result = messages(await run(html));
    expect(result).toHaveLength(1);
    expect(result[0]).toContain("rejected in the item");
  });

  it("reports an error that is thrown by the click that calls done", async () => {
    const html = item(
      `<button data-study-next onclick="study.done(); throw new Error('after done');">Go</button>`,
    );
    const result = messages(await run(html));
    expect(result).toHaveLength(1);
    expect(result[0]).toContain("after done");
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

  it("starts Chromium so that no host name resolves", async () => {
    const launch = vi.spyOn(chromium, "launch");
    expect(await run(item(FINISH))).toEqual([]);
    expect(NO_DNS).toBe("--host-resolver-rules=MAP * ~NOTFOUND");
    expect(launch).toHaveBeenCalledWith(
      expect.objectContaining({ headless: true, args: [NO_DNS] }),
    );
  });

  it("closes the browser after a run that passes", async () => {
    const launch = vi.spyOn(chromium, "launch");
    expect(await run(item(FINISH))).toEqual([]);
    expect((await launched(launch)).isConnected()).toBe(false);
  });

  it("closes the browser after a run that is refused", async () => {
    const launch = vi.spyOn(chromium, "launch");
    expect((await run(item("<p>none</p>"))).length).toBeGreaterThan(0);
    expect((await launched(launch)).isConnected()).toBe(false);
  });

  it("closes the browser when the run itself fails", async () => {
    const launch = vi.spyOn(chromium, "launch");
    // A manifest that makes the run throw: its questions are read as a list.
    const broken = { ...manifest, questions: 7 } as unknown as Manifest;
    const html = item(
      FINISH,
      `study.answer({ q: "obs-3", choice: 0, correct: true, firstTry: true });`,
    );
    const result = await runHeadless(html, broken, { timeoutMs: 20_000 });
    expect(result.length).toBeGreaterThan(0);
    expect((await launched(launch)).isConnected()).toBe(false);
  });
});
