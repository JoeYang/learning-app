import { LAB_SHELL_HEAD, LAB_SHELL_TAIL } from "../course/lab-shell";

/**
 * The script of the lab page, as text for one inline `<script>`: the step logic of
 * `course/lab-shell.ts` around this lab's own part, which holds its sliders and buttons. It has
 * no sums: it looks the numbers up in the JSON block that `lab-page.ts` writes from
 * `lab-tables.ts`. Nothing waits on a slider, so the app's checker, which only clicks, can
 * finish the lab.
 */
const TOOLS = String.raw`  var at = function (range, value) { return Math.round((Number(value) - range.min) / range.step); };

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
`;

export const LAB_SCRIPT = LAB_SHELL_HEAD + TOOLS + LAB_SHELL_TAIL;
