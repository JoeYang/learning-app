import { LAB_SHELL_HEAD, LAB_SHELL_TAIL } from "../course/lab-shell";

/**
 * The script of a lab page, as text for one inline `<script>`: the step logic of
 * `course/lab-shell.ts` around what every lab of this course shares (chips, the folding of
 * the choices once a step is answered, and bringing a tapped tool into view) and the lab's own
 * tools. It has no sums: a tool looks its values up, by an index, in the JSON block that
 * `lab-page.ts` writes.
 */
const COMMON = String.raw`  var tools = {};
  /** Adds a tool's reset. An answered step's other choices are folded away before it runs. */
  var tool = function (name, reset) {
    tools[name] = function () {
      if (isOpen(name)) {
        var step = document.querySelector('[data-tool="' + name + '"]');
        step.classList.add("folded");
        step.querySelector(".fold").hidden = false;
      }
      reset();
    };
  };
  all(document, ".fold").forEach(function (b) {
    b.addEventListener("click", function () {
      var shown = b.closest("[data-step]").classList.toggle("unfolded");
      b.setAttribute("aria-expanded", String(shown));
      b.textContent = shown ? "Hide the other choices" : "Show all choices";
    });
  });
  /** After a tap in a tool that the bar or the frame cuts off, its top goes to the frame's. */
  all(document, ".tool").forEach(function (box) {
    box.addEventListener("click", function (event) {
      if (!event.target.closest("button")) return;
      var at = box.getBoundingClientRect();
      if (at.top >= 0 && at.bottom <= $("bar").getBoundingClientRect().top) return;
      window.scrollBy({ top: at.top - 6, behavior: "instant" });
    });
  });
  /** A group of chips of which one is picked. Returns the function that picks one. */
  var chips = function (id, name, picked) {
    var buttons = all($(id), "button");
    var pick = function (i) {
      buttons.forEach(function (b, k) {
        b.setAttribute("aria-pressed", String(k === i));
        b.disabled = !isOpen(name);
      });
      picked(i);
    };
    buttons.forEach(function (b, i) { b.addEventListener("click", function () { pick(i); }); });
    return pick;
  };
  var say = function (id, text) { $(id).textContent = text; };
  var mark = function (id, text, bad) { say(id, text); $(id).className = bad ? "bad" : "good"; };
`;

/** Each tool's part of the script, by the name that a step gives. */
const TOOL_SCRIPTS: Readonly<Record<string, string>> = {
  size: String.raw`  (function () {
    var d = data.size;
    var pick = chips("size-stock", "size", function (i) {
      say("size-position", d.stocks[i].position);
      say("size-move", d.stocks[i].move);
    });
    tool("size", function () { pick(d.start); });
  })();
`,
  check: String.raw`  (function () {
    var d = data.check, side, size;
    var down = $("check-down"), up = $("check-up");
    var show = function () {
      var ticket = d.tickets[side][size];
      say("check-size", d.sizes[size]);
      down.disabled = !isOpen("check") || size === 0;
      up.disabled = !isOpen("check") || size === d.sizes.length - 1;
      ticket.rows.forEach(function (row, k) {
        say("check-now-" + k, row.now);
        say("check-after-" + k, row.after);
        say("check-limit-" + k, row.limit);
        $("check-row-" + k).classList.toggle("over", row.over);
      });
      mark("check-result", ticket.result, ticket.blocked);
    };
    var pick = chips("check-side", "check", function (i) { side = i; show(); });
    down.addEventListener("click", function () { size -= 1; show(); });
    up.addEventListener("click", function () { size += 1; show(); });
    tool("check", function () { size = d.startSize; pick(d.startSide); });
  })();
`,
  hedge: String.raw`  (function () {
    var d = data.hedge, beta, hedged;
    var go = $("hedge-go");
    var show = function () {
      var b = d.betas[beta];
      say("hedge-after", b.netAfter);
      say("hedge-futures", hedged ? b.futures : "None");
      say("hedge-left", hedged ? b.netLeft : b.netAfter);
      go.disabled = !isOpen("hedge") || hedged;
    };
    var pick = chips("hedge-beta", "hedge", function (i) { beta = i; hedged = false; show(); });
    go.addEventListener("click", function () { hedged = true; show(); });
    tool("hedge", function () { pick(d.start); });
  })();
`,
  exit: String.raw`  (function () {
    var d = data.exit;
    var send = $("exit-send");
    var pick = chips("exit-volume", "exit", function (i) {
      var v = d.volumes[i];
      say("exit-days", v.days);
      say("exit-limit", v.limit);
      mark("exit-result", v.result, v.blocked);
      say("exit-sent", "");
      send.disabled = !isOpen("exit") || v.blocked;
    });
    send.addEventListener("click", function () {
      say("exit-sent", "Sent to the paper broker.");
      send.disabled = true;
    });
    tool("exit", function () { pick(d.start); });
  })();
`,
};

/** The script of a lab with these tools. A tool that has no script is an Error. */
export function labScript(names: readonly string[]): string {
  const parts = names.map((name) => {
    const part = TOOL_SCRIPTS[name];
    if (part === undefined) throw new Error(`there is no tool "${name}"`);
    return part;
  });
  return LAB_SHELL_HEAD + COMMON + parts.join("") + LAB_SHELL_TAIL;
}
