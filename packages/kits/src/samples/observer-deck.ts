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
  type DeckSource,
} from "@joes-learning-app/kits";

/**
 * A sample narrated deck: the Observer pattern in 7 slides. Copy it to `content/src/<id>.ts`,
 * change the text, and build it with `npm run build-item content/src/<id>.ts`. It shows every
 * helper of a deck: a title slide, teaching slides with an environment, a figure with an inline
 * drawing, a table, steps, columns and code, and two questions that mark themselves.
 *
 * Every slide has its own narration (`say`): the text that the voice reads, which is not the text
 * on the slide. Write numbers as you would say them, and use no symbol that a voice reads badly.
 */

/** One subject with three observers, drawn with the classes of `deck.css` so that it follows the theme. */
const OBSERVERS = `<svg viewBox="0 0 360 110" width="360" role="img" aria-label="One subject with a line to each of three observers">
<rect class="part on" x="130" y="2" width="100" height="30"/><text x="180" y="22" text-anchor="middle">Subject</text>
<line class="line" x1="160" y1="32" x2="60" y2="74"/><line class="line" x1="180" y1="32" x2="180" y2="74"/><line class="line" x1="200" y1="32" x2="300" y2="74"/>
<rect class="part" x="10" y="74" width="100" height="30"/><text x="60" y="94" text-anchor="middle">Observer</text>
<rect class="part" x="130" y="74" width="100" height="30"/><text x="180" y="94" text-anchor="middle">Observer</text>
<rect class="part" x="250" y="74" width="100" height="30"/><text x="300" y="94" text-anchor="middle">Observer</text>
</svg>`;

const deck: DeckSource = {
  id: "observer-deck",
  version: 1,
  title: "The Observer pattern",
  track: "Java design patterns",
  slides: [
    titleSlide(
      "A subject keeps a list of observers and tells each one when it changes. This deck shows the idea, with two questions.",
      "This short deck is about the Observer pattern. Listen to each slide, then answer the two questions.",
    ),
    slide(
      "The idea",
      env(
        "definition",
        `A ${hl("subject")} keeps a list of observers, and tells each one when its state changes.`,
        { number: 1, title: "Observer pattern" },
      ) +
        figure(
          OBSERVERS,
          1,
          "One subject, and three observers that it will tell.",
        ),
      "The Observer pattern has a subject and some observers. The subject keeps a list of its observers. When its state changes, it tells every one of them.",
    ),
    slide(
      "The two roles",
      table(
        1,
        "What each role does.",
        ["Role", "Its job"],
        [
          ["Subject", "keeps the list, and sends the news"],
          ["Observer", "waits for the news, and reacts to it"],
        ],
      ) +
        env(
          "note",
          "The subject does not need to know what an observer does with the news.",
        ),
      "There are two roles. The subject keeps the list and sends the news. An observer waits for the news and reacts to it. The subject does not need to know what each observer does.",
    ),
    questionSlide({
      id: "observer-1",
      heading: "Who is told?",
      stem: "Who is told when the subject changes?",
      options: [
        "Every observer in its list",
        "Only the first observer",
        "Nobody",
      ],
      answer: 0,
      why: "The subject tells every observer that it holds, so each one can react.",
      say: "Who is told when the subject changes? Tap the answer that you think is right.",
    }),
    slide(
      "How it works",
      cols(
        steps([
          "An observer attaches itself to the subject.",
          "The subject changes.",
          "The subject calls notify.",
          "Each observer reads the new state.",
        ]),
        code(
          "subject.attach(observer);\nsubject.setState(7);\n// notify runs inside setState",
        ),
      ),
      "Here is how it works. First an observer attaches itself to the subject. Then the subject changes, and it calls notify. Each observer then reads the new state.",
    ),
    slide(
      "An example",
      env(
        "example",
        "A news site is the subject. Each reader who follows it is an observer. When a story is published, every reader is told.",
        { number: 2 },
      ),
      "Think of a news site. The site is the subject, and each reader who follows it is an observer. When a new story is published, every reader is told.",
    ),
    questionSlide({
      id: "observer-2",
      heading: "What does an observer do?",
      stem: "What does an observer do when it is told?",
      options: [
        "It deletes the subject",
        "It stops all the other observers",
        "It reads the new state and reacts",
      ],
      answer: 2,
      why: "An observer reads the new state, and does whatever it needs to do.",
      say: "What does an observer do when it is told? Tap the answer that you think is right.",
      layout: "stacked",
    }),
  ],
};

export default deck;
