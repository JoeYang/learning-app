import {
  code,
  env,
  hl,
  questionSlide,
  steps,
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
 * Session 22 of the Java for low-latency trading course: how data that many orders read can change
 * while they read it. Principle: build the new version beside the old one, then change one
 * reference. Rules: publish last, read it once for each order, never write to a published one,
 * compare-and-swap for two writers, what losing the race costs, and a value that went away and
 * came back (ABA). Cases: one order checked against two versions, and one pool slot given to two
 * orders. It charges the budget row "Risk checks at the gateway". Session 6 priced the rules for
 * sharing a word; this one shares a whole table by sharing one word. Every fact is in
 * `java-low-latency/sources-20-22.md`; the Java, a model, is in `java/lowlatency/snapshot`.
 */

const GATE = "lowlatency/snapshot/Gate.java";

const SRC_RUN = `<span class="small">Measured on Java 25</span>`;
const SRC_DOC = `<span class="small">Java 25 documentation</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  publish: "Build it all, then publish",
  once: "Read it once for each order",
  never: "Never write to a published one",
  swap: "Two writers: compare, then swap",
  lose: "Losing the race costs",
  aba: "Same value, different story",
  mix: "One order, two versions",
  slot: "One slot, two orders",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-22-snapshots",
  version: 1,
  title: "Change by swapping",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 22. Limits change while orders are checked against them. Build a new version, swap one reference, and no order waits or sees half a change. Then compare-and-swap, and the trap that object pools bring back. Facts are from the sources named.",
      "Welcome to session twenty two: change by swapping. The trading thread reads the limits on every order, and another thread must change them during the day. Session six showed how to share one word. This session shares a whole table by sharing one word. Then we look at what happens when two threads want to change it, what it costs to lose that race, and a trap that object pools bring back into Java. Two cases follow, then five questions.",
    ),

    principle(
      "Half old, half new",
      `<p>The risk check reads two limits of an instrument: the largest quantity, and the highest price. Another thread changes them during the day.</p>` +
        `<p>Change them in place, and an order can meet the new quantity with the old price. Volatile does not help: it orders each field, and not the pair.</p>` +
        `<p>Session 6 put the change under a lock. But the hot thread reads the limits on every order, so it would need that lock too, and could be made to wait.</p>`,
      "The risk check reads two limits for each instrument: the largest quantity, and the highest price. Another thread changes them during the day. If it changes them in place, one after the other, an order that arrives in between meets the new quantity with the old price. Making the fields volatile does not help. Volatile gives each field an order of its own, and does not tie two fields together. Session six put such a change under a lock. That is fine for the thread that changes the limits. But the hot thread reads them on every order, so it would need the same lock, and could be made to wait. This session takes the lock away.",
    ),
    principle(
      "Swap one reference",
      `<p>${hl("Build the new version beside the old one. Then change one reference.")}</p>` +
        `<p>A reader gets all of the old version, or all of the new one. It never waits.</p>` +
        `<p>On our model, the check took about 2 ns and made no garbage. ${SRC_RUN}</p>` +
        `<p>This session charges the row Risk checks at the gateway: 3 µs. The budget is made up.</p>`,
      "So here is the principle. Build the new version beside the old one, and when it is finished, change one reference. A reader gets all of the old version, or all of the new one, and it never waits. In C plus plus, the hard part is to know when the old version can be freed. In Java, a reader that still holds it keeps it alive, and the collector takes it later. On our model, the whole check took about two nanoseconds, and made no garbage. This session charges the row called risk checks at the gateway, three microseconds, and the budget is made up.",
    ),

    rule(
      T.publish,
      steps([
        "Copy the current limits into new arrays.",
        "Change the copy, and check it.",
        "Last, store the reference in a volatile field.",
      ]) +
        `<p>“A write to a volatile field happens-before every subsequent read of that same field.” ${SRC_DOC}</p>` +
        `<p>So a reader that sees the new reference also sees every write that came before it.</p>`,
      "Rule one: build it all, then publish. Copy the current limits into new arrays. Change the copy, and check it, while nobody can see it. The very last step is to store the reference in a volatile field. Java's documentation says that a write to a volatile field happens before every subsequent read of that same field. Everything that the writer did earlier comes along, so a reader that sees the new reference also sees every limit behind it. The copying is not done by the hot thread. For four thousand instruments it was sixty four kilobytes, and about five microseconds. The hot thread only finds the new arrays outside its cache. Its first check after a swap took about a fifth of a microsecond.",
    ),
    rule(
      T.once,
      code(javaSnippet(GATE, "check")) +
        `<p>One read into a local variable. Both limits then come from the same version, whatever the other threads do.</p>`,
      "Rule two: read it once for each order. The first line of this check reads the reference into a local variable. Everything after that uses the local one. If another thread swaps the reference in the middle of the check, this order does not notice: it finishes with the version it began with. If you read the reference twice, you may get two versions, and you are back to half old and half new. The first case shows what that can let through. If one event passes through several methods, read the reference at the top, and hand it down.",
    ),
    rule(
      T.never,
      `<p>One small correction, written straight into the live version, breaks every promise.</p>` +
        `<p>A final or volatile array protects the reference, not the slots. A write to a slot is a plain write: no rule says when another thread sees it, and an order can meet half of the change.</p>` +
        `<p>So copy any array you are given. Its owner may write to it again.</p>` +
        `<p>If you replay a log (session 12), send the new limits as an event on it.</p>`,
      "Rule three: never write to a published version. Somebody will want to correct one limit, and to write it straight into the live version. That breaks every promise. Declaring the array final, or volatile, protects the reference, and not the slots. A write to a slot is a plain write, with no rule behind it. And if two limits change, an order can arrive between the two writes, and you are back on the first slide. A correction is a new version. Also copy any array that you are given, because its owner may write to it again. And if your engine is rebuilt by replaying a log, as in session twelve, a swap from outside is not in the log. Then send the new limits as an event, and let the engine's own thread change them.",
    ),
    rule(
      T.swap,
      code(javaSnippet(GATE, "change")) +
        `<p>It swaps only if nobody else did since we looked. If somebody did, we build again from the newer version.</p>`,
      "Rule four: with two writers, compare, then swap. Suppose two threads change limits. Both read version seven. Both build a version eight. With a plain store, the second overwrites the first, and one change is lost without a trace. Compare-and-set stores the new reference only if the old one is still there, and says whether it did. If it did not, read again, and build again from the newer version. It compares references, not contents. With boxed numbers that is a trap. Two Long objects that both hold one million are two different objects, so the swap fails. With small numbers, such as a hundred, Java shares the objects, so it works in a test. For numbers, use an atomic long.",
    ),
    rule(
      T.lose,
      table(
        1,
        "One shared counter. Millions a second, all threads together, typical.",
        ["Threads", "1", "2", "4"],
        [
          ["Swap in a loop", "150", "35", "25"],
          ["Atomic add", "250", "100", "100"],
          ["LongAdder", "140", "300", "500"],
        ],
      ) +
        `<p>${SRC_RUN}</p>` +
        `<p>Fine for limits, which change rarely. Bad for a word that every order writes: give that one writer (session 7).</p>`,
      "Rule five: losing the race costs. Here, threads add to one shared counter. One thread did a hundred and fifty million a second with a compare and set loop. Four threads together did about a fifth of that, because they take the same cache line from each other, and losers must start again. For a plain count, use get and increment: on this processor it is one instruction, and never starts again. If many threads only count, a LongAdder spreads the count over several cells. But its total is not exact while others add, so it cannot give out order ids. For limits, which change a few times a day, the loop is fine. For a word that every order writes, go back to session seven, and give it one writer.",
    ),
    rule(
      T.aba,
      `<p>Compare-and-set asks whether the value is the same. It does not ask whether nothing happened.</p>` +
        `<p>A value can go from A to B and back to A. Then the swap succeeds, on old knowledge. This is called ABA.</p>` +
        `<p>With new objects it cannot happen: nobody is handed an object that you still hold. A pool does hand it out again.</p>` +
        `<p>The fix: put a count of changes beside the value, in one long.</p>`,
      "Rule six: the same value can have a different story. Compare and set asks one question: is the value still the one I saw? It does not ask whether nothing happened in between. A value can go from A to B, and back to A. Then the swap succeeds, although what you learned about A is out of date. This is called A B A. Plain Java hides it, because no new object takes the place of one that you still hold. But a pool hands the same object out again, and the trap is back. The fix is to put a count beside the value, in the same long, and to raise it with every change. Java's atomic stamped reference does the same, but it makes an object for every swap.",
    ),

    example(
      T.mix,
      env(
        "example",
        "Suppose a stock splits, ten for one. Before: at most 1,000 shares, at up to 100 dollars. After: 10,000 shares, at up to 10 dollars. Either way, an order is worth at most 100,000 dollars.",
        { number: 1 },
      ) +
        `<p>The check goes through the reference twice: for the price limit, and then for the quantity limit. The swap falls in between.</p>` +
        `<p>10,000 shares at 100 dollars pass: one million dollars. Neither version allows it.</p>`,
      "First case: one order, two versions. Suppose a stock splits, ten for one. Before the split, an order may have at most a thousand shares, at up to a hundred dollars. After it, ten thousand shares, at up to ten dollars. Either way, an order is worth a hundred thousand dollars at most. Now suppose the check goes through the reference twice. It reads the price limit from the old version: a hundred dollars. Then the swap happens. It reads the quantity limit from the new one: ten thousand shares. An order for ten thousand shares at a hundred dollars passes, and it is worth a million. Every version was right, and the order is ten times too large. One read into a local variable prevents it.",
    ),
    example(
      T.slot,
      `<p>Two threads share a pool. Its free slots are a stack: 0 on top, then 1, then 2.</p>` +
        steps([
          "Thread 1 wants slot 0. It notes that 1 comes next, and loses its core.",
          "Thread 2 takes 0, takes 1, and gives 0 back.",
          "Thread 1 wakes. Slot 0 is on top again, so its swap succeeds, and puts 1 on top.",
        ]) +
        `<p>Slot 1 is in use, and the pool hands it out again: two orders in one object.</p>`,
      "Second case: one slot, two orders. Two threads share a pool. Its free slots form a stack, with slot zero on top, then one, then two. Thread one wants slot zero. It notes that slot one comes next, and then it loses its core. Meanwhile thread two takes slot zero, takes slot one, and gives slot zero back. Now thread one wakes up. Is slot zero still on top? It is. So the swap succeeds, and slot one goes on top. But thread two is still using slot one. The next thread that asks gets it as well, and two orders write into one object. We replayed these steps on our model. With a count beside the slot number, the swap fails, thread one looks again, and all is well, in the same time and with no garbage.",
    ),

    questionSlide({
      id: "jl22-one-correction",
      heading: "One small correction",
      stem: "The limits are final arrays in a published version. Someone corrects one instrument in place: first its quantity, then its price. What can go wrong?",
      options: [
        "Nothing: the arrays are final",
        "The write throws an exception",
        "An order may meet half of the change",
        "The collector frees the old arrays too early",
      ],
      answer: 2,
      why: "Final protects the reference to an array, and not its slots. The two writes are plain ones, and an order can come between them. Publish a new version, with both limits changed.",
      say: "The limits are final arrays in a published version. Someone corrects one instrument in place: first its quantity, then its price. What can go wrong? Tap the answer you think is right.",
      teaches: heading("Rules", T.never),
    }),
    questionSlide({
      id: "jl22-too-large",
      heading: "Ten times too large",
      stem: "Each version of the limits allows 100,000 dollars. During a swap, an order of one million passed. What is the likeliest cause?",
      options: [
        "The check read the reference twice",
        "The reference was volatile",
        "The new version was built too slowly",
        "Two threads published at once",
      ],
      answer: 0,
      why: "Read twice, the reference can lead to two versions, and the price limit of one met the quantity limit of the other. One read into a local variable keeps the whole check in one version.",
      say: "Each version of the limits allows a hundred thousand dollars. During a swap, an order of one million passed. What is the likeliest cause? Tap the answer you think is right.",
      teaches: heading("Cases", T.mix),
    }),
    questionSlide({
      id: "jl22-a-lost-change",
      heading: "A lost change",
      stem: "Two threads change limits, each with copy, change, and a plain store of the reference. Now and then one change is missing. What fixes it?",
      options: [
        "Make the arrays volatile",
        "Copy the arrays twice, and compare the two copies",
        "Store the reference first",
        "Swap only if the old one is still there",
      ],
      answer: 3,
      why: "Both threads built on the same old version, and the second store overwrote the first. Compare-and-set notices that the reference has moved. Then read the newer version and build again.",
      say: "Two threads change limits, each with copy, change, and a plain store of the reference. Now and then one change is missing. What fixes it? Tap the answer you think is right.",
      teaches: heading("Rules", T.swap),
    }),
    questionSlide({
      id: "jl22-shared-object",
      heading: "Two orders, one object",
      stem: "A pool shared by several threads keeps its free list with compare-and-set. Once a week, two orders share an object. What is the fix?",
      options: [
        "A larger pool",
        "A count of changes beside the top slot",
        "A volatile field in each order",
        "Another try, after a short wait, when the swap fails",
      ],
      answer: 1,
      why: "The top slot went away and came back, so the swap succeeded on old knowledge. A count that rises with each change makes the two tops different. The swap did not fail, so trying again when it fails changes nothing.",
      say: "A pool shared by several threads keeps its free list with compare and set. Once a week, two orders share an object. What is the fix? Tap the answer you think is right.",
      teaches: heading("Cases", T.slot),
    }),
    questionSlide({
      id: "jl22-count-orders",
      heading: "A counter for a chart",
      stem: "Eight gateway threads each count the orders they send. A chart reads the total once a second, and need not be exact. What fits best?",
      options: [
        "A compare-and-set loop",
        "One volatile field",
        "A LongAdder",
        "A lock",
      ],
      answer: 2,
      why: "A LongAdder spreads the count over cells, so the threads do not fight for one cache line, and a total that is a little behind is fine here. A volatile field would lose counts, and a loop or a lock makes the threads fight.",
      say: "Eight gateway threads each count the orders they send. A chart reads the total once a second, and it need not be exact. What fits best? Tap the answer you think is right.",
      teaches: heading("Rules", T.lose),
    }),
  ],
};

export default deck;
