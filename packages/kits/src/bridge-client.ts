import { BRIDGE_VERSION } from "@joes-learning-app/schema";

/**
 * The script that an item embeds to talk to the app. It is one inline `<script>`, so the item
 * stays one file. It defines `window.study` with four calls:
 *
 * - `study.progress({ at, of })`: the learner is at step `at` of `of`;
 * - `study.answer({ q, choice, correct, firstTry })`: the learner answered question `q`;
 * - `study.done()`: the item is finished;
 * - `study.onStart(fn)`: the app tells the item where to open. `fn({ at, theme })` runs for the
 *   `start` message of the app (`at` is the step to show, `theme` is `"day"` or `"night"`).
 *
 * Each of the first three posts `{ bridge, type, ...fields }` to `window.parent`. The frame has
 * an opaque origin (it is `sandbox="allow-scripts"` and loads from a `blob:` URL), so the target
 * origin is `"*"`. The messages hold no secret. The script copies only the named fields, so a
 * stray field cannot make the schema refuse a message. It does not check the values: the app and
 * the checker do, with the schema in `packages/schema`.
 *
 * `study.onStart` takes a `start` message only from `window.parent`, and only when it has
 * exactly the fields of the schema (`startMessageSchema`): a known `bridge`, `type: "start"`, a
 * whole `at` of 1 or more and a `theme` of `"day"` or `"night"`. Anything else is ignored. The
 * script keeps the last start it took and hands it to a handler that is registered later, so an
 * item that registers its handler after the message arrived still gets it. A page that is not in
 * a frame (`window.parent === window`) has no app: its handler gets `{ at: 1, theme: "day" }`
 * at once, so the item can be opened and read on its own.
 */
export function bridgeClientScript(): string {
  return `<script>
(function () {
  var VERSION = ${String(BRIDGE_VERSION)};
  var STANDALONE = { at: 1, theme: "day" };
  var handlers = [];
  var last = null;
  function send(type, fields) {
    var message = { bridge: VERSION, type: type };
    Object.keys(fields).forEach(function (key) {
      message[key] = fields[key];
    });
    window.parent.postMessage(message, "*");
  }
  function isStart(data) {
    if (data === null || typeof data !== "object" || Array.isArray(data)) return false;
    var keys = Object.keys(data);
    if (keys.length !== 4) return false;
    return (
      data.bridge === VERSION &&
      data.type === "start" &&
      Number.isInteger(data.at) &&
      data.at >= 1 &&
      (data.theme === "day" || data.theme === "night") &&
      keys.indexOf("bridge") >= 0 &&
      keys.indexOf("type") >= 0 &&
      keys.indexOf("at") >= 0 &&
      keys.indexOf("theme") >= 0
    );
  }
  function copyOf(start) {
    return { at: start.at, theme: start.theme };
  }
  if (window.parent !== window) {
    window.addEventListener("message", function (event) {
      if (event.source !== window.parent || !isStart(event.data)) return;
      last = copyOf(event.data);
      handlers.slice().forEach(function (handler) {
        handler(copyOf(last));
      });
    });
  }
  window.study = Object.freeze({
    progress: function (p) {
      send("progress", { at: p.at, of: p.of });
    },
    answer: function (a) {
      send("answer", { q: a.q, choice: a.choice, correct: a.correct, firstTry: a.firstTry });
    },
    done: function () {
      send("done", {});
    },
    onStart: function (handler) {
      if (typeof handler !== "function") {
        throw new TypeError("study.onStart needs a function");
      }
      handlers.push(handler);
      if (window.parent === window) {
        handler(copyOf(STANDALONE));
      } else if (last !== null) {
        handler(copyOf(last));
      }
    }
  });
})();
</script>`;
}
