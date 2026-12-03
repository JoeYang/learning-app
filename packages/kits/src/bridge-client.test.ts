import vm from "node:vm";
import {
  BRIDGE_VERSION,
  answerMessageSchema,
  bridgeMessageSchema,
  doneMessageSchema,
  progressMessageSchema,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { bridgeClientScript } from "./bridge-client";
import { scanHtml } from "./check/html-scan";

interface Study {
  progress(p: { at: number; of: number }): void;
  answer(a: {
    q: string;
    choice: number;
    correct: boolean;
    firstTry: boolean;
  }): void;
  done(): void;
}

interface Posted {
  message: unknown;
  targetOrigin: unknown;
}

interface FakeWindow {
  parent: { postMessage: (message: unknown, targetOrigin: unknown) => void };
  study?: Study;
}

/** The code inside the one `<script>` element that `bridgeClientScript()` returns. */
function scriptBody(html: string): string {
  const match = /^<script>([\s\S]*)<\/script>$/.exec(html);
  if (match?.[1] === undefined) throw new Error("not one inline script");
  return match[1];
}

/** Runs the script in a fresh context whose `window` is fake. `fail` makes postMessage throw. */
function load(fail?: Error) {
  const posted: Posted[] = [];
  const window: FakeWindow = {
    parent: {
      postMessage(message, targetOrigin) {
        if (fail) throw fail;
        // A real postMessage copies the message, so take the copy the same way.
        posted.push({
          message: JSON.parse(JSON.stringify(message)),
          targetOrigin,
        });
      },
    },
  };
  vm.runInContext(
    scriptBody(bridgeClientScript()),
    vm.createContext({ window }),
  );
  return { posted, window };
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

  it("defines window.study with progress, answer and done", () => {
    const { window } = load();
    expect(Object.keys(study(window)).sort()).toEqual([
      "answer",
      "done",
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
