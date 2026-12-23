/* Narrated deck: one slide at a time, its narration, and questions that mark themselves.
   It runs in a sandboxed frame with no network, and it tells the app what the learner does
   through window.study (see bridge-client.ts): progress for each slide shown, one answer for
   each tap on a choice, and done on Finish. The app's start message (study.onStart) says the
   slide to open and the theme; in a frame the deck posts nothing before it. No storage call
   may throw: the frame may block it.
   Two layouts: a page of fixed size scaled to the screen (800 x 500, or the page of the look of
   the deck: look-*.css), and on a phone held upright the slide laid out at the width of the
   screen (deck.css, the same media query as UPRIGHT). */
(function () {
  "use strict";
  var UPRIGHT = "(max-width: 600px) and (orientation: portrait)";
  var data = JSON.parse(document.getElementById("deck-data").textContent);
  var slides = [].slice.call(document.querySelectorAll(".slide"));
  var el = function (id) {
    return document.getElementById(id);
  };
  var deck = el("deck");
  var stage = el("stage");
  var words = el("words");
  var back = el("back");
  var next = el("next");
  var play = el("play");
  var wordsBtn = el("wordsBtn");
  var speedBtn = el("speedBtn");
  var themeBtn = el("themeBtn");
  var fill = el("fill");
  var clock = el("clock");
  var audio = el("narration");
  // The controls of a slide's sound. A question slide has none of them.
  var sound = [play, fill.parentNode, clock, speedBtn, wordsBtn];
  var last = slides.length - 1;
  var at = -1;
  var heard = {};
  var fast = false;
  var finished = false;
  // In a frame the app sends start; a page opened on its own has no app, and starts at once.
  var framed = window.parent !== window;
  var started = !framed;
  // The learner went to another slide before the start came (it can come late: WebKit may fire
  // the frame's load well after the deck can be used).
  var moved = false;
  var upright = window.matchMedia ? window.matchMedia(UPRIGHT) : null;

  // The app may not be there (the file is opened on its own): then the calls do nothing.
  function nothing() {
    /* the app is not there */
  }
  var study = window.study || {
    progress: nothing,
    answer: nothing,
    done: nothing,
  };

  function remember(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* the frame blocks storage */
    }
  }

  function recall(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  // A button shows a long label, or a short one on a phone (the style picks which).
  function label(button, long, short) {
    button.textContent = "";
    [
      ["long", long],
      ["short", short],
    ].forEach(function (pair) {
      var span = document.createElement("span");
      span.className = pair[0];
      span.textContent = pair[1];
      button.appendChild(span);
    });
  }

  // The page layout is scaled to the room it has: the size of the page is the size that the
  // style gives the stage (800 x 500, or the page of a look). The upright phone layout is not scaled.
  function fit() {
    if (upright && upright.matches) {
      stage.style.transform = "";
      return;
    }
    var w = stage.offsetWidth;
    var h = stage.offsetHeight;
    var s =
      w > 0 && h > 0
        ? Math.min(deck.clientWidth / w, deck.clientHeight / h) * 0.97
        : 1;
    stage.style.transform = "scale(" + (s > 0 ? s : 1) + ")";
  }

  function mmss(t) {
    t = Math.max(0, Math.round(t || 0));
    return Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2);
  }

  function meter() {
    var total =
      isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : data.secs[at];
    fill.style.width = total
      ? Math.min(100, (100 * audio.currentTime) / total) + "%"
      : "0";
    clock.textContent = mmss(audio.currentTime) + " / " + mmss(total);
  }

  function labels() {
    var midway = audio.paused && audio.currentTime > 0 && !audio.ended;
    play.textContent = !audio.paused
      ? "Pause"
      : midway
        ? "Carry on"
        : heard[at]
          ? "Listen again"
          : "Listen";
    play.classList.toggle("primary", !heard[at]);
    next.classList.toggle("primary", !!heard[at] && at < last);
    if (at === last) next.textContent = finished ? "Finished" : "Finish";
    else next.textContent = "Next";
  }

  // A new sound resets playbackRate to defaultPlaybackRate, so set both.
  function pace() {
    audio.defaultPlaybackRate = audio.playbackRate = fast ? 1.2 : 1;
    label(speedBtn, fast ? "Normal speed" : "1.2× speed", fast ? "1×" : "1.2×");
  }

  // A question slide has no sound (its audio is ""): the slide shows all that it asks.
  function quiet(i) {
    return !data.audio[i];
  }

  function speak() {
    if (quiet(at)) return;
    var playing = audio.play();
    // The browser wants a tap first: the button stays "Listen".
    if (playing && playing.catch) playing.catch(labels);
  }

  function show(i, aloud, again) {
    var to = Math.max(0, Math.min(last, i));
    if (to === at && !again) return;
    if (!started && at !== -1) moved = true;
    at = to;
    deck.scrollTop = 0;
    slides.forEach(function (s, k) {
      s.hidden = k !== at;
    });
    back.disabled = at === 0;
    next.disabled = finished && at === last;
    words.innerHTML = "";
    var p = document.createElement("p");
    p.textContent = data.say[at];
    words.appendChild(p);
    audio.pause();
    var still = quiet(at);
    sound.forEach(function (control) {
      control.hidden = still;
    });
    if (still) {
      // Nothing to hear first, so Next lights up; no words to read, so they close.
      heard[at] = true;
      if (!words.hidden) wordsBtn.click();
      audio.removeAttribute("src");
      audio.load();
    } else {
      audio.src = data.audio[at];
    }
    pace();
    try {
      history.replaceState(null, "", "#" + (at + 1));
    } catch {
      /* the frame may refuse */
    }
    if (aloud) speak();
    meter();
    labels();
    // The bar holds more or fewer controls, so the room for the slide may have changed.
    fit();
    if (started) study.progress({ at: at + 1, of: slides.length });
  }

  // The last slide counts the questions that were right at the first try.
  function tally() {
    var all = document.querySelectorAll(".pp-q").length;
    var done = document.querySelectorAll(".pp-q[data-done]").length;
    var first = document.querySelectorAll(".pp-q[data-first]").length;
    [].forEach.call(document.querySelectorAll("[data-tally]"), function (t) {
      t.textContent =
        done < all
          ? "You have answered " +
            done +
            " of the " +
            all +
            " questions so far."
          : "You answered " +
            first +
            " of the " +
            all +
            " questions correctly at the first try.";
    });
  }

  // A tick or a cross on one choice.
  function mark(li, right) {
    var sign = document.createElement("span");
    sign.className = "pp-choice__mark";
    sign.setAttribute("aria-label", right ? "correct" : "incorrect");
    sign.textContent = right ? "✓" : "✗";
    li.lastElementChild.appendChild(sign);
    li.classList.add(right ? "pp-choice--correct" : "pp-choice--wrong");
  }

  // One tap on a choice: one answer message, and firstTry only for the first tap on a question.
  function choose(li) {
    var q = li.closest(".pp-q");
    if (!q || q.hasAttribute("data-done")) return;
    if (li.classList.contains("pp-choice--wrong")) return;
    var choice = Number(li.getAttribute("data-index"));
    var right = choice === Number(q.getAttribute("data-answer"));
    var first = !q.hasAttribute("data-tried");
    q.setAttribute("data-tried", "");
    mark(li, right);
    study.answer({
      q: q.getAttribute("data-q"),
      choice: choice,
      correct: right,
      firstTry: first,
    });
    if (!right) return;
    q.setAttribute("data-done", "");
    if (first) q.setAttribute("data-first", "");
    q.querySelector(".pp-env--solution").hidden = false;
    tally();
  }

  // Finish tells the app that the deck is done, once.
  function finish() {
    if (finished) return;
    finished = true;
    audio.pause();
    next.disabled = true;
    labels();
    study.done();
  }

  function forward() {
    if (at === last) finish();
    else show(at + 1, true);
  }

  back.addEventListener("click", function () {
    show(at - 1, false);
  });
  next.addEventListener("click", forward);
  play.addEventListener("click", function () {
    if (audio.paused) speak();
    else audio.pause();
  });
  wordsBtn.addEventListener("click", function () {
    words.hidden = !words.hidden;
    wordsBtn.setAttribute("aria-expanded", String(!words.hidden));
    if (words.hidden) label(wordsBtn, "Read the words", "Read");
    else label(wordsBtn, "Hide the words", "Hide");
    fit();
  });
  speedBtn.addEventListener("click", function () {
    fast = !fast;
    pace();
    remember("deck-speed", fast ? "fast" : "normal");
  });
  themeBtn.addEventListener("click", function () {
    var night = document.documentElement.getAttribute("data-theme") !== "night";
    document.documentElement.setAttribute(
      "data-theme",
      night ? "night" : "paper",
    );
    themeBtn.textContent = night ? "Paper" : "Night";
    remember("deck-theme", night ? "night" : "paper");
  });

  audio.addEventListener("timeupdate", meter);
  audio.addEventListener("loadedmetadata", meter);
  ["play", "pause"].forEach(function (name) {
    audio.addEventListener(name, labels);
  });
  audio.addEventListener("ended", function () {
    heard[at] = true;
    labels();
  });

  stage.addEventListener("click", function (e) {
    var li = e.target.closest(".pp-choice");
    if (li) choose(li);
  });
  document.addEventListener("keydown", function (e) {
    var onChoice = e.target.closest && e.target.closest(".pp-choice");
    if (onChoice && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      choose(onChoice);
      return;
    }
    if (e.target.tagName === "BUTTON") return;
    if (e.key === "ArrowRight" || e.key === "PageDown") {
      if (at < last) show(at + 1, true);
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      show(at - 1, false);
    } else if (e.key === " ") {
      e.preventDefault();
      play.click();
    }
  });
  window.addEventListener("resize", fit);
  window.addEventListener("orientationchange", fit);
  if (upright && upright.addEventListener)
    upright.addEventListener("change", fit);

  label(wordsBtn, "Read the words", "Read");
  if (recall("deck-theme") === "night") themeBtn.click();
  fast = recall("deck-speed") === "fast";
  tally();
  show((parseInt(location.hash.slice(1), 10) || 1) - 1, false);
  fit();

  // The app's start: the slide to open (a resume, or Look again) and the app's theme. The
  // deck then reports that slide as its first progress. Only the first start counts, and it
  // never takes the learner back: if they moved before it came, the deck stays where it is.
  if (framed && typeof study.onStart === "function") {
    study.onStart(function (start) {
      if (started) return;
      var night = start.theme === "night";
      document.documentElement.setAttribute(
        "data-theme",
        night ? "night" : "paper",
      );
      themeBtn.textContent = night ? "Paper" : "Night";
      started = true;
      if (moved) study.progress({ at: at + 1, of: slides.length });
      else show(start.at - 1, false, true);
    });
  } else {
    started = true;
  }
})();
