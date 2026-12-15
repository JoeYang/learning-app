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
 * Session 17 of the Java for low-latency trading course: how many bytes an order takes, and where
 * they sit. Principle: work out the bytes before you choose the structure, then count the jumps.
 * Rules: header plus fields rounded up to 8, what one more field costs, pointers of 4 bytes or 8,
 * an array of orders that holds no orders, neighbours that scatter over a day, and weighing an
 * object with the JDK alone. Cases: the size of a book, and a heap that grew past 32 GB. It
 * charges the budget row "Update the book". Session 2 taught the cache line; this one counts what
 * goes on it. Every fact is in `java-low-latency/sources-17-19.md`; the Java is in
 * `java/lowlatency/size`.
 */

const ORDER = "lowlatency/size/Order.java";
const SIZES = "lowlatency/size/Sizes.java";

const SRC_RUN = `<span class="small">Measured on Java 25</span>`;
const SRC_JVM = `<span class="small">HotSpot source code</span>`;
const SRC_GUIDE = `<span class="small">Oracle's Java 25 VM guide</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  add: "Header, fields, round up",
  field: "One more field: free, or 8 bytes",
  pointer: "A pointer is 4 bytes, or 8",
  array: "An array of orders holds no orders",
  scattered: "Side by side, or scattered",
  weigh: "Weigh it, don't guess",
  book: "Size the book first",
  heap: "From 31 GB to 33",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-17-object-size",
  version: 1,
  title: "How big is an order?",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 17. An order takes more bytes than its fields, and a list of orders is a list of pointers. How to work out the size, what one more field costs, and why the same scan gets slower over a day. Facts are from the sources named.",
      "Welcome to session seventeen, on the size of an object. Session two showed that memory is fetched in lines of sixty four bytes. This session counts what goes on those lines. How many bytes does an order really take? What does one more field cost? Why does a list of orders hold no orders, and why can the same scan get slower over a day? Two cases follow: sizing a book, and a heap that grew too far. Then five questions.",
    ),

    principle(
      "Guess its size",
      code(javaSnippet(ORDER, "order")) +
        `<p>41 bytes of fields. Java gives it 56. ${SRC_RUN}</p>`,
      "Look at this order, and guess its size. It has three long values, two ints, one byte for the side, and two pointers that link it into the queue at its price. That is forty one bytes of fields. On Java 25, with default settings, each order takes fifty six. The other fifteen bytes are a header that every object carries, twelve bytes, and three bytes of padding. Fifteen bytes sounds like nothing. But a book may hold a hundred thousand of these, and the processor has to fetch them.",
    ),
    principle(
      "Bytes, then jumps",
      `<p>${hl("Work out the bytes before you choose the structure. Then count the jumps it takes to reach them.")}</p>` +
        `<p>Bytes decide how much of the book fits in the cache. Jumps decide how long you wait when it does not fit.</p>` +
        `<p>This session charges the row Update the book: 2 µs. The budget is made up.</p>`,
      "Here is the principle. Work out the bytes before you choose the structure, and then count the jumps it takes to reach them. The bytes decide how much of your book fits in the cache. The jumps, from pointer to pointer, decide how long you wait when it does not fit. Both can be worked out on paper, before you write a line of code. This session charges the row called update the book, two microseconds, and remember that the budget is made up.",
    ),

    rule(
      T.add,
      table(
        1,
        "Bytes for one object.",
        ["Its fields", "Usual", "Compact"],
        [
          ["none", "16", "8"],
          ["one flag", "16", "16"],
          ["one long", "24", "16"],
          ["long, int", "24", "24"],
          ["long, two ints", "32", "24"],
        ],
      ) +
        `<p>Add the fields to a header of 12 bytes. Round up to 8. ${SRC_RUN}</p>` +
        `<p>A compact header is 8 bytes: the default from Java 27 (JEP 534).</p>`,
      "Rule one: header, plus fields, rounded up. Every object starts with a header. On Java 25 it is twelve bytes by default. Add the bytes of the fields, then round up to a multiple of eight. So an object with one long is twelve plus eight, which is twenty, rounded up to twenty four. With a long and an int it is exactly twenty four. One more int, and it is thirty two. Compact headers take eight bytes instead of twelve. You can switch them on in Java 25, and they are the default from Java 27. We checked the rule on every class in this session, and it held each time.",
    ),
    rule(
      T.field,
      `<p>Our order and its header use 53 bytes, so Java gives it 56. Three are spare.</p>` +
        `<p><b>Add a flag</b>: still 56. It was free.</p>` +
        `<p><b>Add an int</b>: 64, on every order. ${SRC_RUN}</p>` +
        `<p>The order in which you declare them changes nothing here. The JVM places the fields itself, by size, and fills the gaps. ${SRC_JVM}</p>`,
      "Rule two: one more field is free, or it costs eight bytes. Our order and its header use fifty three bytes, so Java rounds up to fifty six, and three bytes are spare. Add a flag of one byte, and the size stays at fifty six. Add an int of four bytes, and it no longer fits: every order now takes sixty four. If you come from C or C plus plus, you may want to sort the fields by hand. There is no need. The JVM places the fields itself, by size, and fills the gaps. We declared the same fields in a careless order, and the size did not change.",
    ),
    rule(
      T.pointer,
      table(
        2,
        "Bytes, with each kind of pointer.",
        ["Object", "4-byte", "8-byte"],
        [
          ["Our order", "56", "64"],
          ["Array of ten orders", "56", "96"],
        ],
      ) +
        `<p>${SRC_RUN}</p>` +
        `<p>Small pointers work for “a heap size of up to about 32 gigabytes”. ${SRC_GUIDE}</p>` +
        `<p>Above that, with default settings, each pointer takes 8 bytes. With ZGC it takes 8 in any heap. ${SRC_JVM}</p>`,
      "Rule three: a pointer is four bytes, or eight. Java can store a pointer in four bytes, because objects start at multiples of eight, so it stores the address divided by eight. That works for a heap of up to about thirty two gigabytes. Above that, with default settings, each pointer takes eight bytes. Our order grows from fifty six to sixty four, and an array of pointers nearly doubles. The Z collector does not support small pointers at all, so there it is eight bytes in any heap. So the size of your order is not one number. It depends on the heap and on the collector.",
    ),
    rule(
      T.array,
      `<p>A new array of a million orders is 4 MB of empty pointers. No order exists yet: each is made later, somewhere else.</p>` +
        table(
          3,
          "A million of our orders.",
          ["Kept as", "Takes"],
          [
            ["objects, and their array", "60 MB"],
            ["one array for each field", "41 MB"],
          ],
        ) +
        `<p>One array for each field has no headers and no padding. Pointers become slot numbers of 4 bytes.</p>`,
      "Rule four: an array of orders holds no orders. Make a new array for a million orders, and you get four megabytes of empty pointers. No order exists yet. Each one is made later, somewhere else in memory, and the array only points to it. In C plus plus terms, it is a vector of pointers, never a vector of structs. With its slot in the array, each of our orders takes sixty bytes. Keep the fields in separate arrays instead, with slot numbers in place of the two pointers, and an order takes forty one. Then order number seventeen is slot seventeen in every array.",
    ),
    rule(
      T.scattered,
      table(
        4,
        "One price from each of 4 million orders.",
        ["Layout", "Each read"],
        [
          ["One array of prices", "0.4 ns"],
          ["Orders, as first made", "3 ns"],
          ["Orders, after a busy day", "7 ns"],
          ["Scattered, in a chain", "140 ns"],
        ],
      ) +
        `<p>${SRC_RUN}</p>` +
        `<p>New objects sit side by side. Replace them all day, and neighbours in the array are far apart in memory.</p>`,
      "Rule five: side by side, or scattered. We read one price from each of four million orders. From a plain array of prices, each took under half a nanosecond. From orders that were made in one loop, about three, because new objects sit side by side. Then we replaced orders at random, as a busy day would, and the same scan took about seven. Last, we linked scattered orders in a chain. Each read took about a hundred and forty, because the processor learns the next address only when the last order has arrived. Most benchmarks make their orders in one loop, so they only ever see the second row.",
    ),
    rule(
      T.weigh,
      code(javaSnippet(SIZES, "bytes")) +
        `<p>Run it with the flags of production. The collector, the heap and the headers all change the answer.</p>`,
      "Rule six: weigh it, don't guess. The thread keeps its own count of the bytes it has allocated. So read the count, make ten thousand objects, read it again, and divide. Keep every object, or the compiler may remove it. Throw the first round away, because it also pays for loading the class. Run this with the flags of production, since the collector, the heap size and the headers all change the answer. To see where each field sits, and where the gaps are, use Java Object Layout, a small tool from the OpenJDK project.",
    ),

    example(
      T.book,
      `<p>Suppose a book of 2,000 levels and 50,000 live orders, with a standard map from id to order.</p>` +
        table(
          5,
          "The book, before any work is done.",
          ["Part", "Takes"],
          [
            ["Levels, 40 bytes each", "80 KB"],
            ["Orders, 56 bytes each", "2.8 MB"],
            ["The map, from session 14", "3.3 MB"],
          ],
        ) +
        `<p>With default headers, the map weighs more than the orders. Cut 8 bytes from each order, and you save 0.4 MB of 6.2.</p>`,
      "First case: size the book first. Suppose a book with two thousand price levels and fifty thousand live orders, and a standard map from order id to order. The levels take eighty kilobytes, and the orders two point eight megabytes. The map takes three point three, because each entry costs fifty six bytes, as session fourteen showed, and then there is the table. So, with default headers, the map weighs more than the orders it finds. With compact headers it is two and a half, still almost as much. Cutting eight bytes from each order saves four tenths of a megabyte. The map from session sixteen would save far more. Do this sum first, and compare the total with your cache.",
    ),
    example(
      T.heap,
      env(
        "example",
        "Suppose a replay tool keeps 430 million orders in arrays, in a heap of 31 GB. At 60 bytes each, they take 24 GB. Free: 7 GB.",
        { number: 1 },
      ) +
        `<p>Someone raises the heap to 33 GB, to be safe.</p>` +
        `<p>Every pointer now takes 8 bytes. Each order takes 72 with its slot: 28.8 GB. Free: 4.2 GB.</p>` +
        `<p>They added 2 GB, and lost almost 3.</p>`,
      "Second case: from thirty one gigabytes to thirty three. Suppose a replay tool keeps four hundred and thirty million orders in arrays. At sixty bytes each, with the slot in the array, they take twenty four gigabytes, and seven are free. Someone raises the heap to thirty three gigabytes, to be safe. That crosses the line, so every pointer now takes eight bytes. Each order takes seventy two, and the same orders now take almost twenty nine gigabytes. Only four point two are free. They added two gigabytes, and lost almost three. Our guidance: stay under thirty two, or go well past it.",
    ),

    questionSlide({
      id: "jl17-one-more-flag",
      heading: "One more flag",
      stem: "An order and its header use 53 bytes, so Java gives it 56. You add a flag of one byte. What does each order take now?",
      options: ["57 bytes", "64 bytes", "56 bytes", "60 bytes"],
      answer: 2,
      why: "The total is rounded up to 8, and 54 still rounds up to 56: the flag uses a byte that was padding. A field of 4 bytes would have made it 64.",
      say: "An order and its header use fifty three bytes, so Java gives it fifty six. You add a flag of one byte. What does each order take now? Tap the answer you think is right.",
      teaches: heading("Rules", T.field),
    }),
    questionSlide({
      id: "jl17-made-at-start-up",
      heading: "Made at start-up",
      stem: "A team makes an array for a million orders at start-up, so that the day makes no garbage. New orders still allocate. Why?",
      options: [
        "The array is one slot too small",
        "The array holds only pointers",
        "The collector emptied the array",
        "The orders are boxed on the way in",
      ],
      answer: 1,
      why: "A new array of orders is a block of empty pointers. No order exists until someone makes one. Make the orders at start-up too, or keep one array for each field.",
      say: "A team makes an array for a million orders at start-up, so that the day makes no garbage. New orders still allocate. Why? Tap the answer you think is right.",
      teaches: heading("Rules", T.array),
    }),
    questionSlide({
      id: "jl17-slower-by-evening",
      heading: "Slower by the evening",
      stem: "A scan over an array of orders gets slower during the day. The code and the number of orders are the same. What changed?",
      options: [
        "Where the orders sit",
        "The array's length",
        "The size of each header",
        "The price type",
      ],
      answer: 0,
      why: "Orders made together sit side by side. As they are replaced, neighbours in the array end up far apart in memory, and more reads miss the cache.",
      say: "A scan over an array of orders gets slower during the day. The code and the number of orders are the same. What changed? Tap the answer you think is right.",
      teaches: heading("Rules", T.scattered),
    }),
    questionSlide({
      id: "jl17-bigger-on-zgc",
      heading: "Bigger in production",
      stem: "A test on the default collector gives 56 bytes an order. Production runs the same class on ZGC, and gets 64. Why?",
      options: [
        "ZGC keeps two copies",
        "The fields moved",
        "ZGC adds a flag to each field",
        "Its pointers take 8 bytes",
      ],
      answer: 3,
      why: "ZGC has no 4-byte pointers, in any heap. The order holds two pointers, so it needs 8 bytes more. Measure with the flags of production.",
      say: "A test on the default collector gives fifty six bytes an order. Production runs the same class on the Z collector, and gets sixty four. Why? Tap the answer you think is right.",
      teaches: heading("Rules", T.pointer),
    }),
    questionSlide({
      id: "jl17-where-to-save",
      heading: "Where to save",
      stem: "A book's levels take 80 KB, its orders 2.8 MB, and its map from id to order 3.3 MB. Where can you save the most?",
      options: [
        "The levels",
        "The order's flags",
        "The map of ids",
        "The price",
      ],
      answer: 2,
      why: "The map is the largest part, and none of it is your data: nodes, boxed ids and a table. A map with primitive keys keeps ids and orders in two arrays.",
      say: "A book's levels take eighty kilobytes, its orders two point eight megabytes, and its map from id to order three point three megabytes. Where can you save the most? Tap the answer you think is right.",
      teaches: heading("Cases", T.book),
    }),
  ],
};

export default deck;
