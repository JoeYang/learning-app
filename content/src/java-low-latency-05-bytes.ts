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
 * Session 5 of the Java for low-latency trading course: bytes, not objects. Principle: a message
 * is bytes at a fixed place, so read the field where it lies and build no object to look at it.
 * Rules: a flyweight is a window over a buffer, a fixed layout with fixed offsets, memory outside
 * the heap (memory segments today, Unsafe before), and a window is not a copy. Cases: decoding a
 * tick with no allocation, a flyweight kept after its buffer was reused, and SBE, the real
 * precedent. It charges the budget rows "Decode the tick" and "Encode the order, network out".
 * Every fact is in `java-low-latency/sources-03-05.md`; the Java is in `java/lowlatency/bytes`.
 */

const TICK_VIEW = "lowlatency/bytes/TickView.java";
const KEPT = "lowlatency/bytes/Kept.java";

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  reads: "Read it where it lies",
  window: "A flyweight is a window",
  layout: "Fixed layout, fixed offsets",
  segments: "Memory outside the heap",
  unsafe: "The old way: Unsafe",
  keep: "Do not keep the window",
  decode: "Decoding a tick, no allocation",
  kept: "A flyweight kept after reuse",
  sbe: "SBE: the same design",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-05-bytes",
  version: 1,
  title: "Bytes, not objects",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 5. A message is bytes at a fixed place: read the field where it lies, and build no object to look at it. Flyweights, fixed layouts, memory outside the heap, and a window that must not be kept. Facts are from the sources named.",
      "Welcome to session five, on bytes instead of objects. Session four showed how to reuse what you have. This session goes one step further: a message that arrives as bytes need never become an object at all. We cover flyweights, fixed layouts, memory outside the heap, the old way and the new way, and the rule that a flyweight is a window and must not be kept. Then three cases, and five questions.",
    ),

    principle(
      "A message is bytes",
      `<p>A tick arrives as bytes in a buffer. Decoding it into an object copies every field into new memory.</p>` +
        `<p>The fields were already there. Read them where they lie.</p>` +
        env(
          "example",
          "Suppose a tick object is 32 bytes. At 100,000 ticks a second that is 3.2 MB of garbage a second, to read three fields.",
          { number: 1 },
        ),
      "Start with how a message arrives. A tick comes in as bytes in a buffer. Decoding it into an object copies every field into new memory, and the object becomes garbage as soon as the handler is done. But the fields were already there, at known places in the buffer. Suppose a tick object takes thirty two bytes. At a hundred thousand ticks a second, that is three point two megabytes of garbage every second, just to read three fields.",
    ),
    principle(
      T.reads,
      `<p>${hl("A message is bytes at a fixed place. Read the field where it lies; do not build an object to look at it.")}</p>` +
        table(
          1,
          "The rows this session charges. The budget is made up.",
          ["Stage", "Budget"],
          [
            ["Decode the tick", "1 µs"],
            ["Encode the order, network out", "3 µs"],
          ],
        ),
      "That is the principle. A message is bytes at a fixed place. Read the field where it lies, and do not build an object to look at it. This session charges two rows of the budget: decode the tick, one microsecond, and encode the order and send it out, three microseconds. Remember that the budget numbers are made up. The second row is shared with session eleven, which covers the network.",
    ),

    rule(
      T.window,
      `<p>A flyweight is one object that holds a buffer and an offset. Point it at a message, and its getters read the bytes there.</p>` +
        `<p>One flyweight serves every message. Reading a field makes no object.</p>` +
        `<p>SBE's design: “The flyweight windows over the underlying buffer for direct encoding and decoding of messages.”</p>`,
      "Rule one: a flyweight is a window. It is one object that holds a buffer and an offset. Point it at a message, and its getters read the bytes at that place. The same flyweight serves every message, and reading a field makes no object. This is how SBE, the Simple Binary Encoding, describes its codecs: the flyweight windows over the underlying buffer, for direct encoding and decoding of messages.",
    ),
    rule(
      T.layout,
      code(javaSnippet(TICK_VIEW, "read")) +
        `<p>Each field has a size, an offset and a byte order. The wrong order reads another number.</p>`,
      "Rule two: a fixed layout with fixed offsets. Each field has a size, an offset and a byte order, and together they are the contract between the sender and the reader. In our model the price is eight bytes at offset zero, the quantity is four bytes at offset eight, and the instrument is four bytes at offset twelve: sixteen bytes in all. A reader that assumes the wrong byte order does not fail. It reads another number. SBE works this way: its schemas give each field an offset within the message.",
    ),
    rule(
      T.segments,
      `<p>Today's way: memory segments, final in Java 22 (JEP 454). A segment is “backed by a contiguous region of memory, located either off-heap or on-heap”.</p>` +
        `<p>Off-heap memory belongs to an arena. Once the arena is closed, access “will fail with an exception”. A read past the end fails too.</p>`,
      "Rule three: memory outside the heap. Today's way is memory segments, a standard API, final since Java 22 in JEP 454. A segment is backed by a contiguous region of memory, either off the heap or on it. Off-heap memory belongs to an arena. Close the arena, and any later access fails with an exception. A read past the end of a segment fails too, so a flyweight over a segment cannot read outside its memory.",
    ),
    rule(
      T.unsafe,
      `<p>The old way: sun.misc.Unsafe. Its memory-access methods were deprecated for removal in Java 23 (JEP 471). They warn once, at the first use, from Java 24 (JEP 498).</p>` +
        `<p>The plan was an exception from Java 26. Java 26 and 27 still only warn by default; removal comes later.</p>` +
        `<p>Libraries still use them: “many applications depend, directly or indirectly, on libraries that use the memory-access methods”.</p>`,
      "Rule four: the old way, Unsafe. The memory-access methods of sun dot misc dot Unsafe were deprecated for removal in Java 23, in JEP 471. Java 24 added a warning at the first use, in JEP 498. The JEP planned an exception from Java 26 or later, but Java 26 and Java 27 still only warn by default, and so does Java 25. Removal comes later. Libraries still use them: JEP 471 names Apache Hadoop and Cassandra. To find yours, the JEP points to a flight recorder event, jdk dot DeprecatedInvocation.",
    ),
    rule(
      T.keep,
      `<p>A flyweight is a window, not a copy. Point it at the next message and the old one is gone.</p>` +
        `<p>SBE: “If fields from the message need to be retained beyond the scope of processing a message then they must be stored separately (i.e. copied out).”</p>` +
        `<p>Our guidance: copy the values you keep, never the flyweight.</p>`,
      "Rule five: do not keep the window. A flyweight is a window, not a copy. Point it at the next message, and the old message is gone from view. The SBE design principles say it plainly: if fields from the message need to be retained beyond the scope of processing a message, they must be stored separately, that is, copied out. Our guidance: copy the values you keep, never the flyweight.",
    ),

    example(
      T.decode,
      table(
        2,
        "The layout of our 16-byte tick.",
        ["Field", "Bytes"],
        [
          ["Price, 8 bytes", "0 to 7"],
          ["Quantity, 4 bytes", "8 to 11"],
          ["Instrument, 4 bytes", "12 to 15"],
        ],
      ) +
        `<p>Ticks sit back to back. Counting from 0, tick n starts at byte 16 times n: the third at 32.</p>` +
        `<p>A million reads: nothing that grows. An object for each tick: one a tick.</p>`,
      "First case: decoding a market data tick with no allocation. Suppose our tick is sixteen bytes: the price takes bytes zero to seven, the quantity bytes eight to eleven, and the instrument bytes twelve to fifteen. Ticks are packed back to back, so tick number n, counting from zero, starts at sixteen times n. The third tick starts at byte thirty two. The check reads a million ticks through one flyweight, and the thread allocates nothing that grows with the reads. Building an object for each tick allocates at least one object a tick.",
    ),
    example(
      T.kept,
      code(javaSnippet(KEPT, "kept")) +
        `<p>The buffer was refilled. The window named last reads 5,031, not 5,025.</p>`,
      "Second case: a flyweight kept after its buffer was reused. The handler keeps a flyweight on the receive buffer, as the last tick. The next read fills the same buffer with the next tick. The kept flyweight is a window, so it reads five thousand and thirty one, not the five thousand and twenty five that was there. Nothing was thrown. The fix is rule five: copy the price out before the next read, and the check shows that the copy stays.",
    ),
    example(
      T.sbe,
      `<p>SBE is “an OSI layer 6 presentation for encoding and decoding binary application messages for low-latency financial applications”.</p>` +
        `<p>Its codecs are “allocation-free by employing the flyweight pattern”. Its layout advice: fields “sorted in order by type and descending size”. Ours: 8, 4, 4.</p>`,
      "Third case: the real precedent, SBE, the Simple Binary Encoding. Its README calls it an OSI layer six presentation for encoding and decoding binary application messages for low latency financial applications. You describe the messages in a schema, and the tool can generate compilable stubs to encode and decode them. Its design principles call the codecs allocation free by employing the flyweight pattern, and advise sorting fields by type and descending size. Our tick follows both: eight bytes, then four, then four. Our model is a sketch of the idea, not SBE.",
    ),

    questionSlide({
      id: "jl5-wrap-at-48",
      heading: "Wrapped at byte 48",
      stem: "Ticks of 16 bytes are packed back to back. A flyweight is wrapped at byte 48. Which tick does it read?",
      options: [
        "The third",
        "The fourth",
        "The fifth",
        "None: 48 is not a tick start",
      ],
      answer: 1,
      why: "Tick n, counting from 0, starts at byte 16 times n. 48 is 16 times 3, so the flyweight reads tick number 3, the fourth tick.",
      say: "Ticks of 16 bytes are packed back to back. A flyweight is wrapped at byte 48. Which tick does it read? Tap the answer you think is right.",
      teaches: heading("Cases", T.decode),
    }),
    questionSlide({
      id: "jl5-previous-tick",
      heading: "The kept flyweight",
      stem: "A handler keeps a flyweight on a tick; the next read refills the buffer. Prices: 5,025, then 5,031. What does it read?",
      options: [
        "5,025, the old price",
        "Zero: the field was cleared",
        "An error: the window was kept",
        "5,031, the new price",
      ],
      answer: 3,
      why: "A flyweight is a window on the buffer, not a copy. When the next read refills the buffer, the kept window reads the new bytes: 5,031. Copy the 5,025 out first if you need it.",
      say: "A handler keeps a flyweight on a tick; the next read refills the buffer. The prices are 5,025, then 5,031. What does it read? Tap the answer you think is right.",
      teaches: heading("Cases", T.kept),
    }),
    questionSlide({
      id: "jl5-big-endian",
      heading: "The other byte order",
      stem: "The price is 8 bytes at offset 0, little-endian. A sender writes 5,025 big-endian. What does the flyweight read?",
      options: [
        "5,025: the same bytes",
        "An exception is thrown",
        "A different number",
        "Zero: the offset is wrong",
      ],
      answer: 2,
      why: "Byte order is part of the layout. The same eight bytes in the other order are another number, and nothing fails: the flyweight just reads at the offset in the order it was told.",
      say: "The price is 8 bytes at offset 0, little-endian. A sender writes 5,025 big-endian. What does the flyweight read? Tap the answer you think is right.",
      teaches: heading("Rules", T.layout),
    }),
    questionSlide({
      id: "jl5-unsafe-in-25",
      heading: "A library on the path",
      stem: "A library on the engine's path calls the Unsafe memory methods. What happens on Java 25?",
      options: [
        "Runs, warns once",
        "Fails: removed in 25",
        "Fails at start",
        "Runs, no warning",
      ],
      answer: 0,
      why: "The methods are deprecated for removal and warn at the first use in Java 25. They are not removed, and Java 26 and 27 still only warn by default.",
      say: "A library on the engine's path calls the Unsafe memory methods. What happens on Java 25? Tap the answer you think is right.",
      teaches: heading("Rules", T.unsafe),
    }),
    questionSlide({
      id: "jl5-closed-arena",
      heading: "After the arena closed",
      stem: "A flyweight still points at a segment whose arena was closed. What does a read do?",
      options: [
        "Returns zero",
        "Fails with an exception",
        "Returns the old bytes",
        "Reads whatever is there now",
      ],
      answer: 1,
      why: "Off-heap memory ends with its arena, and an access after that fails with an exception. A segment cannot give back bytes that were freed.",
      say: "A flyweight still points at a segment whose arena was closed. What does a read do? Tap the answer you think is right.",
      teaches: heading("Rules", T.segments),
    }),
  ],
};

export default deck;
