import { Buffer } from "node:buffer";
import { describe, expect, it } from "vitest";
import { scanHtml } from "../check/html-scan";
import { BuildError } from "../errors";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach } from "vitest";
import { checkItem } from "../check/check-item";
import type { CheckQuestionSource } from "../types";
import { clipsFor, smallDeck } from "../testing/deck";
import { slide, titleSlide } from "./markup";
import { QUESTION_SECONDS, dataBlock, renderDeck } from "./render";
import type { Clip } from "../narration/narrate";

/** The JSON block of a rendered page, read back. */
function readData(html: string) {
  const match =
    /<script type="application\/json" id="deck-data">(.*?)<\/script>/s.exec(
      html,
    );
  return JSON.parse(match?.[1] ?? "{}") as {
    say: string[];
    audio: string[];
    secs: number[];
  };
}

const deck = smallDeck();
const clips = clipsFor(deck);
const { html, manifest } = renderDeck(deck, clips);
const questionAt = deck.slides.flatMap((s, i) =>
  s.kind === "question" ? [i] : [],
);

/** The clips of the small deck, each sounding one `seconds` long (or as `at` says). */
function lasting(seconds: number | ((i: number) => number)): (Clip | null)[] {
  return clipsFor(deck).map((clip, i) =>
    clip === null
      ? null
      : {
          ...clip,
          seconds: typeof seconds === "number" ? seconds : seconds(i),
        },
  );
}

/** The problems that renderDeck throws for these clips. */
function refusal(given: readonly (Clip | null)[]) {
  try {
    renderDeck(deck, given);
  } catch (e) {
    expect(e).toBeInstanceOf(BuildError);
    return (e as BuildError).problems;
  }
  throw new Error("renderDeck did not refuse");
}

