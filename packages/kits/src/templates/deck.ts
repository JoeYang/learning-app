import { bridgeClientScript } from "../bridge-client";
import {
  SAMPLE_QUESTIONS,
  escapeHtml,
  manifestText,
  titleFromId,
  type ItemFiles,
} from "./common";

const [QUESTION] = SAMPLE_QUESTIONS;

/** JSON that is safe inside a `<script>`: a `<` cannot start `</script>` or `<!--`. */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

/**
 * A small deck of three slides, made by hand: an introduction, one question, and a close. It
 * shows the whole contract in a page that is short enough to read:
 *
 * - `study.onStart` opens the deck at the slide the app names, sets `data-theme` on the root,
 *   and the deck posts nothing before that;
 * - `study.progress` at each slide;
 * - the question slide has `[data-study-choice]` options and calls `study.answer` for its
 *   question in the manifest (`q-1`), and its next button waits for an answer;
 * - every slide has a `[data-study-next]` button, and the one on the last slide calls
 *   `study.done()`.
 */
export function deckTemplate(id: string): ItemFiles {
  const title = escapeHtml(titleFromId(id));
  const options = QUESTION.options
    .map(
      (option, index) =>
        `<button type="button" data-study-choice data-index="${String(index)}">${escapeHtml(option)}</button>`,
    )
    .join("\n      ");
  return {
    "manifest.json": manifestText(id, {
      kind: "deck",
      entry: "index.html",
      questions: [QUESTION],
    }),
    "index.html": `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  body { font: 18px/1.5 system-ui, sans-serif; margin: 0; padding: 24px; }
  [hidden] { display: none !important; }
  button { display: block; width: 100%; margin: 8px 0; font: inherit; padding: 12px 20px; }
  button.right { background: #d8f3dc; }
  button.wrong { background: #ffd6d6; }
  [data-theme="night"] body { background: #14120f; color: #ece7dc; }
  [data-theme="night"] button { background: #2a2620; color: #ece7dc; border: 1px solid #4a443a; }
  [data-theme="night"] button.right { background: #1f4d2e; }
  [data-theme="night"] button.wrong { background: #5a2323; }
</style>
</head>
<body>
<main>
  <section data-slide>
    <h1>${title}</h1>
    <p>A subject keeps a list of observers and tells each one when it changes.</p>
    <button type="button" data-study-next>Next</button>
  </section>
  <section data-slide hidden>
    <h2>${escapeHtml(QUESTION.prompt)}</h2>
    <div id="choices">
      ${options}
    </div>
    <p id="feedback" hidden></p>
    <button type="button" id="after-answer" data-study-next disabled>Next</button>
  </section>
  <section data-slide hidden>
    <h2>That is the deck</h2>
    <p>Replace these slides with your lesson. Keep everything in this one file.</p>
    <button type="button" data-study-next>Finish</button>
  </section>
</main>
${bridgeClientScript()}
<script>
  var QUESTION = ${jsonForScript({ id: QUESTION.id, answer: QUESTION.answer, why: QUESTION.why })};
  var slides = Array.prototype.slice.call(document.querySelectorAll("[data-slide]"));
  var current = 0;

  function show(index) {
    current = index;
    slides.forEach(function (slide, i) {
      slide.hidden = i !== index;
    });
    study.progress({ at: index + 1, of: slides.length });
  }

  document.querySelectorAll("[data-study-next]").forEach(function (button) {
    button.addEventListener("click", function () {
      if (current === slides.length - 1) {
        study.done();
      } else {
        show(current + 1);
      }
    });
  });

  var choices = Array.prototype.slice.call(document.querySelectorAll("[data-study-choice]"));
  choices.forEach(function (button) {
    button.addEventListener("click", function () {
      var choice = Number(button.getAttribute("data-index"));
      var correct = choice === QUESTION.answer;
      choices.forEach(function (other) {
        other.disabled = true;
      });
      button.className = correct ? "right" : "wrong";
      var feedback = document.getElementById("feedback");
      feedback.textContent = (correct ? "Right. " : "Not quite. ") + QUESTION.why;
      feedback.hidden = false;
      document.getElementById("after-answer").disabled = false;
      study.answer({ q: QUESTION.id, choice: choice, correct: correct, firstTry: true });
    });
  });

  // The app tells the deck where to open and which theme to wear. A resumed session opens at
  // the slide it stopped at. A deck that is not in the app is started at slide 1, in the day theme.
  study.onStart(function (start) {
    document.documentElement.setAttribute("data-theme", start.theme);
    show(Math.min(start.at, slides.length) - 1);
  });
</script>
</body>
</html>
`,
  };
}
