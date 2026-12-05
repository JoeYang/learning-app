import { mp3Info } from "../narration/mp3";
import type { Clip } from "../narration/narrate";
import { silentMp3 } from "../templates/silent-mp3";
import {
  code,
  cols,
  env,
  figure,
  hl,
  questionSlide,
  slide,
  steps,
  table,
  titleSlide,
} from "../deck/markup";
import type { DeckSource } from "../types";

/** A drawing of three boxes, for a slide that holds a figure. */
const BOXES =
  '<svg viewBox="0 0 300 40" width="300" role="img" aria-label="Three boxes"><rect class="part on" x="1" y="1" width="98" height="38"/><rect class="part" x="101" y="1" width="98" height="38"/><rect class="part" x="201" y="1" width="98" height="38"/></svg>';

/**
 * A small deck for tests, with every kind of slide: a title, teaching slides that use a
 * figure, steps, a table, columns, code and a definition, and three questions that sit above
 * their figure, beside it and beside a wide one. It passes `validateDeck`.
 */
export function smallDeck(over: Partial<DeckSource> = {}): DeckSource {
  return {
    id: "small-deck",
    version: 1,
    title: "A small deck",
    track: "Test track",
    slides: [
      titleSlide(
        "A subject keeps a list of observers and tells each one when it changes.",
        "This short deck is about one idea. Listen, then answer the questions.",
      ),
      slide(
        "The idea",
        env(
          "definition",
          `A ${hl("subject")} tells its observers when it changes.`,
          { number: 1, title: "Subject" },
        ) + figure(BOXES, 1, "One subject and two observers."),
        "A subject keeps a list of observers. When it changes, it tells each one.",
      ),
      questionSlide({
        id: "obs-1",
        heading: "Who is told?",
        stem: "Who is told when the subject changes?",
        options: ["The observers", "The subject", "Nobody"],
        answer: 0,
        why: "The subject notifies every observer it holds.",
        say: "Who is told when the subject changes? Pick one.",
        figure: figure(BOXES, 2, "The list of the subject."),
        beside: true,
      }),
      slide(
        "How it is used",
        table(
          1,
          "Two roles.",
          ["Role", "Job"],
          [
            ["Subject", "keeps the list"],
            ["Observer", "reacts"],
          ],
        ) +
          steps([
            "Add an observer.",
            "Change the subject.",
            "Each observer reacts.",
          ]),
        "There are two roles. The subject keeps the list, and an observer reacts.",
      ),
      questionSlide({
        id: "obs-2",
        heading: "What does an observer do?",
        stem: "What does an observer do when it is told?",
        options: [
          "It deletes the subject",
          "It reads the new state",
          "It ignores the message entirely",
        ],
        answer: 1,
        why: "The observer reads the new state from the subject.",
        say: "What does an observer do when it is told? Pick one.",
        figure: BOXES,
        beside: "wide",
      }),
      slide(
        "In code",
        cols(
          code("subject.attach(observer);\nsubject.notify();"),
          "<p>Attach first, then notify.</p>",
          { narrow: true },
        ),
        "In code, you attach an observer, then call notify.",
      ),
      questionSlide({
        id: "obs-3",
        heading: "Which order?",
        stem: "Which call comes first?",
        options: ["notify", "detach", "attach"],
        answer: 2,
        why: "An observer is attached before anything is notified.",
        say: "Which call comes first? Pick one.",
        layout: "inline",
      }),
    ],
    ...over,
  };
}

/** A clip of silent sound for each slide, a second and a bit longer for each slide. */
export function clipsFor(deck: DeckSource, extra = 0): Clip[] {
  return deck.slides.map((_slide, i) => {
    const bytes = silentMp3(1 + i * 0.5 + extra);
    return { bytes, seconds: mp3Info(bytes).seconds };
  });
}