describe("renderDeck: what it refuses", () => {
  it("refuses a deck with problems, and answers them all", () => {
    const bad = smallDeck({
      slides: [titleSlide("x", ""), slide("A", "<p>x</p>", "50%")],
    });
    let error: unknown;
    try {
      renderDeck(bad, clipsFor(bad));
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(BuildError);
    expect((error as BuildError).problems.map((p) => p.where)).toEqual([
      "slide 1",
      "slide 2",
    ]);
  });

  it.each([-1, 1, 5])(
    "refuses %s clips too many or too few, and says how many",
    (delta) => {
      const wrong =
        delta < 0
          ? clips.slice(0, deck.slides.length + delta)
          : [...clips, ...clips.slice(0, delta)];
      const run = () => renderDeck(deck, wrong);
      expect(run).toThrow(BuildError);
      expect(run).toThrow(/7 slides, but \d+ places for clips/);
    },
  );

  it("refuses a deck that would last more than an hour, its questions counted", () => {
    // 4 spoken slides of 1000 s, and 3 questions of 12 s: 4036 s, 67.3 minutes.
    const problems = refusal(lasting(1000));
    expect(problems).toHaveLength(1);
    expect(problems[0]?.where).toBe("deck");
    expect(problems[0]?.message).toMatch(
      /67\.3 minutes.*12 seconds for each question.*at most 60/,
    );
  });

  it("refuses a clip of sound on a question slide, and names the slide", () => {
    const given = clipsFor(deck);
    const spoken = given[0];
    given[questionAt[0] ?? -1] = spoken ?? null;
    expect(refusal(given)).toEqual([
      {
        where: `slide ${String((questionAt[0] ?? -1) + 1)}`,
        message:
          "this is a question slide, and question slides have no sound, but a clip was given for it.",
      },
    ]);
  });

  it("refuses a slide with no clip of sound when it is not a question, and names it", () => {
    const given = clipsFor(deck);
    given[1] = null;
    expect(refusal(given)).toEqual([
      {
        where: "slide 2",
        message:
          "no clip of sound was given for this slide. Every slide but a question is spoken.",
      },
    ]);
  });
});

describe("renderDeck: the page is one file with no address", () => {
  it("has no outside URL and no link to another file", () => {
    expect(scanHtml(html, "index.html")).toEqual([]);
  });

  it("holds Preprint's five font faces as data: URIs", () => {
    expect(html.match(/@font-face/g)).toHaveLength(5);
    expect(html.match(/src: url\(data:font\/woff2;base64,/g)).toHaveLength(5);
    for (const face of ["Latin Modern Roman", "Latin Modern Sans"]) {
      expect(html).toContain(`font-family: "${face}"`);
    }
  });

  it("has both themes: paper by default, and night", () => {
    expect(html).toContain('<html lang="en" data-theme="paper">');
    expect(html).toContain(':root[data-theme="night"]');
    expect(html).toContain("--paper: #fdfdfb");
    expect(html).toContain("--paper: #161616");
  });

  it("holds the deck's own style and script, and the bridge client before the script", () => {
    expect(html).toContain(".stage {");
    const bridge = html.indexOf("window.study = Object.freeze");
    const script = html.indexOf('document.getElementById("deck-data")');
    expect(bridge).toBeGreaterThan(0);
    expect(script).toBeGreaterThan(bridge);
  });

  it("is a page for a phone", () => {
    expect(html).toContain('<meta name="viewport" content="width=device-width');
    expect(html).toContain("<title>A small deck</title>");
  });

  it("escapes the title and the track, which are plain text", () => {
    const odd = smallDeck({ title: 'A <b>&"deck"', track: "<i>x</i>" });
    const page = renderDeck(odd, clipsFor(odd)).html;
    expect(page).toContain("<title>A &lt;b&gt;&amp;&quot;deck&quot;</title>");
    expect(page).not.toContain("<i>x</i>");
  });
});

describe("renderDeck: the sound, the words and the length of each slide", () => {
  it("gives a question slide no words, no sound and no seconds", () => {
    const data = readData(html);
    expect(questionAt.length).toBeGreaterThan(0);
    for (const i of questionAt) {
      expect([data.say[i], data.audio[i], data.secs[i]]).toEqual(["", "", 0]);
    }
  });

  it("ignores a question slide's leftover say: no words of it reach the page", () => {
    const leftover = smallDeck({
      slides: deck.slides.map((s) =>
        s.kind === "question"
          ? { ...s, say: "Tap the answer you think is right." }
          : s,
      ),
    });
    const page = renderDeck(leftover, clipsFor(leftover)).html;
    expect(page).not.toContain("Tap the answer you think is right.");
    expect(page).toBe(html);
  });

  it("gives every other slide its narration, its clip as a data: URI and its seconds", () => {
    const data = readData(html);
    expect(data.say).toEqual(
      deck.slides.map((s) => (s.kind === "question" ? "" : s.say)),
    );
    expect(data.audio).toHaveLength(deck.slides.length);
    expect(data.secs).toHaveLength(deck.slides.length);
    data.audio.forEach((uri, i) => {
      if (questionAt.includes(i)) return;
      expect(uri.startsWith("data:audio/mpeg;base64,")).toBe(true);
      const bytes = Buffer.from(
        uri.slice("data:audio/mpeg;base64,".length),
        "base64",
      );
      expect(bytes.equals(Buffer.from(clips[i]?.bytes ?? []))).toBe(true);
      expect(data.secs[i]).toBeCloseTo(clips[i]?.seconds ?? -1, 3);
    });
  });

  it("escapes every < in the data block, so that no text can close it", () => {
    const block = dataBlock({
      say: ["</script><script>alert(1)</script>", "<!-- x"],
    });
    expect(block).not.toContain("</script><script>");
    expect(block.match(/<(?!script|\/script)/g)).toBeNull();
    const json = /id="deck-data">(.*)<\/script>/s.exec(block)?.[1] ?? "";
    expect(JSON.parse(json)).toEqual({
      say: ["</script><script>alert(1)</script>", "<!-- x"],
    });
  });

  it("holds the data block once, before the scripts", () => {
    expect(html.match(/id="deck-data"/g)).toHaveLength(1);
    expect(html.indexOf('id="deck-data"')).toBeLessThan(
      html.indexOf("window.study = Object.freeze"),
    );
  });
});

describe("renderDeck: the slides", () => {
  it("numbers the footers: Page i of n", () => {
    for (let i = 1; i <= 7; i++) {
      expect(html).toContain(
        `<div class="pp-page__footer">Page ${String(i)} of 7</div>`,
      );
    }
  });

  it("shows only the first slide", () => {
    expect(
      html.match(
        /<section class="slide pp slide--\w+" data-i="\d+"( hidden)?>/g,
      ),
    ).toHaveLength(7);
    expect(html).toContain('data-i="1">');
    expect(html.match(/data-i="\d+" hidden>/g)).toHaveLength(6);
  });

  it("puts the title and the track in the running header of each slide", () => {
    expect(
      html.match(
        /<div class="pp-page__header"><span>A small deck<\/span><span>Test track<\/span><\/div>/g,
      ),
    ).toHaveLength(7);
  });

  it("opens with a title block and numbers the headings of the other slides", () => {
    expect(html).toContain('<h1 class="pp-title__title">A small deck</h1>');
    expect(html).toContain("<b>In this deck. </b>A subject keeps a list");
    for (let n = 1; n <= 6; n++) {
      expect(html).toContain(
        `<h2 class="pp pp-h pp-h--1"><span class="pp-h__num">${String(n)}</span>`,
      );
    }
  });

  it("gives each question its id, its key and a hidden Solution", () => {
    const questions = [
      ...html.matchAll(
        /<div class="pp pp-q" data-q="([^"]+)" data-answer="(\d+)">/g,
      ),
    ];
    expect(questions.map((m) => [m[1], m[2]])).toEqual([
      ["obs-1", "0"],
      ["obs-2", "1"],
      ["obs-3", "2"],
    ]);
    expect(
      html.match(/class="pp pp-env pp-env--solution" hidden>/g),
    ).toHaveLength(3);
    expect(html).toContain("The subject notifies every observer it holds.");
  });

  it("numbers the questions 1, 2, 3", () => {
    expect(
      [...html.matchAll(/<span class="pp-q__num">(\d+)<\/span>/g)].map(
        (m) => m[1],
      ),
    ).toEqual(["1", "2", "3"]);
  });

  it("gives each choice a letter, its index and data-study-choice", () => {
    expect(html.match(/data-study-choice/g)).toHaveLength(9);
    expect(html).toContain(
      '<li class="pp-choice" role="button" tabindex="0" data-study-choice data-index="2"><span class="pp-choice__letter">C</span><span>Nobody</span></li>',
    );
  });

  it("gives the Next button data-study-next, and it is the only one", () => {
    expect(html.match(/data-study-next/g)).toHaveLength(1);
    expect(html).toContain(
      '<button id="next" type="button" data-study-next>Next</button>',
    );
  });
});

