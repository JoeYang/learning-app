import { SPEECH_MAX_CHARS, SPEECH_VOICES } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { EDGE_TTS_VOICES } from "../types";
import type {
  CheckQuestionSource,
  DeckSource,
  QuestionSlideSource,
  SlideSource,
} from "../types";
import { figure, questionSlide, slide, table, titleSlide } from "./markup";
import { MAX_WORDS, validateDeck } from "./validate";

/** A question slide with options of one length, so that only what a test changes can be a fault. */
function ask(
  n: number,
  over: Partial<Parameters<typeof questionSlide>[0]> = {},
): QuestionSlideSource {
  return questionSlide({
    id: `obs-${String(n)}`,
    heading: `Question ${String(n)}`,
    stem: "Which one is the claim?",
    options: ["the cat", "the dog", "the emu"],
    answer: n % 3,
    why: "Because of the rule.",
    say: "Have a go at this one.",
    ...over,
  });
}

function deck(
  slides: SlideSource[],
  over: Partial<DeckSource> = {},
): DeckSource {
  return {
    id: "try-deck",
    version: 1,
    title: "Try the deck",
    track: "My track",
    slides,
    ...over,
  };
}

const sound = (): SlideSource[] => [
  titleSlide("A short deck.", "Welcome to the deck."),
  slide("An idea", "<p>Some words.</p>", "Here is an idea."),
  ask(1),
  ask(2),
  ask(3),
];

const messages = (source: DeckSource) =>
  validateDeck(source).map((p) => `${p.where}: ${p.message}`);
const wheres = (source: DeckSource) => validateDeck(source).map((p) => p.where);

/** `n` words, as markup. */
const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");

describe("validateDeck: a sound deck", () => {
  it("has no problem", () => {
    expect(validateDeck(deck(sound()))).toEqual([]);
  });

  it("has no problem with one slide, or with no question", () => {
    expect(validateDeck(deck([titleSlide("x", "Hello.")]))).toEqual([]);
  });

  it("does not change the source", () => {
    const source = deck(sound());
    const before = JSON.stringify(source);
    validateDeck(source);
    expect(JSON.stringify(source)).toBe(before);
  });
});

