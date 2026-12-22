/**
 * The script of the lab page, as text for one inline `<script>`. It has no sums: it looks the
 * numbers up in the JSON block that `lab-page.ts` writes from `lab-tables.ts`. It opens the step
 * the app asks for; the steps before it are review, answered on an earlier visit, and send
 * nothing. Each question takes one answer per visit, which shows the right one and its reason,
 * opens the step's sliders and enables Next. Nothing waits on a slider, so the app's checker,
 * which only clicks, can finish the lab. The last Next calls `study.done()` once.
 */
export const LAB_SCRIPT = String.raw`(function () {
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
  var at = function (range, value) { return Math.round((Number(value) - range.min) / range.step); };

  function slider(id, say, show, update) {
    var input = $(id);
    var shown = $(id + "-v");
    var change = function () {
      input.setAttribute("aria-valuetext", say(Number(input.value)));
      shown.textContent = show(Number(input.value));
      update();
    };
    input.addEventListener("input", change);
    return { input: input, set: function (v) { input.value = String(v); change(); } };
  }

  var money = function (v) { return "$" + v.toFixed(2); };
  var tools = {};

  (function () {
    var d = data.moves;
    var update = function () {
      var i = at(d.orders, orders.input.value), j = at(d.averageOrder, average.input.value);
      $("s1-sales").textContent = d.sales[i][j];
      $("s1-profit").textContent = d.profit[i][j];
    };
    var orders = slider("s1-orders", function (v) { return v + " orders a day"; }, String, function () { update(); });
    var average = slider("s1-average", money, money, function () { update(); });
    tools.moves = function () { orders.set(d.start.orders); average.set(d.start.averageOrder); };
  })();

  (function () {
    var d = data.switches, done = 0;
    var rows = all(document, "[data-switch]");
    var show = function () {
      rows.forEach(function (row, k) { row.hidden = k >= done; });
      $("s2-profit").textContent = done === 0 ? d.start : d.steps[done - 1].after;
      $("s2-next").disabled = !isOpen("switches") || done >= d.steps.length;
      $("s2-reset").disabled = !isOpen("switches");
    };
    $("s2-next").addEventListener("click", function () { if (done < d.steps.length) { done += 1; show(); } });
    $("s2-reset").addEventListener("click", function () { done = 0; show(); });
    tools.switches = function () { done = 0; show(); };
  })();

  (function () {
    var d = data.sheet, fixed = false;
    var show = function () {
      $("s3-ingredients").textContent = fixed ? d.ingredients.right : d.ingredients.wrong;
      $("s3-profit").textContent = fixed ? d.profit.right : d.profit.wrong;
      $("s3-check").textContent = fixed ? d.check.right : d.check.wrong;
      $("s3-check").className = fixed ? "good" : "bad";
      $("s3-ingredients-f").textContent = fixed ? d.formula.right : d.formula.wrong;
      $("s3-fix").disabled = !isOpen("sheet") || fixed;
      $("s3-formulas").disabled = !isOpen("sheet");
    };
    $("s3-formulas").addEventListener("click", function () {
      var on = this.getAttribute("aria-pressed") !== "true";
      this.setAttribute("aria-pressed", String(on));
      all(document, ".formula").forEach(function (cell) { cell.hidden = !on; });
    });
    $("s3-fix").addEventListener("click", function () { fixed = true; show(); });
    tools.sheet = function () { fixed = false; show(); };
    show();
  })();

  (function () {
    var d = data.rival;
    var near = slider("s4-near", function (v) { return v + " cafés near the rival"; }, String, function () {
      var i = at(d.cafes, near.input.value);
      $("s4-orders").textContent = d.orders[i];
      $("s4-profit").textContent = d.profit[i];
    });
    tools.rival = function () { near.set(d.cafes.min); };
  })();

  (function () {
    var d = data.cafe;
    var update = function () {
      var i = at(d.orders, orders.input.value), j = at(d.rate, rate.input.value);
      $("s5-npv").textContent = d.npv[i][j];
      $("s5-payback").textContent = d.payback[i][j];
    };
    var orders = slider("s5-orders", function (v) { return v + " orders a day"; }, String, function () { update(); });
    var percent = function (v) { return Math.round(v * 100) + "%"; };
    var rate = slider("s5-rate", percent, percent, function () { update(); });
    tools.cafe = function () { orders.set(d.start.orders); rate.set(d.start.rate); };
  })();

  tools.verdict = function () {};
  Object.keys(tools).forEach(function (name) { tools[name](); });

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
