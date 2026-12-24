/**
 * The step logic that the script of any lab shares, as two pieces of text. A lab's script is
 * `LAB_SHELL_HEAD`, then the lab's own part, then `LAB_SHELL_TAIL`, in one inline `<script>`
 * after the bridge (`study`). It shows one step at a time and opens the step the app asks for;
 * the steps before it are review and send nothing. Each question takes one answer per visit,
 * which shows the right one and its reason, opens the step's tool and enables Next. The last
 * Next calls `study.done()` once. The theme follows the app's start message.
 *
 * The lab's own part must declare `var tools`: an object with one function for each
 * `data-tool` name, called to reset that tool (all once at the start, then each when its step
 * opens). It may use what the head declares: `data` (the JSON of `#lab-data`), `$` (element by
 * id), `all` (elements by selector) and `isOpen(name)` (whether that tool's step is answered).
 *
 * The page must hold, for each step, an element with `data-step`, `data-q` (the question's id),
 * `data-answer` (the index of the right choice) and `data-tool`. In it: the choices, each with
 * `data-study-choice`; `.why`, `.after` and `.review`, all hidden; `.locked`; and the tool's
 * controls, disabled, inside `.tool`. Once on the page: `#next`, `#back`, `#bar` (hidden) and
 * the `#lab-data` JSON.
 */
export const LAB_SHELL_HEAD = String.raw`(function () {
  "use strict";
  var data = JSON.parse(document.getElementById("lab-data").textContent);
  var $ = function (id) { return document.getElementById(id); };
  var all = function (root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); };
  var steps = all(document, "[data-step]");
  var answered = steps.map(function () { return false; });
  /** Whether the step of a tool is answered: until it is, the tool's controls stay disabled. */
  var isOpen = function (tool) {
    return answered[steps.findIndex(function (s) { return s.getAttribute("data-tool") === tool; })];
  };
  var current = 0, finished = false;
  var next = $("next"), back = $("back");
`;

/** The part of a lab's script that follows its own part: see `LAB_SHELL_HEAD`. */
export const LAB_SHELL_TAIL = String.raw`  Object.keys(tools).forEach(function (name) { tools[name](); });

  function show(i) {
    current = i;
    steps.forEach(function (s, k) { s.hidden = k !== i; });
    back.disabled = i === 0;
    next.disabled = !answered[i];
    next.textContent = i === steps.length - 1 ? "Finish the lab" : "Next";
    window.scrollTo(0, 0);
    study.progress({ at: i + 1, of: steps.length });
  }

  function open(i, review) {
    var s = steps[i], key = Number(s.getAttribute("data-answer"));
    answered[i] = true;
    all(s, "[data-study-choice]").forEach(function (b, k) {
      b.disabled = true;
      if (k === key) b.classList.add("right");
    });
    s.querySelector(".why").hidden = false;
    s.querySelector(".after").hidden = false;
    s.querySelector(".locked").hidden = true;
    s.querySelector(".review").hidden = !review;
    all(s, ".tool input, .tool button").forEach(function (c) { c.disabled = false; });
    tools[s.getAttribute("data-tool")]();
    if (i === current) next.disabled = false;
  }

  steps.forEach(function (s, i) {
    all(s, "[data-study-choice]").forEach(function (b, k) {
      b.addEventListener("click", function () {
        if (answered[i]) return;
        var key = Number(s.getAttribute("data-answer"));
        if (k !== key) b.classList.add("wrong");
        study.answer({ q: s.getAttribute("data-q"), choice: k, correct: k === key, firstTry: true });
        open(i, false);
        s.querySelector(".why").focus();
      });
    });
  });

  next.addEventListener("click", function () {
    if (!answered[current]) return;
    if (current < steps.length - 1) { show(current + 1); return; }
    if (!finished) { finished = true; study.done(); }
  });
  back.addEventListener("click", function () { if (current > 0) show(current - 1); });

  study.onStart(function (start) {
    document.documentElement.setAttribute("data-theme", start.theme === "night" ? "night" : "paper");
    var first = Math.min(Math.max(1, start.at), steps.length) - 1;
    for (var k = 0; k < first; k++) if (!answered[k]) open(k, true);
    document.getElementById("bar").hidden = false;
    show(first);
  });
})();`;
