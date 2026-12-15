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
 * Session 14 of the Java for low-latency trading course: the standard hash map on the hot path.
 * Principle: the usual cost of a map is not its cost; know what one call allocates, what one call
 * can stall on, and what order a loop gives back. Rules: an entry is a chain of objects, capacity
 * is not entries, one put pays for the resize, a map never shrinks, its order is no promise, and
 * where a standard map is fine. Cases: a put of 19 milliseconds, and cancels sent in two orders.
 * It charges the budget row "Update the book". Every fact is in
 * `java-low-latency/sources-14-16.md`; the Java is in `java/lowlatency/hashmap`.
 */

const MAPS = "lowlatency/hashmap/Maps.java";
const CANCEL = "lowlatency/hashmap/CancelAll.java";

const SRC_RUN = `<span class="small">Measured on Java 25, default settings, one desktop machine</span>`;
const SRC_DOC = `<span class="small">HashMap, Java 25 API documentation</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  entry: "An entry is a chain of objects",
  capacity: "Capacity is not entries",
  resize: "One put pays for the resize",
  shrink: "It never shrinks",
  order: "The order is no promise",
  fine: "Where a standard map is fine",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-14-hashmap",
  version: 1,
  title: "The HashMap on the hot path",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 14. The map from order id to order is the first tool everyone takes. What one call allocates, what one call can stall on, and why a loop over it can send orders out differently. Facts are from the sources named.",
      "Welcome to session fourteen, on the standard hash map. The map from order id to order is the first tool everyone takes, and most of the time it is fast. This session looks at the other times: what one call allocates, what one call can stall on, and why a loop over a map can send your cancels out in a different order. Two cases follow, then five questions.",
    ),

    principle(
      "Every fill looks up an order",
      `<p>A fill arrives with an order id. The engine must find the order, so it keeps a map from id to order.</p>` +
        `<p>In a map of 1.7 million orders, a lookup takes roughly 50 to 150 nanoseconds. ${SRC_RUN}</p>` +
        `<p>That is the number everyone remembers. It is not the one that hurts.</p>`,
      "A fill arrives from the exchange, and it carries an order id. The engine has to find the order, so it keeps a map from the id to the order. We looked up orders in random order, in a standard map of one point seven million, with Java 25 on one desktop machine. A lookup took roughly fifty to a hundred and fifty nanoseconds. That is small against a budget in microseconds, and it is the number everyone remembers. But session one showed that the typical case is not the one that hurts. The slow one is.",
    ),
    principle(
      "Three questions for any map",
      `<p>${hl("Know what one call allocates, what one call can stall on, and what order a loop gives back.")}</p>` +
        `<p>This session charges the row Update the book: 2 µs. The budget is made up.</p>` +
        `<p>The lookup fits it easily. The resize of a large map does not: at 1.6 million orders it misses by thousands of times.</p>`,
      "So here is the principle. Before a map goes on the hot path, know three things: what one call allocates, what one call can stall on, and what order a loop over it gives back. This session charges the row called update the book, two microseconds, and remember that the budget is made up. The normal lookup fits that row easily. The put that makes a large table grow does not. At one point six million orders it misses by a factor of thousands.",
    ),

    rule(
      T.entry,
      `<p>The table holds a pointer to a node. The node points to a boxed key and to your order.</p>` +
        `<p>A new order allocates 56 bytes: a node of 32 and a Long of 24. ${SRC_RUN}. With compact headers, the default from Java 27, it is 40. With ZGC it is 64.</p>` +
        env(
          "example",
          "Suppose 100,000 new orders a second. The map alone makes 5.6 MB of objects a second, before the orders.",
          { number: 1 },
        ),
      "Rule one: an entry is a chain of objects. The table holds a pointer to a node. The node points to a boxed key, and to your order. So a lookup follows pointer after pointer, and session two showed what each miss can cost. A put of a new order allocates fifty six bytes on Java 25: thirty two for the node, and twenty four for the boxed long. Other settings change the digits: forty with compact headers, sixty four with the Z collector. Suppose a hundred thousand new orders a second. The map alone makes more than five megabytes of objects a second. They live as long as the orders do.",
    ),
    rule(
      T.capacity,
      code(javaSnippet(MAPS, "size")) +
        `<p>The table grows past three quarters full. 1,000 becomes 1,024 slots: it grows at entry 769.</p>`,
      "Rule two: capacity is not entries. The number you give the constructor is the size of the table, rounded up to a power of two. And the table grows when it is more than three quarters full. So a map built with a thousand gets a table of one thousand and twenty four slots, and it grows when entry seven hundred and sixty nine goes in. The second method takes the number of orders instead, and picks a table that holds them. It came in with Java 19. Search your code for the first form, and ask which number was meant.",
    ),
    rule(
      T.resize,
      table(
        1,
        "The put that made the table grow, ids counting up.",
        ["Entries", "That put took"],
        [
          ["49 thousand", "about 0.3 ms"],
          ["197 thousand", "about 2 ms"],
          ["786 thousand", "about 9 ms"],
          ["1.6 million", "about 19 ms"],
        ],
      ) +
        `<p>${SRC_RUN}</p>` +
        `<p>The unlucky put moves every entry. Size the map before the open, for the most orders live at once.</p>`,
      "Rule three: one put pays for the resize. When the table grows, every entry moves to the new table, inside one unlucky put. At about two hundred thousand entries that put took around two milliseconds. At one point six million it took about nineteen. Those ids counted up, which is the easy case. With random ids, the last one took around fifty. In our runs the collector did not cause it, so the collector's log did not show it. Read the size of these times, not the digits. The fix is simple: size every hot map before the open, for the most orders that could be live at once.",
    ),
    rule(
      T.shrink,
      `<p>Remove and clear empty the slots. The table keeps its size.</p>` +
        `<p>A loop “requires time proportional to the "capacity"” plus the entries. ${SRC_DOC}</p>` +
        `<p>100 orders in 4 million slots: a loop took about 3 ms, sometimes more. In 256 slots: under 0.05 ms. ${SRC_RUN}</p>` +
        `<p>A big table is safe to look up in, and slow to loop over or clear.</p>`,
      "Rule four: it never shrinks. Remove and clear empty the slots, but the table keeps its size. The documentation says that a loop over the map requires time proportional to the capacity, plus the number of entries. So we put a hundred orders into a table of four million slots, and one loop over them took about three milliseconds, sometimes more. In a table of two hundred and fifty six slots it took a small fraction of that. A big table is safe for lookups. It is slow to loop over, and slow to clear.",
    ),
    rule(
      T.order,
      `<p>The class “makes no guarantees as to the order of the map”. ${SRC_DOC}</p>` +
        `<p>The order follows hash codes and the table size. An enum's hash code belongs to the object, not to its name, so two running copies of one program can differ.</p>` +
        `<p>If the order reaches an outbound message, use an enum map, an array, or sort the ids first.</p>`,
      "Rule five: the order is no promise. The documentation says that this class makes no guarantees as to the order of the map. The order follows the hash codes and the table size. Numbers and strings compute their hash code from their value, so it is the same in every run. Even then, a standby whose table has another size can loop in another order. An enum is worse. Its hash code belongs to the object, so two running copies of the same program can differ, if one of them hashed other objects first. If that order reaches an outbound message, use an enum map or an array, or sort the ids before you act.",
    ),
    rule(
      T.fine,
      `<p><b>Keep it</b>: settings, start-up, admin tools. Nobody waits for them.</p>` +
        `<p><b>Use an array</b>: when ids are small and dense, such as an instrument index. No hashing at all.</p>` +
        `<p><b>Use a primitive map</b>: when ids are spread out, as order ids often are. Session 16 opens one up.</p>`,
      "Rule six: know where a standard map is fine. For settings, for start-up work, for admin tools, keep it. It is clear, everyone knows it, and nobody on the hot path is waiting for it. When ids are small and dense, such as an instrument index that counts up from zero, use an array, and do no hashing at all. When ids are spread out, as order ids on the hot path often are, use a map built for primitive keys. It has no nodes and no boxed keys. Session sixteen opens one up.",
    ),

    example(
      "A put of 19 milliseconds",
      env(
        "example",
        "Suppose the order map was never sized. On a busy day it passes 1.5 million live orders at 2 in the afternoon.",
        { number: 2 },
      ) +
        `<p>One put takes about 19 ms. That is 950 whole budgets of 20 µs.</p>` +
        `<p>At 100,000 ticks a second, 1,900 ticks arrive and wait behind it.</p>` +
        `<p>The quiet days never showed it. The busiest day did.</p>`,
      "First case: a put of nineteen milliseconds. Suppose nobody sized the order map. On most days it grows early, when little is happening. On a busy day it passes one and a half million live orders at two in the afternoon, and one put moves all of them. Nineteen milliseconds is nine hundred and fifty whole budgets of twenty microseconds. At a hundred thousand ticks a second, nineteen hundred ticks arrive and wait behind that one put. Quiet days never showed the problem. It waited for the day that mattered most.",
    ),
    example(
      "Cancels in two orders",
      code(javaSnippet(CANCEL, "cancel")) +
        `<p>With a hash map keyed by this enum, buys came first in one version of a program, sells first in another.</p>`,
      "Second case: cancels in two orders. At the close, this code cancels everything in a map from side to orders. We looped over a standard hash map with the same two keys on Java 25, in two versions of a small program. The only difference was one extra object hashed at start-up. In one version the buys came first. In the other the sells did, every time we ran it. Session twelve needs a standby to send exactly what the main engine sends. This loop can break that, and a test that runs the same build again and again will pass every time. An enum map always loops in the declared order, so the fix is one line.",
    ),

    questionSlide({
      id: "jl14-two-thousand-orders",
      heading: "Two thousand orders",
      stem: "A hash map is built with the number 2,048. During the day, 2,000 orders are live at once. What happens?",
      options: [
        "It holds all 2,000 as built",
        "It refuses the last orders",
        "It grows during the day",
        "It shrinks to fit 2,000",
      ],
      answer: 2,
      why: "The number is the size of the table, and the table grows past three quarters full. Three quarters of 2,048 is 1,536, so the map grows at entry 1,537. Use the method that takes a count of entries.",
      say: "A hash map is built with the number two thousand and forty eight. During the day, two thousand orders are live at once. What happens? Tap the answer you think is right.",
      teaches: heading("Rules", T.capacity),
    }),
    questionSlide({
      id: "jl14-one-slow-put",
      heading: "One slow put",
      stem: "Puts take well under a microsecond all day. One takes 9 milliseconds, and the collector did not run. What is the likely cause?",
      options: [
        "The table grew",
        "A key was boxed",
        "The map was cleared",
        "Two ids were equal",
      ],
      answer: 0,
      why: "When the table grows, one put moves every entry to the new table. At about 800 thousand entries that took about 9 ms on our machine. Size the map before the open.",
      say: "Puts take well under a microsecond all day. One takes nine milliseconds, and the collector did not run. What is the likely cause? Tap the answer you think is right.",
      teaches: heading("Rules", T.resize),
    }),
    questionSlide({
      id: "jl14-almost-empty",
      heading: "Almost empty",
      stem: "After the peak, a map that held 3 million orders holds 100. A loop over it still takes milliseconds. Why?",
      options: [
        "The removed orders are still there",
        "The 100 keys are boxed",
        "The loop sorts them first",
        "It visits every slot",
      ],
      answer: 3,
      why: "Removing entries does not shrink the table. A loop takes time in proportion to the slots plus the entries, so it walks millions of empty slots to find 100 orders.",
      say: "After the peak, a map that held three million orders holds a hundred. A loop over it still takes milliseconds. Why? Tap the answer you think is right.",
      teaches: heading("Rules", T.shrink),
    }),
    questionSlide({
      id: "jl14-standby-differs",
      heading: "The standby differs",
      stem: "A standby replays the same events but sends its cancels in another order. They come from a hash map keyed by an enum. The fix?",
      options: [
        "Size the map for the peak",
        "Use an enum map",
        "Clear the map before the loop",
        "Give both machines more memory",
      ],
      answer: 1,
      why: "An enum's hash code belongs to the object, so it can differ between the main engine and its standby, and the loop follows the hash codes. An enum map loops in the declared order, always.",
      say: "A standby replays the same events but sends its cancels in another order. They come from a hash map keyed by an enum. What is the fix? Tap the answer you think is right.",
      teaches: heading("Rules", T.order),
    }),
    questionSlide({
      id: "jl14-which-stays",
      heading: "Which one stays",
      stem: "A review lists four standard hash maps. Which one can stay as it is?",
      options: [
        "Live orders by order id",
        "State by instrument index",
        "Settings read at start-up",
        "Filled quantity by order id",
      ],
      answer: 2,
      why: "Nobody on the hot path waits for settings, so the clear and familiar map is right there. A dense index wants an array, and order ids on the hot path want a map with primitive keys.",
      say: "A review lists four standard hash maps. Which one can stay as it is? Tap the answer you think is right.",
      teaches: heading("Rules", T.fine),
    }),
  ],
};

export default deck;