describe("renderDeck: the layouts of a question", () => {
  const body = (id: string) => {
    const at = html.indexOf(`data-q="${id}"`);
    const start = html.lastIndexOf("<h2", at);
    return html.slice(start, html.indexOf("</section>", at));
  };

  it("puts a figure beside its question in a narrow left column", () => {
    const slide = body("obs-1");
    expect(slide).toContain('<div class="cols cols--narrow"><div><figure');
    expect(slide.indexOf("<figure")).toBeLessThan(slide.indexOf("pp-q__stem"));
  });

  it("gives a wide figure half the slide", () => {
    const slide = body("obs-2");
    expect(slide).toContain('<div class="cols"><div><svg');
    expect(slide).not.toContain("cols--narrow");
  });

  it("puts no columns on a question that has no figure beside it", () => {
    expect(body("obs-3")).not.toContain('class="cols');
  });

  it("sets the layout of the choices", () => {
    expect(html).toContain('class="pp pp-choices pp-choices--stacked"');
    expect(html).toContain('class="pp pp-choices pp-choices--inline"');
  });

  it("puts a figure above the question when it is not beside it", () => {
    const above = renderDeck(
      smallDeck({
        slides: smallDeck().slides.map((slide) =>
          slide.kind === "question"
            ? { ...slide, question: { ...slide.question, beside: false } }
            : slide,
        ),
      }),
      clips,
    ).html;
    const at = above.indexOf('data-q="obs-1"');
    const start = above.lastIndexOf("<h2", at);
    const slide = above.slice(start, above.indexOf("</section>", at));
    expect(slide).not.toContain('class="cols');
    expect(slide.indexOf("<figure")).toBeLessThan(slide.indexOf("pp-q__stem"));
  });
});

