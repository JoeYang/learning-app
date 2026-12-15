import {
  code,
  env,
  hl,
  questionSlide,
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
 * Session 4 of the Java for low-latency trading course: reuse, do not allocate. Principle: take
 * what you need once, at the start, and reuse it, so that the steady state allocates nothing.
 * Rules: a pool and its owner, one mutable object for each message, no boxing, no Strings on the
 * hot path, collections of primitives, prices as whole ticks. Cases: an order returned to the
 * pool while still in use, and a log line that allocates on every tick. It charges the budget
 * row "Update the book". Every fact is in `java-low-latency/sources-03-05.md`; the Java is in
 * `java/lowlatency/reuse`.
 */

const MISTAKES = "lowlatency/reuse/Mistakes.java";
const TICK_LOG = "lowlatency/reuse/TickLog.java";

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  owner: "A pool, and its owner",
  message: "One object for each message",
  boxing: "No boxing",
  strings: "No Strings on the hot path",
  prims: "Collections of primitives",
  ticks: "Prices as whole ticks",
  stale: "An order returned while in use",
  log: "A log line that allocates",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-04-reuse",
  version: 1,
  title: "Reuse, don't allocate",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 4. Take what you need once, at the start, and reuse it, so that the steady state allocates nothing. Pools and who owns them, reused messages, no boxing, no strings, and prices in ticks. Facts are from the sources named.",
      "Welcome to session four, on reuse instead of allocation. Session three showed why garbage costs latency. This session shows the habits that make none: pools, one reused object for each message, no boxing, no strings, collections of primitives, and prices as whole numbers. Two cases show how reuse goes wrong, and five questions ask you to find the hidden allocation.",
    ),

    principle(
      "Take it once, reuse it",
      `<p>Make what the hot path needs before the session opens: its orders, its buffers, its tables.</p>` +
        `<p>Then reuse them. Session 3 showed why: garbage is latency you owe.</p>` +
        env(
          "example",
          "Suppose 1,000 orders are made at start-up. A million orders later, the pool has made no more.",
          { number: 1 },
        ),
      "The idea is simple. Take what you need once, at the start, and reuse it. Make what the hot path needs before the session opens: its orders, its buffers, its tables. Then reuse them. Session three showed why: garbage is latency you owe later. Suppose a thousand order objects are made at start-up. A million orders later, the pool has made no more. Nothing was allocated, so nothing was left for the collector, and nothing was owed.",
    ),
    principle(
      "The steady state allocates nothing",
      `<p>${hl("Take what you need once, at the start, and reuse it. The steady state allocates nothing.")}</p>` +
        `<p>This session charges the row Update the book: 2 µs. The budget is made up. The update must fit its 2 µs and leave no garbage.</p>` +
        `<p>The price: you now track who holds what. The collector used to.</p>`,
      "That is the principle. Take what you need once, at the start, and reuse it, so that the steady state allocates nothing. This session charges the row called update the book: two microseconds. Remember that the budget numbers are made up. The update has to fit those two microseconds and leave no garbage behind. There is a price. Once you reuse objects, you have to know who holds what, and that used to be the collector's job.",
    ),

    rule(
      T.owner,
      `<p>A pool makes its objects once. Acquire takes one; release gives it back. An empty pool means a leak, or a pool too small.</p>` +
        `<p>${hl("One owner at a time.")} The owner releases once, then drops its reference. After release, the object belongs to the next acquirer.</p>` +
        `<p>Our guidance: count an empty pool and fail loudly. A pool belongs to one thread. Release in one place only.</p>`,
      "Rule one: a pool, and its owner. A pool makes its objects once. Acquire takes one, and release gives it back. An empty pool means a leak, or a pool that is too small. Our guidance: count it and fail loudly. The key rule is one owner at a time. The owner releases the object once, then drops its reference, because after release the object belongs to whoever acquires it next. A pool belongs to one thread, since a release on another thread would be a data race. Release in one place only.",
    ),
    rule(
      T.message,
      `<p>Keep one mutable object for a kind of message. For each message, overwrite its fields. Nothing is allocated.</p>` +
        `<p>It is valid for one message. To keep a value, copy the value out, not the object.</p>` +
        `<p>Never put the reused object in a list or a map: every entry would be the same object.</p>`,
      "Rule two: one mutable object for each kind of message. Instead of making an order object for every message, keep one, and overwrite its fields each time. Nothing is allocated. But the object is valid for one message only. If you need a value later, copy the value out, not the object. And never put the reused object into a list or a map: every entry would be the same object, and it would show only the latest message.",
    ),
    rule(
      T.boxing,
      `<p>A long in a generic collection becomes a Long object. Each put can allocate one.</p>` +
        `<p>The JDK “will always cache values in the range -128 to 127, inclusive”. A price of 5,025 is usually a new object.</p>` +
        `<p>Use long fields and arrays. Value objects (JEP 401) are not in Java 25: a preview in Java 28, due March 2027. Generic collections still hold them as heap objects.</p>`,
      "Rule three: no boxing. A long stored in a generic collection becomes a Long object, so each put can allocate one. The Java documentation says the method that boxes a long will always cache values from minus 128 to 127. A price of five thousand and twenty five is far outside that, so it is usually a new object. Use long fields and arrays instead. Value objects, in JEP 401, are not in Java 25. They come as a preview in Java 28, due in March 2027, and a generic collection still holds them as heap objects.",
    ),
    rule(
      T.strings,
      `<p>Joining text and numbers, or calling a format method, makes a new String each time.</p>` +
        `<p>On the hot path, record ids and numbers. Turn them into text off the hot path.</p>` +
        `<p>Or write the digits straight into a byte array that was made once. Case 2 shows how.</p>`,
      "Rule four: no strings on the hot path. Joining text and numbers, or calling a format method, makes a new String every time. On the hot path, record the ids and the numbers, and turn them into text off the hot path. Or write the digits straight into a byte array that was made once. The second case in a moment shows how.",
    ),
    rule(
      T.prims,
      `<p>A standard map from Long to Long boxes each key and value, and makes an entry for each mapping.</p>` +
        `<p>Agrona's README lists “Array backed lists of int/long primitives to avoid boxing” and maps “with int/long primitive keys to int/long values”.</p>` +
        `<p>The idea: keys and values sit in arrays, so a put makes no object. A small model is in this session's Java.</p>`,
      "Rule five: collections of primitives. A standard map from Long to Long boxes every key and every value, and makes an entry object for each mapping. Agrona is a library of data structures for high performance Java applications. Its README lists array backed lists of int and long primitives to avoid boxing, and maps with int and long primitive keys to int and long values. The idea is simple: keys and values sit in arrays, so a put makes no object. This course's check has a small model of it, not a real library.",
    ),
    rule(
      T.ticks,
      `<p>A tick is the smallest step a price can move. Store a price as a whole number of ticks, in a long.</p>` +
        env(
          "example",
          "Suppose quotes to the cent: 4.35 dollars is 435 ticks. In a double, 4.35 times 100 is 434.99999999999994: cut to a whole number, 434.",
          { number: 2 },
        ) +
        `<p>A decimal class is exact but allocates. Convert once, at the edge. If the tick size varies with the price, count the smallest step.</p>`,
      "Rule six: prices as whole numbers of ticks. A tick is the smallest step a price can move, so store a price as a count of ticks, in a long. At a cent a tick, four dollars thirty five is four hundred and thirty five ticks. In a double, four point three five times a hundred comes out just under four hundred and thirty five, and cut to a whole number it is four hundred and thirty four. A decimal class is exact, but every sum makes a new object. Convert once, at the edge. If the tick size varies with the price, count in the smallest step of the table.",
    ),

    example(
      T.stale,
      code(javaSnippet(MISTAKES, "stale")) +
        `<p>The first holder reads 5,031, the next order's price. No error.</p>`,
      "First case: an order returned to the pool while still in use. The first holder sets an order, releases it, and the pool hands the same object to the next caller, who sets its own price. The first holder still has a reference, and reads five thousand and thirty one: the next order's price, not its own. Nothing was thrown, and the check shows that the pool cannot tell. The fix is the ownership rule: after release, drop the reference.",
    ),
    example(
      T.log,
      code(javaSnippet(TICK_LOG, "log")) +
        `<p>Suppose 100 bytes a line, 100,000 ticks a second: 10 MB of garbage a second.</p>`,
      "Second case: a log line that allocates on every tick. The slow method joins text and numbers, so it makes a new String for each tick. Suppose that is a hundred bytes, at a hundred thousand ticks a second: ten megabytes of garbage a second, from one log line. The fast method writes the same text into a byte array that was made once, digit by digit. The check counts the bytes the thread allocates: a String for each tick for the slow one, and nothing for the fast one.",
    ),

    questionSlide({
      id: "jl4-read-after-release",
      heading: "After the release",
      stem: "A handler releases an order to the pool, then reads its price for a log line. What is wrong?",
      options: [
        "Reading allocates a String",
        "The pool kept a copy",
        "It reads a released order",
        "Nothing: it is still there",
      ],
      answer: 2,
      why: "After release the object belongs to the next acquirer. The pool does not stop the read, so the handler may see another order's price. Read what you need before the release.",
      say: "A handler releases an order to the pool, then reads its price for a log line. What is wrong? Tap the answer you think is right.",
      teaches: heading("Rules", T.owner),
    }),
    questionSlide({
      id: "jl4-keep-messages",
      heading: "Keeping messages",
      stem: "A handler keeps recent messages by building a new order object from each reused one. What is the hidden cost?",
      options: [
        "An allocation per message",
        "Nothing: reuse covers it",
        "A slower reused object",
        "Stale reads of old objects",
      ],
      answer: 0,
      why: "A new order object for each message is an allocation for each message, which is what reuse is meant to remove. Copy the values you keep into arrays that were made once.",
      say: "A handler keeps recent messages by building a new order object from each reused one. What is the hidden cost? Tap the answer you think is right.",
      teaches: heading("Rules", T.message),
    }),
    questionSlide({
      id: "jl4-map-of-long",
      heading: "A map of Long",
      stem: "The book keeps order quantities in a map from Long to Long, keyed by order id. Where is the hidden allocation?",
      options: [
        "Comparing two order ids",
        "Reading the size of the map",
        "Hashing the key",
        "Boxing keys and values",
      ],
      answer: 3,
      why: "Each key and value is a Long object, and the standard map makes an entry for each mapping. A map with long keys and long values, kept in arrays, avoids both.",
      say: "The book keeps order quantities in a map from Long to Long, keyed by order id. Where is the hidden allocation? Tap the answer you think is right.",
      teaches: heading("Rules", T.boxing),
    }),
    questionSlide({
      id: "jl4-log-fix",
      heading: "The log line",
      stem: "A tick handler logs a line by joining text and the order id. What stops the line allocating?",
      options: [
        "Make the text a bit shorter",
        "Digits into a byte array",
        "Join the pieces less often",
        "Build it twice, keep one copy",
      ],
      answer: 1,
      why: "Any String is a new object. Writing the digits into a byte array that was made once allocates nothing, and the text can be made later, off the hot path.",
      say: "A tick handler logs a line by joining text and the order id. What stops the line allocating? Tap the answer you think is right.",
      teaches: heading("Rules", T.strings),
    }),
    questionSlide({
      id: "jl4-big-decimal",
      heading: "Prices as decimals",
      stem: "A path keeps prices as BigDecimal and adds two of them per tick. Where is the hidden allocation?",
      options: [
        "Reading each price field",
        "Nothing: exact types are free",
        "A new object per sum",
        "Comparing the two prices",
      ],
      answer: 2,
      why: "A decimal class is exact, but each sum is a new object. A price as a whole number of ticks, in a long, adds with no allocation.",
      say: "A path keeps prices as BigDecimal and adds two of them per tick. Where is the hidden allocation? Tap the answer you think is right.",
      teaches: heading("Rules", T.ticks),
    }),
  ],
};

export default deck;
