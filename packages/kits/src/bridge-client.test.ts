import vm from "node:vm";
import {
  BRIDGE_VERSION,
  answerMessageSchema,
  bridgeMessageSchema,
  doneMessageSchema,
  progressMessageSchema,
  startMessageSchema,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { bridgeClientScript } from "./bridge-client";
import { scanHtml } from "./check/html-scan";

interface Start {
  at: number;
  theme: string;
}

interface Study {
  progress(p: { at: number; of: number }): void;
  answer(a: {
    q: string;
    choice: number;
    correct: boolean;
    firstTry: boolean;
  }): void;
  done(): void;
  onStart(handler: (start: Start) => void): void;
}

interface Posted {
  message: unknown;
  targetOrigin: unknown;
}

interface FakeWindow {
  parent: unknown;
  postMessage: (message: unknown, targetOrigin: unknown) => void;
  addEventListener: (type: string, listener: (event: unknown) => void) => void;
  study?: Study;
}

/** The code inside the one `<script>` element that `bridgeClientScript()` returns. */
function scriptBody(html: string): string {
  const match = /^<script>([\s\S]*)<\/script>$/.exec(html);
  if (match?.[1] === undefined) throw new Error("not one inline script");
  return match[1];
}

/**
 * Runs the script in a fresh context whose `window` is fake. `fail` makes postMessage throw.
 * `top` makes the window its own parent, as a page that is not in a frame is. `deliver` hands
 * a message event to the listeners the script registered, with the source the test names.
 */
function load(fail?: Error, top = false) {
  const posted: Posted[] = [];
  const listeners: ((event: unknown) => void)[] = [];
  const postMessage = (message: unknown, targetOrigin: unknown) => {
    if (fail) throw fail;
    // A real postMessage copies the message, so take the copy the same way.
    posted.push({
      message: JSON.parse(JSON.stringify(message)),
      targetOrigin,
    });
  };
  const window: FakeWindow = {
    parent: undefined,
    postMessage,
    addEventListener(type, listener) {
      if (type === "message") listeners.push(listener);
    },
  };
  window.parent = top ? window : { postMessage };
  const other = { postMessage };
  const deliver = (data: unknown, ...from: [source?: unknown]) => {
    const source = from.length > 0 ? from[0] : window.parent;
    for (const listener of listeners) listener({ data, source });
  };
  vm.runInContext(
    scriptBody(bridgeClientScript()),
    vm.createContext({ window }),
  );
  return { posted, window, deliver, other };
}

function study(window: FakeWindow): Study {
  if (window.study === undefined) throw new Error("window.study is not set");
  return window.study;
}

describe("bridgeClientScript", () => {
  it("returns one inline script, with no file or outside URL", () => {
    const html = bridgeClientScript();
    expect(html.startsWith("<script>")).toBe(true);
    expect(html.endsWith("</script>")).toBe(true);
    expect(html.indexOf("</script>")).toBe(html.length - "</script>".length);
    expect(html).not.toContain("src=");
    expect(scanHtml(html, "bridge.html")).toEqual([]);
  });

  it("is the same text on every call", () => {
    expect(bridgeClientScript()).toBe(bridgeClientScript());
  });

  it("defines window.study with progress, answer, done and onStart", () => {
    const { window } = load();
    expect(Object.keys(study(window)).sort()).toEqual([
      "answer",
      "done",
      "onStart",
      "progress",
    ]);
  });

  it("posts a progress message that the schema accepts", () => {
    const { posted, window } = load();
    study(window).progress({ at: 2, of: 5 });
    expect(posted).toHaveLength(1);
    expect(progressMessageSchema.parse(posted[0]?.message)).toEqual({
      bridge: BRIDGE_VERSION,
      type: "progress",
      at: 2,
      of: 5,
    });
  });

  it("posts an answer message that the schema accepts", () => {
    const { posted, window } = load();
    study(window).answer({
      q: "obs-3",
      choice: 1,
      correct: false,
      firstTry: true,
    });
    expect(answerMessageSchema.parse(posted[0]?.message)).toEqual({
      bridge: BRIDGE_VERSION,
      type: "answer",
      q: "obs-3",
      choice: 1,
      correct: false,
      firstTry: true,
    });
  });

  it("posts a done message that the schema accepts", () => {
    const { posted, window } = load();
    study(window).done();
    expect(doneMessageSchema.parse(posted[0]?.message)).toEqual({
      bridge: BRIDGE_VERSION,
      type: "done",
    });
  });

  it("posts every message to any origin, because the frame has an opaque origin", () => {
    const { posted, window } = load();
    study(window).progress({ at: 1, of: 1 });
    study(window).done();
    expect(posted.map((p) => p.targetOrigin)).toEqual(["*", "*"]);
  });

  it("posts the messages in call order", () => {
    const { posted, window } = load();
    const s = study(window);
    s.progress({ at: 1, of: 2 });
    s.progress({ at: 2, of: 2 });
    s.done();
    expect(
      posted.map((p) => bridgeMessageSchema.parse(p.message).type),
    ).toEqual(["progress", "progress", "done"]);
  });

  it("sends only the fields of the message, so a stray field cannot spoil it", () => {
    const { posted, window } = load();
    const stray = { at: 1, of: 3, extra: "x", type: "done", bridge: 99 };
    study(window).progress(stray);
    expect(progressMessageSchema.parse(posted[0]?.message)).toEqual({
      bridge: BRIDGE_VERSION,
      type: "progress",
      at: 1,
      of: 3,
    });
  });

  it("does not hide a bad value: the schema refuses it, and the checker reports it", () => {
    const { posted, window } = load();
    study(window).progress({ at: 6, of: 5 });
    expect(bridgeMessageSchema.safeParse(posted[0]?.message).success).toBe(
      false,
    );
  });

  it("throws, as any script error does, when it is called with nothing", () => {
    const { window } = load();
    const s = study(window) as unknown as { progress(p?: unknown): void };
    expect(() => {
      s.progress();
    }).toThrow(/undefined/); // a TypeError from the other realm, so match its text
  });

  it("does not hide a failed postMessage", () => {
    const { window } = load(new Error("frame is gone"));
    expect(() => {
      study(window).done();
    }).toThrow("frame is gone");
  });

  it("cannot be replaced by an item script that assigns to window.study.done", () => {
    const { posted, window } = load();
    const s = study(window);
    expect(Object.isFrozen(s)).toBe(true);
    expect(() => {
      s.done = () => undefined;
    }).toThrow(TypeError);
    s.done();
    expect(posted).toHaveLength(1);
  });
});

const start = { bridge: BRIDGE_VERSION, type: "start", at: 3, theme: "night" };

describe("study.onStart", () => {
  it("hands a start that comes from the parent to the handler, as {at, theme}", () => {
    const { window, deliver } = load();
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    expect(got).toEqual([]);
    deliver(start);
    expect(got).toEqual([{ at: 3, theme: "night" }]);
  });

  it("hands every start to every handler, in the order they were registered", () => {
    const { window, deliver } = load();
    const calls: string[] = [];
    study(window).onStart((s) => calls.push(`a${String(s.at)}`));
    study(window).onStart((s) => calls.push(`b${String(s.at)}`));
    deliver({ ...start, at: 1 });
    deliver({ ...start, at: 2 });
    expect(calls).toEqual(["a1", "b1", "a2", "b2"]);
  });

  it("ignores a start that comes from any other source", () => {
    const { window, deliver, other } = load();
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    deliver(start, other.postMessage);
    deliver(start, other);
    deliver(start, null);
    deliver(start, undefined);
    expect(got).toEqual([]);
  });

  it("does not keep a start that came from another source", () => {
    const { window, deliver, other } = load();
    deliver(start, other);
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    expect(got).toEqual([]);
  });

  it.each([
    ["no at", { ...start, at: undefined }],
    ["at 0", { ...start, at: 0 }],
    ["a negative at", { ...start, at: -2 }],
    ["a fractional at", { ...start, at: 1.5 }],
    ["at as a string", { ...start, at: "3" }],
    ["at that is not a number", { ...start, at: Number.NaN }],
    ["an unknown theme", { ...start, theme: "dark" }],
    ["no theme", { ...start, theme: undefined }],
    ["a theme that is not text", { ...start, theme: 1 }],
    ["an unknown bridge version", { ...start, bridge: 2 }],
    ["no bridge version", { ...start, bridge: undefined }],
    ["another type", { ...start, type: "progress" }],
    ["no type", { ...start, type: undefined }],
    ["an extra key", { ...start, extra: 1 }],
    ["null", null],
    ["a string", "start"],
    ["a number", 3],
    ["an array", [start]],
  ])("ignores a start with %s", (_name, data) => {
    const { window, deliver } = load();
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    deliver(data);
    expect(got).toEqual([]);
  });

  it("gives a handler that is registered later the last start that was accepted", () => {
    const { window, deliver } = load();
    deliver({ ...start, at: 2 });
    deliver({ ...start, at: 5, theme: "day" });
    deliver({ ...start, at: 0 });
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    expect(got).toEqual([{ at: 5, theme: "day" }]);
  });

  it("gives nothing to a handler that is registered before any start arrived", () => {
    const { window } = load();
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    expect(got).toEqual([]);
  });

  it("hands a copy of only at and theme, so a handler cannot change what a later one gets", () => {
    const { window, deliver } = load();
    deliver(start);
    study(window).onStart((s) => {
      expect(Object.keys(s).sort()).toEqual(["at", "theme"]);
      s.at = 99;
    });
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    expect(got).toEqual([{ at: 3, theme: "night" }]);
  });

  it("agrees with the schema about what a start is", () => {
    const { window, deliver } = load();
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    const inputs: unknown[] = [
      start,
      { ...start, at: 0 },
      { ...start, theme: "dark" },
      { ...start, extra: true },
      { ...start, bridge: 2 },
      { ...start, at: 1, theme: "day" },
    ];
    for (const input of inputs) {
      const before = got.length;
      deliver(input);
      expect(got.length - before === 1).toBe(
        startMessageSchema.safeParse(input).success,
      );
    }
  });

  it("at top level (no parent frame) hands {at: 1, theme: day} at once, to every handler", () => {
    const { window } = load(undefined, true);
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    study(window).onStart((s) => got.push(s));
    expect(got).toEqual([
      { at: 1, theme: "day" },
      { at: 1, theme: "day" },
    ]);
  });

  it("at top level ignores a start from the window itself", () => {
    const { window, deliver } = load(undefined, true);
    const got: Start[] = [];
    study(window).onStart((s) => got.push(s));
    got.length = 0;
    deliver(start);
    expect(got).toEqual([]);
  });

  it("refuses a handler that is not a function", () => {
    const { window } = load();
    const s = study(window) as unknown as { onStart(h?: unknown): void };
    expect(() => {
      s.onStart();
    }).toThrow(/function/);
    expect(() => {
      s.onStart("start");
    }).toThrow(/function/);
  });

  it("posts nothing by itself", () => {
    const { window, posted, deliver } = load();
    study(window).onStart(() => undefined);
    deliver(start);
    expect(posted).toEqual([]);
  });
});
