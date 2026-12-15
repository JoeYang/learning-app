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
 * Session 18 of the Java for low-latency trading course: arrays where the key is the place.
 * Principle: a key that can be turned into a small whole number needs no map, and a price in ticks
 * is such a key. Rules: price less base is the slot, what the sorted map costs, testing the edge,
 * finding the next best price, one bit for each level, and paying for empty slots. Cases: the best
 * level empties, a mask that turns one price into another, and the same design in the Linux
 * scheduler. It charges the budget row "Update the book". Every fact is in
 * `java-low-latency/sources-17-19.md`; the Java, a model, is in `java/lowlatency/ladder`.
 */

const LADDER = "lowlatency/ladder/Ladder.java";

const SRC_RUN = `<span class="small">Measured on Java 25</span>`;
const SRC_ITCH = `<span class="small">Nasdaq TotalView-ITCH 5.0</span>`;
const SRC_DOC = `<span class="small">Java 25 documentation</span>`;
const SRC_LINUX = `<span class="small">Linux kernel source</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  slot: "The price gives the slot",
  sorted: "What the sorted map costs",
  edge: "Test the edge first",
  next: "Finding the next best price",
  bit: "One bit for each level",
  empty: "You pay for empty slots",
  touch: "The best level empties",
  mask: "The mask that lied",
  linux: "Linux picks tasks this way",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-18-price-ladder",
  version: 1,
  title: "The price is the index",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 18. When the key is a small whole number, an array is the whole lookup. A price ladder, the search for the next best price, and what happens at the edge of the window. Facts are from the sources named.",
      "Welcome to session eighteen, on arrays that replace maps. Sessions fourteen and sixteen opened up two kinds of map. This session asks whether you need one at all. When the key is a small whole number, an array is the whole lookup, and a price can be made into such a number. You will see a price ladder, how to find the next best price when a level empties, and what goes wrong at the edge of the window. Three cases follow, then five questions.",
    ),

    principle(
      "The best map is no map",
      `<p>A map has to turn a key into a place: it hashes, it walks, it compares.</p>` +
        `<p>Some keys already are a place. Nasdaq's feed puts a number on each stock, “with the intent of serving as an array index for rapidly looking up instrument details”. ${SRC_ITCH}</p>` +
        `<p>The state of stock 17 is then in slot 17. No hash, no walk, no object.</p>`,
      "A map has one job: to turn a key into a place. It hashes the key, walks to a slot, and compares. But some keys already are a place. Nasdaq's main data feed puts a small number on every stock, and its specification says why: with the intent of serving as an array index, for rapidly looking up instrument details. So the state of stock number seventeen sits in slot seventeen. There is no hash, no walk and no object. The lookup is one read from an array, with one test that the number is in range.",
    ),
    principle(
      "Can the key be the place?",
      `<p>${hl("If you can turn a key into a small whole number, an array is the whole lookup.")}</p>` +
        `<p>A price can be such a key. Count it in ticks, as in session 4, and take away a base.</p>` +
        `<p>This session charges the row Update the book: 2 µs. The budget is made up.</p>`,
      "So here is the principle. Before you pick a map, ask whether you can turn the key into a small whole number. If you can, an array is the whole lookup. An instrument number is the easy example. The interesting one is a price. Session four counted prices in ticks, as whole numbers. Take away a base, and the prices near the market become small whole numbers too. Then each side of the book can be one array. This session charges the row called update the book, two microseconds, and the budget is made up.",
    ),

    rule(
      T.slot,
      code(javaSnippet(LADDER, "add")) +
        `<p>The base is the lowest price of the window. Mark sets one bit: this level is live.</p>`,
      "Rule one: the price gives the slot. This is the add method of our own model, for one side of one book. The price is in ticks. Take away the base, which is the lowest price that the window covers, and you have the slot. If the slot is inside the window, add the size there, and mark the level as live. There is no tree to walk and no level object to make. The slots were made once, at start-up, and a level that comes or goes is just a number that changes. The first line refuses a quantity that is not positive, or an empty level would look live. The test of the window matters as much, and rule three comes back to it.",
    ),
    rule(
      T.sorted,
      table(
        1,
        "One side of a book, 200 live levels.",
        ["Work", "Ladder", "Map"],
        [
          ["Add size", "1 ns", "30 ns"],
          ["Level in, out", "9 ns", "25–50 ns"],
          ["Its garbage", "0", "96 bytes"],
        ],
      ) +
        `<p>${SRC_RUN}. With compact headers, the default from Java 27 (JEP 534): 80 bytes.</p>` +
        `<p>Java's sorted map is a tree: “guaranteed log(n) time cost”. ${SRC_DOC} Each level is an object in it. A ladder's slots already exist.</p>`,
      "Rule two: know what the sorted map costs. Java's sorted map is the natural first choice for a book, since it keeps the prices in order. It is a tree, and its documentation promises a cost that grows with the logarithm of its size. With two hundred live levels, adding to one took about thirty nanoseconds, against one for the ladder. When a level comes and goes, the map makes a tree entry, a boxed price and our level object: ninety six bytes, or eighty with the compact headers that are the default from Java 27. The ladder makes nothing, because its slots already exist. Both fit the budget here. The garbage, and the tail it brings, is what you are really paying.",
    ),
    rule(
      T.edge,
      `<p>A price outside the window must never reach the array. Ours goes to a small sorted map for far levels: slower, and still correct.</p>` +
        `<p>Test the distance as a long. Cut to an int first, a wild price can land inside the window.</p>` +
        `<p>Our guidance: move the window before the market reaches the edge. Our model copies every level when it moves: 2 to 10 µs for 4,096 slots, up to five times the row. ${SRC_RUN}</p>`,
      "Rule three: test the edge first. The window covers a range of prices, and one day a price will fall outside it. Our ladder sends such a price to a small sorted map for far levels. That is slower, and it is still correct. Do the test on the full long value. If you cut the distance to an int first, a wild price can land inside the window. And move the window before the market reaches the edge. Our model copies every level when it moves, and that took two to ten microseconds, up to five times the whole row. So do it early, and not when the price has already left.",
    ),
    rule(
      T.next,
      table(
        2,
        "The next live level, in 131,072 slots.",
        ["How far", "Read slots", "Use bits"],
        [
          ["10 ticks", "4 ns", "3 ns"],
          ["100 ticks", "20 ns", "3 ns"],
          ["1,000 ticks", "0.3 µs", "8 ns"],
          ["10,000 ticks", "3 µs", "60 ns"],
        ],
      ) +
        `<p>${SRC_RUN}</p>` +
        `<p>When the best level empties, you must find the next one. Reading slot by slot is fine until the book is thin.</p>` +
        `<p>Keep one bit for each slot beside the sizes, and test 64 at once.</p>`,
      "Rule four: plan for finding the next best price. This is the ladder's weak spot. When the best level empties, something has to find the next live one. The plain way is to read slot after slot. When the next level is ten ticks away, that is nothing. At a thousand ticks it took about three tenths of a microsecond, and at ten thousand about three microseconds, more than the whole row. From run to run, that went from one and a half to five. So keep one bit for each slot, beside the sizes, that says whether the level is live. One long holds sixty four of them, so one test covers sixty four slots. At ten thousand ticks that took about sixty nanoseconds.",
    ),
    rule(
      T.bit,
      code(javaSnippet(LADDER, "below")),
      "Rule five: one bit for each level. This is the search from our model. Find the word that holds the bit of this slot, and clear that bit and all the bits above it. If nothing is left, step down, word by word, until one has a bit set. Then the highest bit in that word is the next best price. The JDK has a method that counts the zeros at the top of a long, and on common processors it is a single instruction. The standard bit set class can do the same search. Remember to clear the bit when a level empties, or the book will show a best price with nothing on it.",
    ),
    rule(
      T.empty,
      `<p>Suppose 4,096 slots of 8 bytes, on two sides: 64 KB for each instrument. For 4,000 instruments that is 250 MB, most of it empty.</p>` +
        `<p>So size the window for each instrument, from how far its price moves in a day.</p>` +
        `<p>Our guidance: a ladder for a dense book near the market. For 50 levels spread over 2 million ticks, a sorted map.</p>`,
      "Rule six: you pay for empty slots. Suppose the window has four thousand and ninety six slots of eight bytes, on two sides: sixty four kilobytes for each instrument. For four thousand instruments it is two hundred and fifty megabytes, most of it empty, and far more than a cache holds. So size each window from how far its price moves in a day. Where the tick size changes with the price, let the slot be the number of the tick in the venue's table. Counting in the smallest step would leave most slots above the change unused for ever. And fifty live levels over two million ticks do not suit a ladder at all. Keep those in a sorted map.",
    ),

    example(
      T.touch,
      env(
        "example",
        "Suppose news breaks. In a window of 8,192 slots the best bid level empties, and the next bid is 5,000 ticks down.",
        { number: 1 },
      ) +
        `<p>Slot by slot, the search takes 1 to 2 µs: up to the whole row Update the book.</p>` +
        `<p>With one bit for each level it takes about 40 ns: 79 words, not 5,000 slots. ${SRC_RUN}</p>` +
        `<p>On a quiet day the next level is one tick away, so no quiet test shows it.</p>`,
      "First case: the best level empties. Suppose news breaks, and everyone cancels. The best bid level empties, and the next bid is five thousand ticks down. Reading slot by slot takes one to two microseconds, and that can be the whole row for updating the book, spent on one search. With one bit for each level, the search reads seventy nine words and takes about forty nanoseconds. On a quiet day the next level is one tick away, so both versions look the same in a test. The slow one shows itself only when the market is moving, which is when you need the time.",
    ),
    example(
      T.mask,
      env(
        "example",
        "Suppose someone removes the edge test, and masks the price into a window of 1,024 slots. No branch, and no exception.",
        { number: 2 },
      ) +
        `<p>A bid for 900 arrives at 6,049. That is 1,024 above 5,025, so it lands in the same slot.</p>` +
        `<p>The book now shows 900 at 5,025, a price that nobody bid. Nothing failed.</p>` +
        `<p>The mask was not the bug. The missing test was. Mask only a price that has passed it.</p>`,
      "Second case: the mask that lied. Suppose someone removes the edge test to save a branch, and masks the price into a window of one thousand and twenty four slots. It can never go out of range, so it never throws. Then a bid for nine hundred arrives at six thousand and forty nine. That is exactly one thousand and twenty four above five thousand and twenty five, so both prices share a slot. The book now shows nine hundred at a price that nobody bid, and a strategy may trade on it. In the ring of session seven the mask was safe, because its two counters are never more than one lap apart. Only the edge test keeps two prices that close. So keep the test.",
    ),
    example(
      T.linux,
      `<p>Linux keeps 100 queues for real-time tasks, one for each priority level, in an array, and a bitmap beside them. ${SRC_LINUX}</p>` +
        `<p>To pick the next task it finds the first bit that is set, and goes to that queue.</p>` +
        `<p>A priority is a small whole number, and so is a price in ticks. It is the same design: an array of queues, and bits that say which are in use.</p>`,
      "Third case: Linux picks tasks this way. The kernel keeps one hundred queues for real time tasks, one for each priority level, in an array, with a bitmap beside the queues. To pick the next task to run, it finds the first bit that is set, and goes straight to that queue. Read that again with prices in mind. A priority is a small whole number, and so is a price in ticks. Each slot holds a queue, first come, first served. The bits say which queues are in use. The scheduler and your order book are the same data structure, and the kernel runs it on every real time switch.",
    ),

    questionSlide({
      id: "jl18-only-when-it-moves",
      heading: "Only when it moves",
      stem: "A ladder is fast all day, but one update takes 3 µs when the best level empties and the next is far away. The fix?",
      options: [
        "A wider window",
        "A mask in place of the test",
        "A second thread that scans",
        "A bit for each level",
      ],
      answer: 3,
      why: "The time goes into reading empty slots. One long holds the bits of 64 levels, so the search skips 64 empty slots with one test.",
      say: "A ladder is fast all day, but one update takes three microseconds when the best level empties and the next is far away. What is the fix? Tap the answer you think is right.",
      teaches: heading("Rules", T.next),
    }),
    questionSlide({
      id: "jl18-nobody-bid",
      heading: "Nobody bid that",
      stem: "A ladder of 1,024 slots shows a size at 5,025, where the exchange has no bid. A bid did arrive at 6,049. What is the bug?",
      options: [
        "The price was masked",
        "A level's bit was never cleared",
        "Two threads wrote",
        "The price was not in ticks",
      ],
      answer: 0,
      why: "The two prices are exactly 1,024 apart, so a mask puts them in one slot. A test of the edge would have sent 6,049 to the far levels.",
      say: "A ladder of one thousand and twenty four slots shows a size at five thousand and twenty five, where the exchange has no bid. A bid did arrive at six thousand and forty nine. What is the bug? Tap the answer you think is right.",
      teaches: heading("Cases", T.mask),
    }),
    questionSlide({
      id: "jl18-fifty-levels",
      heading: "Fifty levels",
      stem: "An instrument has 50 live levels spread over 2 million ticks. What should hold them?",
      options: [
        "A ladder of 2 million slots",
        "A ladder with bits",
        "A sorted map of the levels",
        "A ladder of 4-byte sizes",
      ],
      answer: 2,
      why: "Almost every slot of a ladder would be empty, and you pay for all of them. A sorted map has one entry for each live level, so it costs 50 entries.",
      say: "An instrument has fifty live levels spread over two million ticks. What should hold them? Tap the answer you think is right.",
      teaches: heading("Rules", T.empty),
    }),
    questionSlide({
      id: "jl18-no-garbage",
      heading: "No garbage",
      stem: "A book on Java's sorted map makes garbage each time a level comes and goes. A ladder makes none. Why?",
      options: [
        "Its prices are small",
        "Its slots already exist",
        "The compiler removes its objects",
        "Its levels come from a pool",
      ],
      answer: 1,
      why: "The ladder's slots were made once, at start-up. A level that comes or goes only changes a number. The sorted map makes an entry and a boxed price each time.",
      say: "A book on Java's sorted map makes garbage each time a level comes and goes. A ladder makes none. Why? Tap the answer you think is right.",
      teaches: heading("Rules", T.sorted),
    }),
    questionSlide({
      id: "jl18-outside-the-window",
      heading: "Outside the window",
      stem: "In the middle of a burst, a bid arrives far below the ladder's window. What should the add do?",
      options: [
        "Move the window to it now",
        "Drop the bid",
        "Wrap it round into the window",
        "Send it to the far levels",
      ],
      answer: 3,
      why: "A far level is slower and still correct. The window follows the market, not one far bid, and in our model a move costs microseconds. Dropping or wrapping the bid makes the book wrong.",
      say: "In the middle of a burst, a bid arrives far below the ladder's window. What should the add do? Tap the answer you think is right.",
      teaches: heading("Rules", T.edge),
    }),
  ],
};

export default deck;