describe("renderDeck: the controls", () => {
  it("has Back, Listen, Read the words, 1.2x speed, Night and Next, in that order", () => {
    const labels = [
      ...html.matchAll(
        /<button id="(\w+)" type="button"[^>]*>([^<]+)<\/button>/g,
      ),
    ].map((m) => m[2]);
    expect(labels).toEqual([
      "Back",
      "Listen",
      "Read the words",
      "1.2\u00d7 speed",
      "Night",
      "Next",
    ]);
  });

  it("plays the narration at 1.2 times the speed when asked, and keeps the pitch", () => {
    expect(html).toContain('<audio id="narration" preload="auto"></audio>');
    expect(html).toContain(
      "audio.defaultPlaybackRate = audio.playbackRate = fast ? 1.2 : 1",
    );
    expect(html).not.toContain("preservesPitch = false");
  });

  it("switches the theme between paper and night", () => {
    expect(html).toContain('"data-theme"');
    expect(html).toContain('night ? "night" : "paper"');
  });

  it("lays the slide out at the width of an upright phone, and has the short labels for a phone", () => {
    expect(html).not.toContain("Turn your phone sideways");
    expect(html).toContain(
      "@media (max-width: 600px) and (orientation: portrait)",
    );
    expect(html).toContain(
      'var UPRIGHT = "(max-width: 600px) and (orientation: portrait)"',
    );
    expect(html).toContain("@media (max-width: 600px)");
  });

  it("opens at the slide and in the theme of the app's start, and posts nothing in a frame before it", () => {
    expect(html).toContain("study.onStart(function (start) {");
    expect(html).toContain("show(start.at - 1, false, true)");
    expect(html).toContain("if (started) return;");
    expect(html).toContain(
      "if (moved) study.progress({ at: at + 1, of: slides.length });",
    );
    expect(html).toContain(
      "if (started) study.progress({ at: at + 1, of: slides.length })",
    );
  });

  it("reports to the app: progress, an answer for each tap and done", () => {
    expect(html).toContain("study.progress({ at: at + 1, of: slides.length })");
    expect(html).toContain("study.answer({");
    expect(html).toContain("firstTry: first");
    expect(html).toContain("study.done()");
  });
});

describe("renderDeck: the last slide counts the first tries", () => {
  it("has the count on the last slide only, when the deck has questions", () => {
    expect(html.match(/<p class="tally" data-tally>/g)).toHaveLength(1);
    const last = html.slice(html.lastIndexOf('<section class="slide'));
    expect(last).toContain("You have answered 0 of the 3 questions so far.");
  });

  it("has no count when the deck has no question", () => {
    const plain = smallDeck({ slides: smallDeck().slides.slice(0, 2) });
    const page = renderDeck(plain, clipsFor(plain)).html;
    expect(page).not.toContain('<p class="tally"');
    expect(page).not.toContain('class="tally"');
  });
});

describe("renderDeck: the manifest", () => {
  it("is a deck with its entry file and the fields of the source", () => {
    expect(manifest).toMatchObject({
      id: "small-deck",
      version: 1,
      title: "A small deck",
      track: "Test track",
      kind: "deck",
      entry: "index.html",
    });
  });

  it("counts 12 seconds for each question slide, which has no clip", () => {
    expect(QUESTION_SECONDS).toBe(12);
  });

  it("has minutes from the clips and the questions, rounded up, and at least 1", () => {
    const seconds = clips.reduce((sum, c) => sum + (c?.seconds ?? 0), 0);
    expect(manifest.minutes).toBe(
      Math.ceil((seconds + QUESTION_SECONDS * questionAt.length) / 60),
    );
    // 4 spoken slides and 3 questions.
    expect(renderDeck(deck, lasting(0)).manifest.minutes).toBe(1);
    expect(renderDeck(deck, lasting(60 * 8)).manifest.minutes).toBe(33);
  });

  it("rounds up at the minute: the questions' 36 seconds and 24 make 1, a bit more makes 2", () => {
    const first = (s: number) => (i: number) => (i === 0 ? s : 0);
    expect(renderDeck(deck, lasting(first(24))).manifest.minutes).toBe(1);
    expect(renderDeck(deck, lasting(first(24.01))).manifest.minutes).toBe(2);
  });

  it("has the questions of the slides as plain text, with their ids, keys and reasons", () => {
    expect(manifest.kind === "deck" ? manifest.questions : undefined).toEqual([
      {
        id: "obs-1",
        prompt: "Who is told when the subject changes?",
        options: ["The observers", "The subject", "Nobody"],
        answer: 0,
        why: "The subject notifies every observer it holds.",
      },
      {
        id: "obs-2",
        prompt: "What does an observer do when it is told?",
        options: [
          "It deletes the subject",
          "It reads the new state",
          "It ignores the message entirely",
        ],
        answer: 1,
        why: "The observer reads the new state from the subject.",
      },
      {
        id: "obs-3",
        prompt: "Which call comes first?",
        options: ["notify", "detach", "attach"],
        answer: 2,
        why: "An observer is attached before anything is notified.",
      },
    ]);
  });

  it("strips the markup from the text of a question", () => {
    const marked = smallDeck({
      slides: smallDeck().slides.map((slide) =>
        slide.kind === "question" && slide.question.id === "obs-1"
          ? {
              ...slide,
              question: {
                ...slide.question,
                stem: "Who is <em>told</em> &amp; when?",
                why: "<p>Because <b>so</b>.</p>",
              },
            }
          : slide,
      ),
    });
    const made = renderDeck(marked, clipsFor(marked)).manifest;
    const first = made.kind === "deck" ? made.questions?.[0] : undefined;
    expect(first?.prompt).toBe("Who is told & when?");
    expect(first?.why).toBe("Because so.");
  });

  it("has no questions when the deck asks none", () => {
    const plain = smallDeck({ slides: smallDeck().slides.slice(0, 2) });
    const made = renderDeck(plain, clipsFor(plain)).manifest;
    expect(
      made.kind === "deck" ? made.questions : "wrong kind",
    ).toBeUndefined();
  });
});

