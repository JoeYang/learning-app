import type { ListenSource } from "@joes-learning-app/kits";

/**
 * A sample listen: the Observer pattern in 3 chapters, with 2 questions. Copy it to
 * `content/src/<id>.ts`, change the text, and build it with `npm run build-item content/src/<id>.ts`.
 *
 * A listen is one audio file. Each chapter is spoken, and the chapters are joined, with the start of
 * each in the manifest. A chapter may be longer than a deck slide: its text is cut at the ends of
 * sentences into pieces that the voice takes. The questions are plain text.
 */
const listen: ListenSource = {
  id: "observer-listen",
  version: 1,
  title: "The Observer pattern",
  track: "Java design patterns",
  chapters: [
    {
      title: "The idea",
      text: "The Observer pattern has two roles, a subject and some observers. The subject keeps a list of its observers. When the state of the subject changes, it tells every observer in the list. This lets many parts of a program follow one thing without the subject knowing what any of them do.",
    },
    {
      title: "How it works",
      text: "An observer starts by attaching itself to the subject. Later the subject changes, and it calls a method that is often named notify. Notify goes through the list and calls each observer. Each observer then reads the new state from the subject, or from the message it was sent, and reacts in its own way.",
    },
    {
      title: "An example",
      text: "Think of a news site. The site is the subject, and each reader who follows it is an observer. When a new story is published, every reader is told. The site does not need to know whether a reader will open the story, save it or ignore it.",
    },
  ],
  questions: [
    {
      id: "observer-1",
      prompt: "Who is told when the subject changes?",
      options: [
        "Every observer in its list",
        "Only the first observer",
        "Nobody",
      ],
      answer: 0,
      why: "The subject tells every observer that it holds, so each one can react.",
    },
    {
      id: "observer-2",
      prompt: "What does an observer do when it is told?",
      options: [
        "It deletes the subject",
        "It stops all the other observers",
        "It reads the new state and reacts",
      ],
      answer: 2,
      why: "An observer reads the new state, and does whatever it needs to do.",
    },
  ],
};

export default listen;
