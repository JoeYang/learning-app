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
 * Session 6 of the Java for low-latency trading course: what a thread may assume. Principle:
 * threads share data only under an ordering rule, and every rule has a price, so pick the
 * cheapest rule that is still correct. Rules: safe means ordered, the four rules cheapest
 * first, the ordered write, the volatile field, and what fighting costs. Cases: the stop flag
 * that is never seen, a lock that is fine until the open, and the path rule by rule. Budget
 * row: the hop from engine to gateway, 1 microsecond. Every fact is in
 * `java-low-latency/sources-06-08.md`.
 */

const HANDOFF = "lowlatency/ordering/Handoff.java";
const STOP = "lowlatency/ordering/StopFlag.java";

const SRC_JLS = `<span class="small">Java Language Specification, Java SE 25, chapter 17</span>`;
const SRC_LEA = `<span class="small">Doug Lea, Using JDK 9 Memory Order Modes</span>`;
const SRC_DIS = `<span class="small">Disruptor paper (2011), Table 1; Martin Thompson, Single Writer Principle. Read the ratios.</span>`;

const T_SAFE = "Safe means ordered";
const T_PICK = "Pick by the job";
const T_VOLATILE = "Volatile: one order for all";
const T_FIGHT = "Fighting costs more";
const T_STOP = "The stop flag never seen";