/** Two check questions for `smallDeck()`: no slide shows them, and each names the slide that teaches it. */
const CHECK: CheckQuestionSource[] = [
  {
    id: "obs-4",
    stem: "<p>What is held <em>by the subject</em>?</p>",
    options: ["A list of observers", "A list of subjects", "Nothing at all"],
    answer: 1,
    why: "The subject keeps its list of observers.",
    teaches: "The idea",
  },
  {
    id: "obs-5",
    stem: "<p>Which call tells the observers?</p>",
    options: ["notify", "detach", "attach"],
    answer: 0,
    why: "notify tells every observer that is attached.",
    teaches: "In code",
  },
];

describe("renderDeck: check questions, which no slide shows", () => {
  const checked = smallDeck({ check: CHECK });
  const made = renderDeck(checked, clipsFor(checked));

  it("puts them in the manifest after the slide questions, each with the slide that teaches it", () => {
    const questions =
      made.manifest.kind === "deck" ? made.manifest.questions : undefined;
    expect(questions?.map((q) => [q.id, q.slide])).toEqual([
      ["obs-1", undefined],
      ["obs-2", undefined],
      ["obs-3", undefined],
      ["obs-4", 2],
      ["obs-5", 6],
    ]);
    expect(questions?.[3]).toMatchObject({
      prompt: "What is held by the subject?",
      options: ["A list of observers", "A list of subjects", "Nothing at all"],
      answer: 1,
    });
  });

  it("renders nothing new: the same questions on the page, and the same slides", () => {
    const asked = (page: string) =>
      [...page.matchAll(/data-q="([^"]+)"/g)].map((m) => m[1]);
    expect(asked(made.html)).toEqual(["obs-1", "obs-2", "obs-3"]);
    expect(made.html).not.toContain("What is held");
    expect(made.html).not.toContain("tells every observer");
    expect(made.html.match(/<section class="slide/g)).toHaveLength(
      checked.slides.length,
    );
  });

  it("counts only the questions of the slides in the tally", () => {
    expect(made.html).toContain(
      "You have answered 0 of the 3 questions so far.",
    );
  });

  it("makes the same page as a deck with no check questions, but for the manifest", () => {
    expect(made.html).toBe(html);
  });

  it("refuses check questions that name no teaching slide, and names each", () => {
    const bad = smallDeck({
      check: CHECK.map((q) => ({ ...q, teaches: "Nowhere" })),
    });
    let error: unknown;
    try {
      renderDeck(bad, clipsFor(bad));
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(BuildError);
    expect((error as BuildError).problems.map((p) => p.where)).toEqual([
      "check question 1",
      "check question 2",
    ]);
  });
});

describe("renderDeck: a page that the checker passes", () => {
  const folders: string[] = [];
  afterEach(async () => {
    await Promise.all(
      folders.splice(0).map((f) => rm(f, { recursive: true, force: true })),
    );
  });

  it("is written with its manifest to a folder, and passes checkItem", async () => {
    const folder = await mkdtemp(join(tmpdir(), "render-deck-"));
    folders.push(folder);
    await writeFile(
      join(folder, "manifest.json"),
      JSON.stringify(manifest, null, 2),
    );
    await writeFile(join(folder, "index.html"), html);
    const result = await checkItem(folder);
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  }, 60_000);

  it("passes checkItem with check questions: a manifest question that its page never asks", async () => {
    const checked = smallDeck({ check: CHECK });
    const rendered = renderDeck(checked, clipsFor(checked));
    const folder = await mkdtemp(join(tmpdir(), "render-deck-"));
    folders.push(folder);
    await writeFile(
      join(folder, "manifest.json"),
      JSON.stringify(rendered.manifest, null, 2),
    );
    await writeFile(join(folder, "index.html"), rendered.html);
    const result = await checkItem(folder);
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  }, 60_000);
});
