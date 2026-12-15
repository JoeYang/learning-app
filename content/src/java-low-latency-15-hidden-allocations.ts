import {
  code,
  env,
  hl,
  questionSlide,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  javaSnippet,
  principle,
  rule,
} from "./java-low-latency/common";

/**
 * Session 15 of the Java for low-latency trading course: the allocations with no "new" in sight.
 * Principle: an allocation you cannot see is still garbage, so read each line for the object it
 * makes, then prove there is none. Rules: arguments are built first, a lambda that captures, the
 * iterator of a loop, the copied enum array, the stack trace of an exception, and why the
 * compiler's help is no promise. Cases: a handler with four hidden allocations, and the test that
 * proves the fix. Session 4 covered boxing and strings; this one covers the rest. It charges the
 * budget row "Headroom for the tail". Every fact is in `java-low-latency/sources-14-16.md`; the
 * Java is in `java/lowlatency/hidden`.
 */

const NOISY = "lowlatency/hidden/NoisyHandler.java";
const PROOF = "lowlatency/hidden/Proof.java";

const SRC_RUN = `<span class="small">Measured on Java 25, default settings</span>`;
const SRC_JLS = `<span class="small">Java Language Specification, Java SE 25</span>`;
const SRC_DOC = `<span class="small">Throwable, Java 25 API documentation</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  args: "Arguments are built first",
  lambda: "A lambda that captures",
  loop: "A loop can make an iterator",
  values: "An enum copies its list",
  exception: "An exception records the stack",
  compiler: "The compiler may help, or not",
  review: "Four lines, five objects",
  proof: "The test that proves it",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-15-hidden-allocations",
  version: 1,
  title: "Hidden allocations",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 15. A handler can allocate on every line and never say new. Log calls, lambdas, loops, enums and exceptions: how to see the object each one makes, and how to prove there is none. Facts are from the sources named.",
      "Welcome to session fifteen, on hidden allocations. A message handler can allocate on almost every line and never use the word new. Session four covered boxing and strings. This session covers the rest: log calls that are switched off, lambdas, loops, enums and exceptions. Then it reviews one handler line by line, and shows the test that proves the fix. Five questions follow.",
    ),

    principle(
      "No new in sight",
      `<p>Session 3 showed that garbage is latency you owe later. So you search the handler for the word new, and find none.</p>` +
        `<p>It still allocates. Java makes objects for you: to pass arguments, to run a loop, to keep a lambda's values.</p>` +
        `<p>The line looks free. The collector disagrees.</p>`,
      "Session three showed that garbage on the hot path is latency you owe later. So you search the message handler for the word new, and you find none. It still allocates. The language makes objects on your behalf: an array to pass arguments in, an object to run a loop, an object to hold the values a lambda uses. The line looks free, and the collector disagrees. This session is about learning to see those objects when you read the code.",
    ),
    principle(
      "Read for the object",
      `<p>${hl("Read each line for the object it makes. Then prove with a test that the handler makes none.")}</p>` +
        `<p>This session charges the row Headroom for the tail: 3 µs. The budget is made up.</p>` +
        `<p>Reading finds the suspects. Only the test clears them.</p>`,
      "So the principle has two halves. Read each line for the object it makes. Then prove, with a test, that the handler makes none. This session charges the row called headroom for the tail, three microseconds, and the budget is made up. Hidden garbage never shows in the typical message. It shows later, when the collector runs. You need both halves. Reading finds the suspects, but the compiler can hide or bring back an allocation, so only the test clears them.",
    ),

    rule(
      T.args,
      `<p>Debug is off. The call still builds its arguments before the logger looks at the level.</p>` +
        `<p>A method that takes any number of arguments gets them in a new array. ${SRC_JLS}</p>` +
        env(
          "example",
          `Two long values, our own small logger: an array of 24 bytes and two boxes of 24. 72 bytes, and nothing is logged. ${SRC_RUN}`,
          { number: 1 },
        ) +
        `<p>Check the level first, then call.</p>`,
      "Rule one: arguments are built first. Debug is off, so the log line looks free. But Java builds the arguments before the call, and the logger looks at its level only after that. A method that takes any number of arguments gets them in a new array, and each long needs a box. For two long values we measured seventy two bytes a call, with nothing logged. That was our own small logger. S L F 4 J and Log 4 J have versions for one and for two arguments, so there you save the array, and still pay for the boxes. The fix is to check the level yourself, before the call. Then, with debug off, nothing is built at all.",
    ),
    rule(
      T.lambda,
      `<p>A lambda that uses only its own arguments is made once and shared.</p>` +
        `<p>A lambda that uses a local variable carries its value. One that reads a field carries a pointer to its object. Store it, and each run of the line makes a new object: 16 bytes for one int. ${SRC_RUN}</p>` +
        `<p>Make the lambda once, at start-up. Put the value it needs in a field it can read.</p>`,
      "Rule two: watch for a lambda that captures. A lambda that uses only its own arguments is made once, and Java shares it. A lambda that uses a local variable is different. It has to carry the value with it, so each time the line runs and you keep the result, Java makes a new object. For one int we measured sixteen bytes. One that reads a field carries a pointer to its object instead, and that is a new lambda too. The fix is to make the lambda once, at start-up, and put the value it needs in a field that it can read when it runs. If many orders wait at once, keep one lambda in each reused order object, not one for all.",
    ),
    rule(
      T.loop,
      `<p>A for-each loop over a list asks the list for an iterator. ${SRC_JLS}</p>` +
        `<p>That is an object of 32 bytes for an array list. When the code is hot, the compiler may remove it.</p>` +
        `<p>Once the same loop had seen a second list class, the 32 bytes came back. ${SRC_RUN}</p>` +
        `<p>Copy the listeners into an array once, and loop over that. An array needs no iterator.</p>`,
      "Rule three: a loop can make an iterator. The language turns a for each loop over a list into calls on an iterator, and the iterator is an object. For an array list it takes thirty two bytes. When the code is hot, the compiler can often remove it, and we measured zero. Then we let the same loop see a second list class, and the thirty two bytes came back for every message. Nobody had changed the loop. So copy the listeners into an array once, at start-up, and loop over that. An array needs no iterator in the first place. A loop by index also works, but only for a list that is built on an array.",
    ),
    rule(
      T.values,
      `<p>A decoder turns a number from the wire into a side, by indexing the enum's list of values.</p>` +
        `<p>That list is an array, and you could change an array. So each call hands you a fresh copy: 24 bytes for two constants, hot or cold. ${SRC_RUN}</p>` +
        `<p>Copy it once into a constant of your own, and index that.</p>`,
      "Rule four: an enum copies its list. A decoder often turns a number from the wire into a side by asking the enum for its values and taking one by index. The values come back as an array, and whoever holds an array can change it. So Java hands out a fresh copy at every call. For an enum of two constants we measured twenty four bytes a call, in cold code and in hot code alike. Copy the array once into a constant of your own, and index that instead.",
    ),
    rule(
      T.exception,
      `<p>Making an exception records “the current state of the stack frames”. ${SRC_DOC}</p>` +
        table(
          1,
          "Bytes for one exception.",
          ["Exception", "Bytes"],
          [
            ["The usual kind", "728"],
            ["With no stack trace", "40"],
            ["Made once and kept", "0"],
          ],
        ) +
        `<p>${SRC_RUN}. A reject is an expected result: return a code for it.</p>`,
      "Rule five: an exception records the stack. The documentation says that making one records information about the current state of the stack frames. We measured seven hundred and twenty eight bytes for a plain exception, and more as the stack gets deeper. Built without its stack trace, it took forty. The cost arrives at the worst time, in a burst of bad messages. A rejected order or a bad field is an expected result, not a surprise. So return a code for it, and keep exceptions for what should never happen.",
    ),
    rule(
      T.compiler,
      table(
        2,
        "Bytes for one run of the line.",
        ["Line", "Cold", "Hot"],
        [
          ["Log call, inlined", "72", "0"],
          ["Log call, not inlined", "72", "72"],
          ["Loop, one list class", "32", "0"],
          ["Loop, two or more", "32", "32"],
        ],
      ) +
        `<p>${SRC_RUN}. Session 9 showed why: the help depends on inlining, and cold code gets none.</p>`,
      "Rule six: the compiler may help, or not. Read the table across. The same log call costs seventy two bytes cold, and nothing once the compiler has put the logger's code inside the caller. If the logger is too big for that, the seventy two bytes stay for ever. The loop behaves the same way: free with one list class, and thirty two bytes with two or more. Session nine showed why. The help depends on inlining, and cold code gets none, which includes your first messages after the open. Write the line so that it needs no help.",
    ),

    example(
      T.review,
      code(javaSnippet(NOISY, "noisy")) +
        `<p>With our small logger: 128 bytes cold, 48 hot. Fixed: zero in both. ${SRC_RUN}</p>`,
      "First case: review this handler. It reads well, and there is no new in it. The first line copies the list of sides. The second builds an array and a box for a log line that is off. The loop makes an iterator. The last line makes a lambda that carries the order id. We measured a hundred and twenty eight bytes a message in cold code. Hot, the compiler removed the log arguments and the iterator, and forty eight were left. With the four fixes from this session, it was zero in both.",
    ),
    example(
      T.proof,
      code(javaSnippet(PROOF, "proof")) +
        `<p>This counts warm code only. Run it again with the compiler off (-Xint). A few small ids would hide the boxes: up to 127 they are free.</p>`,
      "Second case: the test that proves it. Run the handler to warm it up, read the thread's own count of allocated bytes, run it a hundred thousand times more, and read the count again. The difference should be next to nothing. Make the test honest in three ways. This count sees only warm code, so run it a second time with the compiler switched off. Our ids count up to a hundred thousand, and that matters: small numbers come from a cache, so a test that repeats a few small ids sees no boxes. And use the log level and the listener classes of production. Then run both in every build.",
    ),

    questionSlide({
      id: "jl15-debug-off",
      heading: "Debug is off",
      stem: "Debug logging is off, yet a debug call with two long values shows up in the allocation profile. Why?",
      options: [
        "The logger writes it anyway",
        "Its arguments are built first",
        "The level check makes an object",
        "The text of the line is copied",
      ],
      answer: 1,
      why: "Java builds the boxes, and an array if the method needs one, before the call. The logger checks its level after that. Check the level before the call, and nothing is built.",
      say: "Debug logging is off, yet a debug call with two long values shows up in the allocation profile. Why? Tap the answer you think is right.",
      teaches: heading("Rules", T.args),
    }),
    questionSlide({
      id: "jl15-order-timer",
      heading: "The latest order's timer",
      stem: "A handler keeps one timer, for the latest order. Each order stores a new lambda that uses its id. How do you stop the allocation?",
      options: [
        "Make the lambda's body shorter",
        "Use an int id, not a long",
        "Store it in a list instead",
        "Make one, and set a field",
      ],
      answer: 3,
      why: "A lambda that uses a local variable is a new object each time the line runs and the result is kept. Made once, it reads the id from a field, and nothing new is made for each order.",
      say: "A handler keeps one timer, for the latest order. Each order stores a new lambda that uses its id. How do you stop the allocation? Tap the answer you think is right.",
      teaches: heading("Rules", T.lambda),
    }),
    questionSlide({
      id: "jl15-it-came-back",
      heading: "It came back",
      stem: "A for-each loop over listeners allocated nothing for months. Now other list classes reach it, and it allocates. The best fix?",
      options: [
        "Loop over an array",
        "Warm it up for longer",
        "Add a larger heap",
        "Cache the list's size",
      ],
      answer: 0,
      why: "The iterator was always in the code. The compiler removed it while the loop saw one list class, and stopped when it saw more. Copy the listeners into an array once: a loop over an array makes no iterator, so it needs no help.",
      say: "A for each loop over listeners allocated nothing for months. Now other list classes reach it, and it allocates. What is the best fix? Tap the answer you think is right.",
      teaches: heading("Rules", T.loop),
    }),
    questionSlide({
      id: "jl15-bad-fields",
      heading: "A burst of bad fields",
      stem: "A feed sends a burst of messages with a bad field, and the parser throws for each one. What should it do instead?",
      options: [
        "Throw a more exact exception",
        "Catch it closer to the parser",
        "Return an error code",
        "Log it and throw it again",
      ],
      answer: 2,
      why: "Each exception records the stack: 728 bytes in our measurement, and it arrives in a burst. A bad field is an expected result, and a code for it allocates nothing.",
      say: "A feed sends a burst of messages with a bad field, and the parser throws for each one. What should it do instead? Tap the answer you think is right.",
      teaches: heading("Rules", T.exception),
    }),
    questionSlide({
      id: "jl15-test-passed",
      heading: "The test passed",
      stem: "A zero allocation test sends order ids 1 to 100 and passes. Production still allocates boxes. What did the test miss?",
      options: [
        "The size of the heap",
        "Boxes for large ids",
        "The collector's own objects",
        "Messages on other threads",
      ],
      answer: 1,
      why: "Boxes for small numbers, up to 127, come from a cache and cost nothing. Real order ids are large, and each box is a new object. Test with ids like those of production.",
      say: "A zero allocation test sends order ids one to a hundred, and passes. Production still allocates boxes. What did the test miss? Tap the answer you think is right.",
      teaches: heading("Cases", T.proof),
    }),
  ],
};

export default deck;
