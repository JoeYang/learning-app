import { bridgeClientScript } from "../bridge-client";
import {
  escapeHtml,
  manifestText,
  titleFromId,
  type ItemFiles,
} from "./common";

/**
 * A page of your own, in one file. It uses the calls of the bridge: one step of progress, sent
 * when the app starts the page (the app takes nothing before that), and `study.done()` when the
 * learner presses Finish. The Finish button has `data-study-next`, so the checker can find it
 * and press it.
 */
export function htmlTemplate(id: string): ItemFiles {
  const title = escapeHtml(titleFromId(id));
  return {
    "manifest.json": manifestText(id, { kind: "html", entry: "index.html" }),
    "index.html": `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  body { font: 18px/1.5 system-ui, sans-serif; margin: 0; padding: 24px; }
  button { font: inherit; padding: 12px 20px; }
</style>
</head>
<body>
<main>
  <h1>${title}</h1>
  <p>Replace this page with your lesson. Keep everything in this one file.</p>
  <button type="button" id="finish" data-study-next>Finish</button>
</main>
${bridgeClientScript()}
<script>
  study.onStart(function () {
    study.progress({ at: 1, of: 1 });
  });
  document.getElementById("finish").addEventListener("click", function () {
    study.done();
  });
</script>
</body>
</html>
`,
  };
}
