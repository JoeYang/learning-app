import { BRIDGE_VERSION } from "@joes-learning-app/schema";

/**
 * The script that an item embeds to talk to the app. It is one inline `<script>`, so the item
 * stays one file. It defines `window.study` with three calls:
 *
 * - `study.progress({ at, of })`: the learner is at step `at` of `of`;
 * - `study.answer({ q, choice, correct, firstTry })`: the learner answered question `q`;
 * - `study.done()`: the item is finished.
 *
 * Each call posts `{ bridge, type, ...fields }` to `window.parent`. The frame has an opaque
 * origin (it is `sandbox="allow-scripts"` and loads from a `blob:` URL), so the target origin
 * is `"*"`. The messages hold no secret. The script copies only the named fields, so a stray
 * field cannot make the schema refuse a message. It does not check the values: the app and the
 * checker do, with the schema in `packages/schema`.
 */
export function bridgeClientScript(): string {
  return `<script>
(function () {
  var VERSION = ${String(BRIDGE_VERSION)};
  function send(type, fields) {
    var message = { bridge: VERSION, type: type };
    Object.keys(fields).forEach(function (key) {
      message[key] = fields[key];
    });
    window.parent.postMessage(message, "*");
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
    }
  });
})();
</script>`;
}
