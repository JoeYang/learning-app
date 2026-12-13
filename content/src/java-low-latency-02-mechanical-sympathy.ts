import {
  code,
  env,
  figure,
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
 * Session 2 of the Java for low-latency trading course: mechanical sympathy. Principle: memory is
 * not flat, so lay data out for the processor. Rules: cache lines, arrays of primitives against
 * chains of objects, keeping together what is used together, false sharing, and the JVM that owns
 * the field layout. Cases: an order book as a chain and as arrays, and Martin Thompson's two
 * counters on one cache line. The Java is in `java/lowlatency/layout`; every fact is in
 * `java-low-latency/sources-01-02.md`.
 */

const CHAIN = "lowlatency/layout/ChainBook.java";
const ARRAYS = "lowlatency/layout/ArrayBook.java";

const SOURCE_MT = `<span class="small">Martin Thompson, False Sharing, 2011</span>`;

/** One cache line of eight slots, two of them hot: x written by core 1, y by core 2. */
const LINE = `<svg viewBox="0 0 400 128" width="400" role="img" aria-label="One 64-byte cache line of eight 8-byte slots. Slot one holds x and slot two holds y. Core 1 writes x and core 2 writes y, so the one line moves between the two cores.">
<text x="4" y="12">core 1 writes x</text>
<line class="heavy" x1="28" y1="18" x2="28" y2="42"/>
<text x="396" y="12" text-anchor="end">one line: 64 bytes</text>
<rect class="part on" x="4" y="44" width="48" height="34"/><text x="28" y="66" text-anchor="middle">x</text>
<rect class="part on" x="52" y="44" width="48" height="34"/><text x="76" y="66" text-anchor="middle">y</text>
<rect class="part" x="100" y="44" width="48" height="34"/>
<rect class="part" x="148" y="44" width="48" height="34"/>
<rect class="part" x="196" y="44" width="48" height="34"/>
<rect class="part" x="244" y="44" width="48" height="34"/>
<rect class="part" x="292" y="44" width="48" height="34"/>
<rect class="part" x="340" y="44" width="48" height="34"/>
<line class="heavy" x1="76" y1="82" x2="76" y2="104"/>
<text x="4" y="120">core 2 writes y</text>
</svg>`;

const deck: DeckSource = {
  id: "java-low-latency-02-mechanical-sympathy",
  version: 1,
  title: "Mechanical sympathy",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 2 of 13. Memory is not flat: data in the cache costs almost nothing, and data that is not costs a hundred times more. Cache lines, arrays against chains of objects, and false sharing. Facts are from the sources named.",
      "Welcome to session two of thirteen on Java for low-latency trading. This session is about mechanical sympathy: laying out data for the processor. First the principle, that memory is not flat. Then the rules: cache lines, arrays against chains of objects, keeping together what is used together, and false sharing. Then three cases, an order book as a chain and as arrays, and Martin Thompson's two counters on one cache line. Five questions close the session.",
    ),

    principle(
      "Memory is not flat",
      table(
        1,
        "Norvig's timings for a typical PC.",
        ["Fetch from", "Time"],
        [
          ["L1 cache", "0.5 ns"],
          ["L2 cache", "7 ns"],
          ["Main memory", "100 ns"],
        ],
      ) +
        `<p>Main memory is 200 times slower than L1. The figures are old. The gap is the point.</p>` +
        `<span class="small">Peter Norvig, Teach Yourself Programming in Ten Years</span>`,
      "Memory is not flat. Peter Norvig's table of approximate timings for a typical PC puts a fetch from the level one cache at half a nanosecond, from the level two cache at seven nanoseconds, and from main memory at one hundred. Main memory is two hundred times slower than the first cache. The figures are old, and today's digits differ. The gap is the point. A program that keeps its data in the cache runs at the speed of the processor. A program that goes to memory waits.",
    ),
    principle(
      "Count the misses",
      `<p>${hl("Data in the cache costs almost nothing; data that is not costs a hundred times more. Lay data out for the processor.")}</p>` +
        env(
          "example",
          "Suppose a hit costs 1 ns and a miss 100 ns. Our budget (made up) gives the book update 2 µs. Twenty misses use all of it.",
          { number: 1 },
        ),
      "So here is the principle. Data in the cache costs almost nothing, and data that is not costs a hundred times more. So you lay data out for the processor. Suppose a hit costs one nanosecond and a miss a hundred. These numbers are made up. Our budget gives the book update two microseconds, and session four charges the same row. Twenty misses at a hundred nanoseconds each is two microseconds: the whole stage, before any logic runs. The stage is lost to waiting for memory, not to computing.",
    ),

    rule(
      "Cache lines",
      `<p>The processor fetches a ${hl("cache line")}, not a byte: usually 64 bytes.</p>` +
        `<p>Eight longs fill a line. Read one, and its neighbours come with it.</p>` +
        `<p>A neighbour is free. A stranger costs a trip to L2, L3 or main memory.</p>` +
        env(
          "note",
          `“The most common cache line size is 64 bytes.”<br>${SOURCE_MT}`,
        ),
      "The first rule: memory moves in cache lines. The processor never fetches one byte. It fetches a whole line, and the most common size is sixty four bytes, as Martin Thompson wrote in his 2011 post on false sharing. Eight longs fill a line, so when you read one, its neighbours come with it. A neighbour is free. A stranger, a value somewhere else in memory, costs a trip down the levels: the second level cache, the third, or main memory. So the question for any layout is how many different lines it touches.",
    ),
    rule(
      "Arrays beat chains",
      `<p><b>Chain</b>: each level is an object with a header and a pointer. The next may lie anywhere, and its address is known only when the last load returns: misses come one after another.</p>` +
        `<p><b>Array</b>: one header, then the values side by side. The processor can fetch the next lines ahead.</p>` +
        `<p>Default header: 96 bits in Java 25. Compact headers: 64, a product feature in Java 25 (JEP 519), the default from Java 27 (JEP 534).</p>`,
      "The second rule: arrays of primitives beat chains of objects. In a chain, each level is an object with a header and a pointer, and the address of the next level is known only when the last load returns, so the misses come one after another. In an array of longs the values sit side by side, and the processor can fetch the next lines ahead. The default object header is ninety six bits in Java 25. Compact headers cut it to sixty four: a product feature in Java 25, the default from Java 27.",
    ),
    rule(
      "Keep it together",
      `<p>A line is full of whatever lies next to the byte you wanted. Make that useful.</p>` +
        `<p>A scan reads every price, and almost never a size. So keep the prices together in one array, and the sizes in another.</p>` +
        `<p>Our guidance: split the fields read on every pass from the fields read rarely.</p>`,
      "The third rule: keep what is used together, together. A cache line arrives full of whatever lies next to the byte you wanted, so make that useful. In an order book, a scan reads every price and almost never a size. So keep the prices together in one array, and the sizes in another. The scan then touches only price lines, and a size is fetched once, when you find the level. Our guidance: split the fields that are read on every pass from the fields that are read rarely.",
    ),
    rule(
      "False sharing",
      figure(LINE, 1, "Two writers, one line.") +
        `<p>Two threads write two different variables on one line. Each write takes the line from the other core: it “will ping pong back and forth via the L3 cache”.</p>${SOURCE_MT}`,
      "The fourth rule: watch for false sharing. Two threads write two different variables, and neither writes the other's. But the variables sit on one cache line. Each write must take the line from the other core, and then the other core takes it back. Martin Thompson wrote that the line will ping pong back and forth via the L3 cache. Each thread is correct, and each is slowed by a neighbour it never touches. It has been called the silent performance killer, because it is far from obvious when looking at code.",
    ),
    rule(
      "The JVM owns the layout",
      `<p>The JVM chooses the field order, and a new release may change it.</p>` +
        `<p>Thompson's 2011 padding stopped working on Java 7. He guessed: “It seems Java 7 got clever and eliminated or re-ordered the unused fields”.</p>` +
        `<p>Java 8 added an annotation (JEP 142) that pads, 128 bytes by default. It is internal to the JDK, and restricted to trusted classes by default.</p>` +
        `<p>Our guidance: pad by hand, check the layout, measure after each upgrade.</p>`,
      "The fifth rule: in Java, the JVM owns the field layout, so you pad or annotate. In 2011 Thompson's padding stopped working on Java seven, and he guessed that the JVM had eliminated or re-ordered the unused fields. Java eight added an annotation, JEP one forty two, that asks the VM to pad, by default a hundred and twenty eight bytes, two lines. A flag lifts its restriction to trusted classes, but its package is exported only to some JDK modules, so application code normally pads by hand. Check the layout after every JVM upgrade, and measure.",
    ),

    example(
      "A chain of levels",
      code(javaSnippet(CHAIN, "chain-find")) +
        `<p>Suppose each of 20 hops misses at 100 ns: 2 µs, the whole stage.</p>`,
      "Our first case is the order book as a chain, one object for each price level. To find a price, the code follows one pointer after another. Each level is a separate object, allocated at a different time, so each hop may land on a different cache line. Suppose every one of twenty hops misses the cache at a hundred nanoseconds. That is two microseconds, the whole stage, and the lookup has not yet changed the book.",
    ),
    example(
      "Arrays of longs",
      code(javaSnippet(ARRAYS, "array-find")) +
        `<p>160 bytes: 3 or 4 lines. Suppose 100 ns a miss: 0.3 to 0.4 µs. Both tested: same book.</p>`,
      "Our second case is the same book as two arrays, one of prices and one of sizes. The lookup scans the prices only, side by side. Twenty prices of eight bytes are one hundred sixty bytes, which is three cache lines, or four when the array does not start on a line. Suppose each misses at a hundred nanoseconds: three to four tenths of a microsecond, instead of two. The sizes array is touched once, at the level that matches. A test confirms that both layouts hold exactly the same book.",
    ),
    example(
      "Two counters, one line",
      `<p>Martin Thompson, 2011: each thread updates its own counter, a volatile long.</p>` +
        `<p>On his 4-core Nehalem, with padding: “near linear scale up with threads”. Without it: “increased execution time”.</p>` +
        `<p>He wrote that “7 longs” pad a line: 7 × 8 + 8 = 64 bytes. His test class used six.</p>` +
        `<p class="small">His caveat: “we cannot be sure where the VolatileLongs will be laid out in memory.”</p>`,
      "Our precedent is Martin Thompson's two counters on one cache line. In 2011 he ran threads that each updated their own counter, a volatile long. On his four-core Nehalem, with padding between the counters, he got near linear scale up with threads. Without it, the run took longer. He wrote that seven longs pad a cache line between fields: seven times eight, plus the counter's own eight, is sixty four bytes. His test class itself used six. His caveat: you cannot be sure where such objects land in memory.",
    ),

    questionSlide({
      id: "jl2-count-the-misses",
      heading: "Which change helps",
      stem: "A book update does 20 reads that miss the cache at 100 ns each, and 200 ns of other work. Which change helps most?",
      options: [
        "Halve the other work",
        "Halve the misses",
        "Drop all other work",
        "Add a second thread",
      ],
      answer: 1,
      why: "The 20 misses cost 2,000 ns. Halving them saves 1,000 ns. Halving the other work saves 100 ns, and dropping it saves 200. A second thread does not shorten a single update. Count the misses first.",
      say: "A book update does 20 reads that miss the cache at 100 nanoseconds each, and 200 nanoseconds of other work. Which change helps most? Tap the answer you think is right.",
      teaches: heading("Principle", "Count the misses"),
    }),
    questionSlide({
      id: "jl2-chain-or-array",
      heading: "Which layout",
      stem: "A book's 16 levels were made one by one over the day. A strategy scans all 16 each tick. Which layout misses the cache least?",
      options: [
        "A chain of level objects",
        "Both: 16 reads either way",
        "Neither: both miss on each",
        "An array of longs",
      ],
      answer: 3,
      why: "In an array of longs the prices sit side by side, so one line serves several reads. Levels made one by one are separate objects, and each hop may land on a different line.",
      say: "A book's 16 levels were made one by one over the day. A strategy scans all 16 each tick. Which layout misses the cache least? Tap the answer you think is right.",
      teaches: heading("Rules", "Arrays beat chains"),
    }),
    questionSlide({
      id: "jl2-prices-only",
      heading: "Prices only",
      stem: "A scan reads the price of 1,000 levels but the size of two. Levels are objects with six fields. What cuts the lines it touches?",
      options: [
        "Keep prices in one array",
        "Make the level class final",
        "Pad each level to a line",
        "Sort the levels by size",
      ],
      answer: 0,
      why: "Prices in one array put eight prices on each line. Objects with six fields bring the other fields along, so the scan touches many more lines. Final does nothing for layout, and padding every level makes it worse.",
      say: "A scan reads the price of 1,000 levels but the size of two. Levels are objects with six fields. What cuts the lines it touches? Tap the answer you think is right.",
      teaches: heading("Rules", "Keep it together"),
    }),
    questionSlide({
      id: "jl2-two-counters",
      heading: "Slower with two",
      stem: "Two threads write their own counters, one writer each. Both slow down. The counters are fields of one object. Why?",
      options: [
        "A lock guards the object",
        "The counters are too small",
        "They share one cache line",
        "The collector moves them",
      ],
      answer: 2,
      why: "Fields of one small object usually sit next to each other, on one 64-byte line. Each write takes the line from the other core, so both threads wait. There is no lock in the description, and size and the collector are not the cause.",
      say: "Two threads write their own counters, one writer each. Both slow down. The counters are fields of one object. Why? Tap the answer you think is right.",
      teaches: heading("Rules", "False sharing"),
    }),
    questionSlide({
      id: "jl2-padding-gone",
      heading: "Padding that vanished",
      stem: "Seven unused longs sat between two hot counters, and it worked. After a JVM upgrade the slowdown is back. Likeliest cause?",
      options: [
        "A lock appeared in the code",
        "The field layout changed",
        "Cache lines shrank to 32 bytes",
        "The counters became volatile",
      ],
      answer: 1,
      why: "The JVM owns the field layout, and a new release may lay fields out differently. Java 27 also cuts every header from 96 to 64 bits by default (JEP 534), so objects shrink and fields shift. Check the layout and measure after each upgrade.",
      say: "Seven unused longs sat between two hot counters, and it worked. After a JVM upgrade the slowdown is back. What is the likeliest cause? Tap the answer you think is right.",
      teaches: heading("Rules", "The JVM owns the layout"),
    }),
  ],
};

export default deck;