describe("validateDeck: slides and narration", () => {
  it("refuses a deck with no slides", () => {
    expect(messages(deck([]))).toEqual([
      "deck: the deck has no slides. Add a title slide and some slides.",
    ]);
  });

  it.each([
    ["an empty text", ""],
    ["spaces and a new line", "  \n "],
  ])("refuses %s as narration, and names the slide", (_name, say) => {
    const slides = sound();
    slides[1] = slide("An idea", "<p>Some words.</p>", say);
    expect(messages(deck(slides))).toEqual([
      "slide 2: no narration. Every slide has a text that the voice reads.",
    ]);
  });

  it("refuses narration that is missing on a teaching slide", () => {
    const slides = sound();
    slides[1] = {
      ...slide("An idea", "<p>x</p>", "x"),
      say: undefined,
    } as unknown as SlideSource;
    expect(wheres(deck(slides))).toEqual(["slide 2"]);
  });

  it("needs no narration on a question slide: question slides are not spoken", () => {
    const slides = sound();
    const silent = ask(1);
    delete silent.say;
    slides[2] = silent;
    expect(validateDeck(deck(slides))).toEqual([]);
  });

  it("does not check a question slide's leftover say, since nobody hears it", () => {
    const slides = sound();
    slides[2] = ask(1, { say: "50% of the 49ers & co." });
    slides[3] = ask(2, { say: "" });
    expect(validateDeck(deck(slides))).toEqual([]);
  });

  it("accepts narration of exactly the cap, and refuses one character more", () => {
    const at = (n: number) => {
      const slides = sound();
      slides[1] = slide("An idea", "<p>Words.</p>", "a".repeat(n));
      return slides;
    };
    expect(validateDeck(deck(at(SPEECH_MAX_CHARS)))).toEqual([]);
    expect(messages(deck(at(SPEECH_MAX_CHARS + 1)))).toEqual([
      `slide 2: the narration is ${String(SPEECH_MAX_CHARS + 1)} characters, and the voice takes at most ${String(SPEECH_MAX_CHARS)}. Shorten it.`,
    ]);
  });

  it.each([
    ["a percent sign", "It was 50% of them.", "%"],
    ["an at sign", "Write to me@home.", "@"],
    ["a less-than sign", "If a < b then c.", "<"],
    ["an ampersand", "Salt & pepper.", "&"],
    ["an emoji", "Well done 🎉 today.", "🎉"],
    ["a slash", "He and/or she.", "/"],
    ["an equals sign", "One plus one = two.", "="],
    ["a star", "A *key* idea.", "*"],
  ])("refuses narration with %s", (_name, say, symbol) => {
    const slides = sound();
    slides[1] = slide("An idea", "<p>Words.</p>", say);
    expect(messages(deck(slides))).toEqual([
      `slide 2: the narration has ${symbol}, which a voice reads badly. Write them as words.`,
    ]);
  });

  it("lists each odd symbol once, and says when there are more", () => {
    const slides = sound();
    slides[1] = slide("An idea", "<p>x</p>", "50% 50% @ # $ ^ * = + / ~ |");
    const [problem] = validateDeck(deck(slides));
    expect(problem?.message).toMatch(/has % @ # \$ \^ \* = \+ and more,/);
  });

  it("accepts every mark that is allowed, digits, accented letters and new lines", () => {
    const slides = sound();
    slides[1] = slide(
      "An idea",
      "<p>Words.</p>",
      "Lesson 12, part 3: it's (really) well-known; what? Yes! “Quoted” 'no' – and — fine.\nCiao, è una città. Ça va?",
    );
    expect(validateDeck(deck(slides))).toEqual([]);
  });

  it("refuses a slide that has a kind that does not exist", () => {
    const slides = sound();
    slides[1] = { kind: "poster", say: "Hi." } as unknown as SlideSource;
    expect(messages(deck(slides))[0]).toMatch(
      /^slide 2: the slide kind "poster" is not title, content or question/,
    );
  });

  it("reports every fault of every slide, in the order of the slides", () => {
    const slides = sound();
    slides[0] = titleSlide("x", "");
    slides[1] = slide("An idea", "<p>x</p>", "50%");
    expect(wheres(deck(slides))).toEqual(["slide 1", "slide 2"]);
  });
});

describe("validateDeck: the words on a slide", () => {
  const withBody = (html: string) => {
    const slides = sound();
    slides[1] = slide("An idea", html, "Here is an idea.");
    return deck(slides);
  };

  it(`accepts ${String(MAX_WORDS)} visible words and refuses one more`, () => {
    // the heading, An idea, is two words of the slide, so the body holds the rest
    expect(validateDeck(withBody(`<p>${words(MAX_WORDS - 2)}</p>`))).toEqual(
      [],
    );
    expect(messages(withBody(`<p>${words(MAX_WORDS - 1)}</p>`))).toEqual([
      "slide 2: 91 words on the slide, and the most is 90. The voice can carry the rest: move words into the narration.",
    ]);
  });

  it("does not count tags or a drawing", () => {
    const svg = `<svg viewBox="0 0 1 1"><text>${words(200)}</text></svg>`;
    expect(validateDeck(withBody(`<p>${words(10)}</p>${svg}`))).toEqual([]);
    expect(
      validateDeck(withBody(`<p><b>${words(10)}</b></p>`.repeat(5))),
    ).toEqual([]);
  });

  it("counts the cells of a table as words", () => {
    const cells = Array.from({ length: 50 }, () => ["one", "two"]);
    expect(
      messages(withBody(table(1, "A table.", ["A", "B"], cells)))[0],
    ).toMatch(/^slide 2: 10\d words on the slide/);
  });

  it("counts the abstract of the title slide", () => {
    const slides = sound();
    slides[0] = titleSlide(words(91), "Welcome.");
    expect(wheres(deck(slides))).toEqual(["slide 1"]);
  });

  it("counts the stem and the options of a question, and the figure", () => {
    const slides = sound();
    slides[2] = ask(1, {
      stem: words(40),
      figure: `<p>${words(30)}</p>`,
      options: [words(15), words(5) + "!", words(6) + "?"],
    });
    expect(wheres(deck(slides))).toEqual(["slide 3"]);
  });

  it("does not count the why of a question, which shows only after the answer", () => {
    const slides = sound();
    slides[2] = ask(1, { why: words(95) });
    expect(validateDeck(deck(slides))).toEqual([]);
  });
});

describe("validateDeck: the questions", () => {
  const withQuestion = (over: Parameters<typeof ask>[1]) => {
    const slides = sound();
    slides[2] = ask(1, over);
    return deck(slides);
  };

  it.each([
    ["two options", ["a", "b"]],
    ["six options", ["a", "b", "c", "d", "e", "f"]],
    ["options that repeat", ["a", "b", "a"]],
    ["an empty option", ["a", "b", ""]],
  ])("refuses a question with %s, and names the slide", (_name, options) => {
    const found = validateDeck(withQuestion({ options, answer: 0 }));
    expect(found).toHaveLength(1);
    expect(found[0]?.where).toBe("slide 3");
    expect(found[0]?.message).toMatch(/3 to 5 different options/);
  });

  it.each([3, 4, 5])("accepts %s options", (count) => {
    const options = Array.from(
      { length: count },
      (_, i) => `option ${String(i)}`,
    );
    expect(validateDeck(withQuestion({ options, answer: 0 }))).toEqual([]);
  });

  it.each([3, -1, 1.5])(
    "refuses the answer %s, which is not an option",
    (answer) => {
      const [problem] = validateDeck(withQuestion({ answer }));
      expect(problem?.where).toBe("slide 3");
      expect(problem?.message).toMatch(/is not the index of an option/);
    },
  );

  it("refuses a question with no why", () => {
    const [problem] = validateDeck(withQuestion({ why: "  " }));
    expect(problem?.where).toBe("slide 3");
    expect(problem?.message).toMatch(/no "why"/);
  });

  it("refuses an id that is not a slug", () => {
    const [problem] = validateDeck(withQuestion({ id: "Obs 1" }));
    expect(problem?.message).toMatch(/is not a slug/);
  });

  it("refuses an id that is used twice, and names the later slide", () => {
    const slides = sound();
    slides[3] = ask(2, { id: "obs-1" });
    const [problem] = validateDeck(deck(slides));
    expect(problem?.where).toBe("slide 4");
    expect(problem?.message).toMatch(/already used by slide 3/);
  });

  it("refuses a question with no text", () => {
    const [problem] = validateDeck(withQuestion({ stem: "<p></p>" }));
    expect(problem?.message).toMatch(/no text/);
  });

  it("refuses a question that is not made of the right parts", () => {
    const slides = sound();
    slides[2] = {
      kind: "question",
      say: "Hi.",
      heading: "x",
      figure: "",
    } as unknown as SlideSource;
    expect(() => validateDeck(deck(slides))).not.toThrow();
    expect(validateDeck(deck(slides)).length).toBeGreaterThan(0);
  });

  describe("with 3 or more questions", () => {
    const three = (specs: Parameters<typeof ask>[1][]) => {
      const slides = specs.map((spec, i) => ask(i + 1, spec));
      return deck([titleSlide("x", "Hello."), ...slides]);
    };
    const equal = ["aaaaaa", "bbbbbb", "cccccc"];

    it("refuses the right answer in the same place every time", () => {
      expect(
        messages(
          three([
            { answer: 1, options: equal },
            { answer: 1, options: equal },
            { answer: 1, options: equal },
          ]),
        ),
      ).toEqual([
        "questions: the right answer is always the option at index 1. Mix them, so that the key cannot be guessed.",
      ]);
    });

    it("refuses a right answer that is the longest option in most questions", () => {
      const long = (answer: number) => ({
        answer,
        options: ["aaa", "bbb", "ccc"].map((o, i) =>
          i === answer ? `${o} and more words` : o,
        ),
      });
      expect(
        messages(three([long(0), long(1), { answer: 2, options: equal }])),
      ).toEqual([
        "questions: the right answer is the longest option in 2 of 3 questions. Make the wrong options as long as the right one.",
      ]);
    });

    it("accepts a mix", () => {
      expect(
        validateDeck(
          three([
            { answer: 0, options: equal },
            { answer: 1, options: equal },
            { answer: 2, options: equal },
          ]),
        ),
      ).toEqual([]);
    });

    it("does not look for a pattern in two questions", () => {
      expect(
        validateDeck(
          three([
            { answer: 1, options: equal },
            { answer: 1, options: equal },
          ]),
        ),
      ).toEqual([]);
    });
  });
});

describe("validateDeck: figures", () => {
  const withFigures = (...numbers: number[]) => {
    const slides = sound();
    numbers.forEach((n, i) => {
      slides[1 + (i % 2)] =
        i % 2 === 0
          ? slide(
              "An idea",
              figure("<svg></svg>", n, "A caption."),
              "Here is an idea.",
            )
          : ask(1, { figure: figure("<svg></svg>", n, "A caption.") });
    });
    return deck(slides);
  };

  it("accepts figures numbered 1, 2, 3 in order", () => {
    expect(validateDeck(withFigures(1))).toEqual([]);
    expect(validateDeck(withFigures(1, 2))).toEqual([]);
  });

  it("refuses figures that are numbered 1 and 3", () => {
    expect(messages(withFigures(1, 3))).toEqual([
      "figures: figures are numbered 1, 3, and they must be numbered 1 to 2 in order.",
    ]);
  });

  it("refuses figures that start at 2, repeat or go back", () => {
    expect(wheres(withFigures(2))).toEqual(["figures"]);
    expect(wheres(withFigures(1, 1))).toEqual(["figures"]);
  });
});

describe("validateDeck: the voice", () => {
  it.each(SPEECH_VOICES)("accepts the voice %s", (voice) => {
    expect(validateDeck(deck(sound(), { voice }))).toEqual([]);
  });

  it("accepts no voice, and the route's default is used", () => {
    expect(validateDeck(deck(sound()))).toEqual([]);
  });

  it.each(["Bob", "olivia", ""])(
    "refuses the voice %j, and lists the voices",
    (voice) => {
      expect(messages(deck(sound(), { voice }))).toEqual([
        `deck: the voice ${JSON.stringify(voice)} is not one of ${SPEECH_VOICES.join(", ")}.`,
      ]);
    },
  );
});

describe("validateDeck: the engine", () => {
  it.each(EDGE_TTS_VOICES)("accepts the edge-tts voice %s", (voice) => {
    expect(validateDeck(deck(sound(), { engine: "edge-tts", voice }))).toEqual(
      [],
    );
  });

  it("accepts the edge-tts engine with no voice, and polly named out loud", () => {
    expect(validateDeck(deck(sound(), { engine: "edge-tts" }))).toEqual([]);
    expect(
      validateDeck(deck(sound(), { engine: "polly", voice: "Olivia" })),
    ).toEqual([]);
  });

  it("refuses a Polly voice with the edge-tts engine, and an edge-tts voice with Polly, before any speech", () => {
    expect(
      messages(deck(sound(), { engine: "edge-tts", voice: "Olivia" })),
    ).toEqual([
      `deck: the voice "Olivia" is not one of ${EDGE_TTS_VOICES.join(", ")}, the voices of the edge-tts engine.`,
    ]);
    expect(messages(deck(sound(), { voice: "en-GB-RyanNeural" }))).toEqual([
      `deck: the voice "en-GB-RyanNeural" is not one of ${SPEECH_VOICES.join(", ")}.`,
    ]);
  });

  it("refuses an engine that is not known", () => {
    expect(
      messages(deck(sound(), { engine: "azure" as unknown as "polly" })),
    ).toEqual(['deck: the engine "azure" is not one of polly, edge-tts.']);
  });
});

describe("validateDeck: the manifest that the deck would make", () => {
  const first = (source: DeckSource) => validateDeck(source)[0];

  it.each([
    ["an id that is not a slug", { id: "Try Deck" }, "id"],
    ["a title that is blank", { title: "  " }, "title"],
    ["a title that is too long", { title: "t".repeat(121) }, "title"],
    ["a track that is too long", { track: "t".repeat(61) }, "track"],
    ["a version of 0", { version: 0 }, "version"],
    ["a version that is not whole", { version: 1.5 }, "version"],
  ])("refuses %s, before anything is spoken", (_name, over, field) => {
    const found = validateDeck(deck(sound(), over));
    expect(found).toHaveLength(1);
    expect(found[0]?.where).toBe("deck");
    expect(found[0]?.message.startsWith(`${field}:`)).toBe(true);
  });

  it("refuses a question whose text is too long for the manifest, and names the slide", () => {
    const slides = sound();
    slides[3] = ask(2, { stem: `<p>${"w".repeat(501)}</p>` });
    const found = validateDeck(deck(slides));
    expect(found).toHaveLength(1);
    expect(found[0]?.where).toBe("slide 4");
    expect(found[0]?.message).toMatch(/question's text is too long/);
  });

  it("refuses an option that is too long for the manifest", () => {
    const slides = sound();
    slides[2] = ask(1, { options: ["a".repeat(201), "b", "c"] });
    expect(first(deck(slides))?.message).toMatch(
      /question's option is too long/,
    );
    expect(first(deck(slides))?.where).toBe("slide 3");
  });

  it("refuses a why that is too long for the manifest", () => {
    const slides = sound();
    slides[2] = ask(1, { why: "w".repeat(501) });
    expect(first(deck(slides))?.message).toMatch(/question's why is too long/);
  });

  it("refuses more than 30 questions", () => {
    const slides: SlideSource[] = [titleSlide("x", "Hello.")];
    for (let i = 1; i <= 31; i++) slides.push(ask(i));
    const found = validateDeck(deck(slides));
    expect(found.some((p) => p.message.includes("too many questions"))).toBe(
      true,
    );
  });

  it("does not report a fault twice that the question rules already report", () => {
    const slides = sound();
    slides[2] = ask(1, { answer: 9, why: "", id: "Bad Id" });
    const found = validateDeck(deck(slides));
    expect(found).toHaveLength(3);
    expect(new Set(found.map((p) => p.message)).size).toBe(3);
  });
});

describe("validateDeck: the slide that a question names as its teacher", () => {
  const taught = (
    teaches: string,
    extra: SlideSource[] = [],
  ): SlideSource[] => [
    titleSlide("A short deck.", "Welcome to the deck."),
    slide("The rule", "<p>Some words.</p>", "Here is the rule."),
    ...extra,
    ask(1, { teaches }),
    ask(2),
    ask(3),
  ];

  it("passes a question that names a teaching slide before it", () => {
    expect(validateDeck(deck(taught("The rule")))).toEqual([]);
  });

  it("refuses a heading that no slide before the question has, and names the slide", () => {
    expect(validateDeck(deck(taught("No such slide")))).toEqual([
      {
        where: "slide 3",
        message:
          'teaches "No such slide", but no teaching slide before this question has that heading. Name the heading of a slide made with slide(), earlier in the deck.',
      },
    ]);
  });

  it("refuses a teaching slide that comes after the question", () => {
    const slides: SlideSource[] = [
      titleSlide("A short deck.", "Welcome to the deck."),
      ask(1, { teaches: "Later" }),
      slide("Later", "<p>Some words.</p>", "Here it is."),
      ask(2),
      ask(3),
    ];
    expect(validateDeck(deck(slides)).map((p) => p.where)).toEqual(["slide 2"]);
  });

  it("refuses a heading that two teaching slides share, since the link would be a guess", () => {
    const found = validateDeck(
      deck(taught("The rule", [slide("The rule", "<p>More.</p>", "More.")])),
    );
    expect(found).toEqual([
      {
        where: "slide 4",
        message:
          'teaches "The rule", but 2 teaching slides before this question have that heading. Give them different headings.',
      },
    ]);
  });

  it("refuses the heading of a question slide: only a teaching slide teaches", () => {
    const slides: SlideSource[] = [
      titleSlide("A short deck.", "Welcome to the deck."),
      slide("The rule", "<p>Some words.</p>", "Here is the rule."),
      ask(1),
      ask(2, { teaches: "Question 1" }),
      ask(3),
    ];
    expect(validateDeck(deck(slides)).map((p) => p.where)).toEqual(["slide 4"]);
  });
});

describe("validateDeck: check questions, which no slide shows", () => {
  /** A check question that teaches the slide "An idea" of `sound()`. */
  const checkQ = (
    n: number,
    over: Partial<CheckQuestionSource> = {},
  ): CheckQuestionSource => ({
    id: `chk-${String(n)}`,
    stem: "Which one is the claim?",
    options: ["the cat", "the dog", "the emu"],
    answer: n % 3,
    why: "Because of the rule.",
    teaches: "An idea",
    ...over,
  });
  const withCheck = (...check: CheckQuestionSource[]) =>
    deck(sound(), { check });
  const equal = ["aaaaaa", "bbbbbb", "cccccc"];

  it("has no problem with check questions that name a teaching slide", () => {
    expect(validateDeck(withCheck(checkQ(4), checkQ(5)))).toEqual([]);
  });

  it("has no problem with an empty list, or with none", () => {
    expect(validateDeck(withCheck())).toEqual([]);
    expect(validateDeck(deck(sound()))).toEqual([]);
  });

  it("accepts a teaching slide that comes after every question slide", () => {
    const slides = [...sound(), slide("Late", "<p>More.</p>", "Here is more.")];
    expect(
      validateDeck(deck(slides, { check: [checkQ(4, { teaches: "Late" })] })),
    ).toEqual([]);
  });

  it("does not count the words of a check question: no slide shows it", () => {
    const stem = `<p>${words(MAX_WORDS + 10)}</p>`;
    expect(validateDeck(withCheck(checkQ(4, { stem })))).toEqual([]);
  });

  it("does not change the source", () => {
    const source = withCheck(checkQ(4));
    const before = JSON.stringify(source);
    validateDeck(source);
    expect(JSON.stringify(source)).toBe(before);
  });

  describe("the rules of a question, named by the check question", () => {
    it.each([
      ["two options", { options: ["a", "b"], answer: 0 }, /3 to 5 different/],
      ["an answer past the options", { answer: 3 }, /not the index/],
      ["no why", { why: " " }, /no "why"/],
      ["an id that is not a slug", { id: "Chk 4" }, /is not a slug/],
      ["no text", { stem: "<p></p>" }, /no text/],
    ])("refuses %s", (_name, over, message) => {
      const found = validateDeck(withCheck(checkQ(4, over)));
      expect(found).toHaveLength(1);
      expect(found[0]?.where).toBe("check question 1");
      expect(found[0]?.message).toMatch(message);
    });

    it("counts the check questions from 1 in their own list", () => {
      expect(wheres(withCheck(checkQ(4), checkQ(5, { answer: 7 })))).toEqual([
        "check question 2",
      ]);
    });

    it("refuses an id that a slide question has, and says which slide", () => {
      expect(messages(withCheck(checkQ(4, { id: "obs-2" })))).toEqual([
        'check question 1: the question id "obs-2" is already used by slide 4. Ids are unique.',
      ]);
    });

    it("refuses an id that another check question has", () => {
      expect(
        messages(withCheck(checkQ(4), checkQ(5, { id: "chk-4" }))),
      ).toEqual([
        'check question 2: the question id "chk-4" is already used by check question 1. Ids are unique.',
      ]);
    });

    it("does not throw on something that is not a question", () => {
      const source = withCheck(null as unknown as CheckQuestionSource);
      expect(() => validateDeck(source)).not.toThrow();
      expect(wheres(source).length).toBeGreaterThan(0);
      expect(new Set(wheres(source))).toEqual(new Set(["check question 1"]));
    });
  });

  describe("the slide that a check question teaches", () => {
    it("refuses a heading that no teaching slide has, and names the check question", () => {
      expect(
        validateDeck(withCheck(checkQ(4, { teaches: "Nowhere" }))),
      ).toEqual([
        {
          where: "check question 1",
          message:
            'teaches "Nowhere", but no teaching slide of the deck has that heading. Name the heading of a slide made with slide().',
        },
      ]);
    });

    it("refuses a heading that two teaching slides share", () => {
      const slides = [
        ...sound(),
        slide("An idea", "<p>Again.</p>", "Here it is again."),
      ];
      expect(validateDeck(deck(slides, { check: [checkQ(4)] }))).toEqual([
        {
          where: "check question 1",
          message:
            'teaches "An idea", but 2 teaching slides have that heading. Give them different headings.',
        },
      ]);
    });

    it("refuses the heading of a question slide: only a teaching slide teaches", () => {
      expect(wheres(withCheck(checkQ(4, { teaches: "Question 1" })))).toEqual([
        "check question 1",
      ]);
    });

    it("refuses a check question that names no slide, since it has none of its own", () => {
      const source = withCheck(checkQ(4, { teaches: undefined as never }));
      expect(validateDeck(source)).toEqual([
        {
          where: "check question 1",
          message:
            "a check question names the slide that teaches it. Add teaches, with the heading of a slide made with slide().",
        },
      ]);
    });
  });

  describe("the key rules count every question, slide or check", () => {
    const slidesWith = (...answers: number[]) => [
      titleSlide("A short deck.", "Welcome to the deck."),
      slide("An idea", "<p>Some words.</p>", "Here is an idea."),
      ...answers.map((answer, i) => ask(i + 1, { answer, options: equal })),
    ];

    it("looks for a pattern across both kinds: 2 + 1 questions that share a key", () => {
      const source = deck(slidesWith(1, 1), {
        check: [checkQ(3, { answer: 1, options: equal })],
      });
      expect(messages(source)).toEqual([
        "questions: the right answer is always the option at index 1. Mix them, so that the key cannot be guessed.",
      ]);
    });

    it("does not look for a pattern in two questions of both kinds", () => {
      const source = deck(slidesWith(1), {
        check: [checkQ(3, { answer: 1, options: equal })],
      });
      expect(validateDeck(source)).toEqual([]);
    });

    it("counts the longest right answer across both kinds", () => {
      const long = (answer: number) => ({
        answer,
        options: ["aaa", "bbb", "ccc"].map((o, i) =>
          i === answer ? `${o} and more words` : o,
        ),
      });
      const source = deck(
        [
          titleSlide("A short deck.", "Welcome to the deck."),
          slide("An idea", "<p>Some words.</p>", "Here is an idea."),
          ask(1, long(0)),
        ],
        {
          check: [checkQ(2, long(1)), checkQ(3, { answer: 2, options: equal })],
        },
      );
      expect(messages(source)).toEqual([
        "questions: the right answer is the longest option in 2 of 3 questions. Make the wrong options as long as the right one.",
      ]);
    });
  });

  describe("the manifest that the deck would make", () => {
    it("refuses a check question whose text is too long, and names it", () => {
      const found = validateDeck(
        withCheck(checkQ(4, { stem: `<p>${"w".repeat(501)}</p>` })),
      );
      expect(found).toHaveLength(1);
      expect(found[0]?.where).toBe("check question 1");
      expect(found[0]?.message).toMatch(/question's text is too long/);
    });

    it("refuses an option that is too long, and names the second check question", () => {
      const found = validateDeck(
        withCheck(
          checkQ(4),
          checkQ(5, { options: ["a".repeat(201), "b", "c"] }),
        ),
      );
      expect(found.map((p) => p.where)).toEqual(["check question 2"]);
    });

    it("refuses more than 30 questions of both kinds together", () => {
      const slides: SlideSource[] = [
        titleSlide("x", "Hello."),
        slide("An idea", "<p>Some words.</p>", "Here is an idea."),
      ];
      for (let i = 1; i <= 20; i++) slides.push(ask(i));
      const check = Array.from({ length: 11 }, (_, i) => checkQ(i + 21));
      const found = validateDeck(deck(slides, { check }));
      expect(found.map((p) => p.where)).toEqual(["deck"]);
      expect(found[0]?.message).toMatch(/too many questions/);
    });
  });

  it("refuses a check that is not a list", () => {
    const source = deck(sound(), {
      check: "no questions" as unknown as CheckQuestionSource[],
    });
    expect(validateDeck(source)).toEqual([
      {
        where: "deck",
        message:
          "check is not a list. Give a list of check questions, or leave it out.",
      },
    ]);
  });
});