const deck: DeckSource = {
  id: "java-low-latency-06-ordering",
  version: 1,
  title: "What a thread may assume",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 6. A thread may assume nothing about another thread's writes unless a rule orders them, and every rule has a price: the ordered write, the volatile field, compare-and-swap and the lock, on the hop from engine to gateway. Facts are from the sources named.",
      "Welcome to session six, on what a thread may assume. The hop from the engine to the gateway is the first place where two of our threads share data, so this session asks how they may do it safely, and what each way costs. First the principle, then the four rules from the cheapest to the dearest, then three cases. Five questions close the session.",
    ),

    principle(
      "A thread may assume nothing",
      `<p>Suppose the engine thread sets a field, and the gateway thread reads it in a loop. No rule orders the two.</p>` +
        `<p>The compiler may read the field once and reuse it. In the spec's words, “the loop would never terminate, even if another thread changed the value”.</p>` +
        SRC_JLS,
      "Start with what one thread may assume about another thread's writes. The honest answer is nothing. Suppose the engine thread sets a field, and the gateway thread reads it in a loop, with no rule between them. The compiler is allowed to read that field just once and reuse the value. The Java language specification says that the loop “would never terminate, even if another thread changed the value”. Code like this can pass every test and still hang later. Sharing data between threads needs a rule.",
    ),
    principle(
      "Every rule has a price",
      `<p>${hl("Threads share data only under an ordering rule, and every rule has a price. Pick the cheapest rule that is still correct.")}</p>` +
        `<p>Some programmers “over-synchronize code, which can make programs slow”. Others “under-synchronize code, which can make programs wrong”.</p>` +
        SRC_LEA +
        env(
          "note",
          "Budget, made up: the hop from engine to gateway gets 1 µs.",
        ),
      "The principle is this. Threads share data only under an ordering rule, and every rule has a price. Doug Lea writes that some programmers “over-synchronize code, which can make programs slow”, while others “under-synchronize code, which can make programs wrong”. So you pick the cheapest rule that is still correct. Our budget, which is made up, gives the hop from the engine to the gateway one microsecond, and every order pays whatever rule you choose.",
    ),

    rule(
      T_SAFE,
      `<p>A rule gives an order. If one action happens-before another, “the first is visible to and ordered before the second”.</p>` +
        `<p>Two accesses to one field, at least one a write, with no such order, are a ${hl("data race")}.</p>` +
        `<p>Our guidance: before you share a field, name the rule that orders it.</p>` +
        SRC_JLS,
      "A rule is what gives you an order. The language specification defines it with a relation called happens-before. If one action happens-before another, then, in its words, “the first is visible to and ordered before the second”. Two accesses to the same field, where at least one is a write and nothing orders them, are a data race. The specification warns that when code contains a data race, “counterintuitive results are often possible”. So before you share a field between threads, name the rule that orders it.",
    ),
    rule(
      T_PICK,
      table(
        1,
        "The four rules, cheapest first.",
        ["Rule", "Use it when"],
        [
          ["Ordered write", "one writer hands data over"],
          ["Volatile field", "flags set and read both ways"],
          ["Compare-and-swap", "several writers, one word"],
          ["Lock", "several words change together"],
        ],
      ) + `<p>Our guidance: take the first rung that is still correct.</p>`,
      "Here are the four rules, cheapest first. An ordered write fits one writer handing data to its readers. A volatile field fits two threads that each set a flag and read the other's. Compare-and-swap fits several writers racing for one word. A lock fits the case where several words must change together. The order is not arbitrary: Doug Lea expects release and acquire accesses to be cheaper than volatile ones, and the Disruptor paper timed a volatile write below compare-and-swap, and compare-and-swap below a lock. Take the first rung that is still correct.",
    ),
    rule(
      "The ordered write",
      code(javaSnippet(HANDOFF, "handoff")) +
        `<p>One order: write the fields, then the flag with a release. Read the flag with an acquire, then the fields.</p>`,
      "The writer fills in the price and the quantity with plain writes, then sets a flag with an ordered write, called a release. A reader that reads the flag with an acquire and sees it is guaranteed to see both fields. Doug Lea puts it with dinner: “if I make dinner, and then I tell you that dinner is ready, and you hear me, then you can be sure that dinner exists”. This hands over one order, with no lock. Before the writer can send the next, it must know the reader is done; session 7's ring adds that second counter.",
    ),
    rule(
      T_VOLATILE,
      `<p>An ordered write does not make every thread agree on one order.</p>` +
        `<p>Two threads each set a flag, then read the other's. With ordered writes, “both may be 0”. With a volatile field, writes and reads both volatile, at least one sees the other's flag.</p>` +
        `<p>The price: ordered accesses “are expected to be cheaper than Volatile mode operations”.</p>` +
        SRC_LEA,
      "An ordered write orders one writer's data for its reader. It does not make every thread agree on one order. Take two threads that each set their own flag and then read the other's. With ordered writes, Doug Lea's guide says “both may be 0”. With a volatile field, where both the writes and the reads are volatile, at least one thread must see the other's flag. That extra agreement has a price: release and acquire accesses “are expected to be cheaper than Volatile mode operations”. So use volatile only when two sides must agree.",
    ),
    rule(
      T_FIGHT,
      table(
        2,
        "Time for 500 million increments.",
        ["Rule", "Alone", "Two threads"],
        [
          ["Compare-and-swap", "5.7 s", "30 s"],
          ["Lock", "10 s", "224 s"],
        ],
      ) +
        `<p>The lock climbs 22 times, compare-and-swap about 5. At worst a lock's loser is put to sleep by the kernel.</p>` +
        `<p>One word, several writers, a check then an update: compare-and-swap. A plain or volatile write loses updates.</p>` +
        SRC_DIS,
      "Fighting costs more, and it costs differently for each rule. The Disruptor paper, written in 2011, timed 500 million increments of one counter on an older 2.4 gigahertz Westmere processor. Compare-and-swap took 5.7 seconds alone and 30 with two threads. A lock took 10 seconds alone and 224 with two threads, which is 22 times as long. The paper's explanation is that the kernel will “suspend threads waiting on a lock until it is released”. For several writers checking and then updating one word, use compare-and-swap. A plain write would lose updates. Read the ratios, not the seconds: the hardware is old.",
    ),

    example(
      T_STOP,
      code(javaSnippet(STOP, "stop")) +
        `<p>Without volatile, the compiler may read the field once and the loop may never end.</p>`,
      "Our first case is the stop flag that is never seen. Suppose the gateway worker loops until the engine sets a field at the close. The code shown is correct, because the field is volatile. Now take away that one word. In a test it may still pass. But the compiler is free to read the field once and reuse the value, and the language specification says the loop would then never terminate, even if another thread changed the value. It can work on one machine and hang on another.",
    ),
    example(
      "A lock until the open",
      `<p>Suppose one lock guards the hop. All morning, one thread at a time uses it.</p>` +
        `<p>At the open, both threads fight for it. In the 2011 paper's test, 500 million locked increments took 22 times as long once two threads fought: 10 s became 224 s.</p>` +
        `<p>Suppose the hop's lock slows by that ratio at the open: its 1 µs budget is at risk.</p>`,
      "Our second case is a lock on the hop that is fine until the open. Suppose one lock guards the hop. All morning only one thread uses it at a time. At the open both threads fight for it, and the loser can end up suspended by the kernel. In the paper's test, 500 million locked increments took 22 times as long once two threads fought: 10 seconds became 224. Suppose the lock on the hop slows by that ratio at the open: its one microsecond budget is at risk. The paper's hardware is old, so trust the ratio, not the seconds.",
    ),
    example(
      "Choosing for the path",
      table(
        3,
        "Our guidance, rule by rule.",
        ["Job on the path", "Rule"],
        [
          ["Hand one order to the gateway", "Ordered write"],
          ["Start-up handshake, both ways", "Volatile field"],
          ["Exposure under a limit, many writers", "Compare-and-swap"],
          ["Reload the risk limits", "Lock, off the hot path"],
        ],
      ),
      "To finish, here is the path in rules. The engine hands one order to the gateway: an ordered write. A stream of orders needs the ring of session 7. Two threads that set a ready flag and read the other's, in a start-up handshake: a volatile field. Several strategies adding to an exposure total only while it stays under a limit: compare-and-swap. Reloading the risk limits happens rarely and changes several words together, so a lock is fine there, because it is off the hot path. Each choice is our guidance, and each is the cheapest rule that is still correct.",
    ),

    questionSlide({
      id: "jl6-unordered-read",
      heading: "No rule",
      stem: "The engine thread writes a price field and the gateway thread reads it. Nothing orders the two. Is it safe?",
      options: [
        "Yes: the engine wrote first",
        "No: it is a data race",
        "Yes: the field is small",
        "Yes: the JIT orders it",
      ],
      answer: 1,
      why: "Two accesses to one field, at least one a write, with no happens-before order between them, are a data race, however small the field or early the write. The spec warns that counterintuitive results are often possible.",
      say: "The engine thread writes a price field and the gateway thread reads it. Nothing orders the two. Is it safe? Tap the answer you think is right.",
      teaches: heading("Rules", T_SAFE),
    }),
    questionSlide({
      id: "jl6-one-reader",
      heading: "One reader",
      stem: "The engine writes one finished order, then hands it to the gateway thread. Which rule is the cheapest that is correct?",
      options: [
        "A lock around the order",
        "Compare-and-swap",
        "A volatile field",
        "An ordered write",
      ],
      answer: 3,
      why: "One writer handing one order over needs only an ordered write: a reader that sees the flag sees the data before it. A volatile field, compare-and-swap and a lock are correct too, but each costs more.",
      say: "The engine writes one finished order, then hands it to the gateway thread. Which rule is the cheapest that is correct? Tap the answer you think is right.",
      teaches: heading("Rules", T_PICK),
    }),
    questionSlide({
      id: "jl6-ready-flags",
      heading: "Two flags",
      stem: "Two threads each set a ready flag, then read the other's. They must not both read zero. Which is the cheapest rule that works?",
      options: [
        "Ordered writes",
        "Plain fields, no rule",
        "A volatile field",
        "A lock around both",
      ],
      answer: 2,
      why: "With ordered writes both threads may still read zero. Volatile reads and writes make all threads agree on one order, so at least one sees the other's flag. A lock would work too, but it costs more.",
      say: "Two threads each set a ready flag, then read the other's. They must not both read zero. Which is the cheapest rule that works? Tap the answer you think is right.",
      teaches: heading("Rules", T_VOLATILE),
    }),
    questionSlide({
      id: "jl6-busy-total",
      heading: "A busy total",
      stem: "Three strategies raise an exposure total only under a limit; its lock is slow at the open. What is the cheapest correct change?",
      options: [
        "Use compare-and-swap",
        "Make the total volatile",
        "Use an ordered write",
        "Add a second lock",
      ],
      answer: 0,
      why: "Several writers, one word, a check then an update: compare-and-swap lets one win and the others retry, with no suspended thread. Volatile and ordered writes lose updates, because two threads can read the same old total and both write back.",
      say: "Three strategies raise an exposure total only under a limit; its lock is slow at the open. What is the cheapest correct change? Tap the answer you think is right.",
      teaches: heading("Rules", T_FIGHT),
    }),
    questionSlide({
      id: "jl6-stop-flag",
      heading: "A flag that sticks",
      stem: "A worker loops until a stop field turns true. In tests it ends. At the close it never does. What is the most likely cause?",
      options: [
        "The stop thread was paused",
        "The field is not volatile",
        "The lock was not fair",
        "The gateway ring was full",
      ],
      answer: 1,
      why: "With no rule on the field, the compiler may read it once and reuse the value, so the loop never sees the write. It can pass tests and still hang in production. A paused thread only delays the stop.",
      say: "A worker loops until a stop field turns true. In tests it ends. At the close it never does. What is the most likely cause? Tap the answer you think is right.",
      teaches: heading("Cases", T_STOP),
    }),
  ],
};

export default deck;
