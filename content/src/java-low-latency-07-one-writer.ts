import {
  code,
  env,
  figure,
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
 * Session 7 of the Java for low-latency trading course: one writer, and the ring buffer.
 * Principle: if only one thread ever writes a piece of data, you need no lock, so pass messages
 * and do not share state. Rules: one owner for each item, the ring with its two counters,
 * counters padded apart, batching when behind, and a full ring as back-pressure. Cases: the hop
 * from engine to gateway as a ring (the Disruptor's own numbers), a slow consumer and a full
 * ring, and who writes what. Budget row: the hop from engine to gateway, 1 microsecond. Every
 * fact is in `java-low-latency/sources-06-08.md`.
 */

const RING = "lowlatency/onewriter/Ring.java";

const SRC_DIS = `<span class="small">LMAX Disruptor technical paper</span>`;
const SRC_SW = `<span class="small">Martin Thompson, Single Writer Principle (2011)</span>`;
const SRC_SWC = `<span class="small">Martin Thompson, reply in the comments on Single Writer Principle</span>`;

const T_OWNER = "One owner for each item";
const T_PAD = "Padded apart";
const T_BATCH = "Batching when behind";
const T_FULL = "A full ring is back-pressure";
const T_WHO = "Who writes what";

/** Eight full slots: the tail is a whole ring ahead of the head, so the ring is full. */
const FULL_RING = `<svg viewBox="0 0 400 64" width="400" role="img" aria-label="A ring of eight slots, all full. A label above the fifth slot reads head 100, tail 108.">
${Array.from({ length: 8 }, (_, i) => `<rect class="part on" x="${String(2 + i * 49)}" y="26" width="45" height="28"/>`).join("\n")}
<text x="220" y="16" text-anchor="middle">head 100, tail 108</text>
</svg>`;

const deck: DeckSource = {
  id: "java-low-latency-07-one-writer",
  version: 1,
  title: "One writer, and the ring buffer",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 7. If only one thread ever writes a piece of data, it needs no lock: the single-writer principle, the ring buffer for the hop from engine to gateway, batching, and what a full ring means. Facts are from the sources named.",
      "Welcome to session seven, on one writer and the ring buffer. Session six priced the rules for sharing data, and the dearest case was several threads writing one thing. This session removes the fight: if only one thread writes a piece of data, you need no lock. We build the hop from the engine to the gateway as a ring, see why its two counters are padded apart, and ask what happens when it is full. Five questions close the session.",
    ),

    principle(
      "Contended writes are the cost",
      `<p>Session 6 priced the rules. The costly case was several threads writing one thing.</p>` +
        `<p>“The most costly operation in any concurrent environment is a contended write access.”</p>` +
        SRC_DIS +
        `<p>Our guidance: do not manage contended writes. Remove them.</p>`,
      "Session six showed that the dearest case is several threads writing one thing. The Disruptor paper says it directly: “The most costly operation in any concurrent environment is a contended write access.” Martin Thompson writes that “the single biggest limitation on scalability is having multiple writers contend for any item of data or resource”. So the best answer is not to manage the contention with a smarter lock. It is to design it away.",
    ),
    principle(
      "One writer, no lock",
      `<p>${hl("If only one thread ever writes a piece of data, you need no lock. Pass messages between threads; do not share state.")}</p>` +
        `<p>An item of data “should be owned by a single execution context for all mutations”.</p>` +
        SRC_SW +
        env(
          "note",
          "Budget, made up: the hop from engine to gateway gets 1 µs.",
        ),
      "The principle is this. If only one thread ever writes a piece of data, you need no lock. Pass messages between threads, and do not share state. Martin Thompson states it as: an item of data “should be owned by a single execution context for all mutations”. Many threads may read it. He adds that if components keep their own state and “all communication is achieved via message passing”, you have a system without contention. Our budget, which is made up, gives the hop from the engine to the gateway one microsecond.",
    ),

    rule(
      T_OWNER,
      `<p><b>Owner</b>: the one thread that writes an item. <b>Readers</b>: any number.</p>` +
        `<p>A plain queue breaks this: “The act of having to add something to a queue is a write operation, as is the act of removing something.”</p>` +
        SRC_SWC,
      "Rule one: give every item exactly one owner, the one thread that writes it. Any number of threads may read it. The engine owns the order book, and the gateway owns its risk state; when one needs a change from the other, it sends a message. A plain queue breaks the rule, even though it looks like message passing. In a reply under his post, Martin Thompson explains: “The act of having to add something to a queue is a write operation, as is the act of removing something.” So the producer and the consumer both write the queue. The ring splits that state.",
    ),
    rule(
      "The ring: two counters",
      code(javaSnippet(RING, "offer")) +
        `<p>Slots are made once. Only the producer writes the tail. Only the consumer writes the head.</p>`,
      "Rule two: the ring. It is an array of slots, made once at start-up, with two counters. The producer writes only the tail. The consumer writes only the head, so each counter has exactly one writer. The offer method reads the head to see whether there is room, and refuses if the tail is a whole ring ahead. Otherwise it fills the slot, then moves the tail with an ordered write, the rung from session six. The size is a power of two, because the remainder has “a very high cost” on most processors, which “can be greatly reduced by making the ring size a power of 2”.",
    ),
    rule(
      T_PAD,
      `<p>Each counter has one writer, but the two writers are different threads. On one cache line they fight like one variable.</p>` +
        `<p>“it is important to ensure that independent, but concurrently written, variables do not share the same cache-line”</p>` +
        SRC_DIS +
        `<p>Our guidance: pad each counter so it has a line to itself. Session 2 showed why.</p>`,
      "Rule three: pad the counters apart. Each counter has one writer, but they are written by different threads. If they sit side by side on one cache line, the line bounces between the two cores, and you have rebuilt the contention you removed. The Disruptor paper says that “it is important to ensure that independent, but concurrently written, variables do not share the same cache-line”. Session two showed why. The model in this session pads each counter with unused fields before and after it. The JVM owns the real layout, so that is a convention, not a guarantee.",
    ),
    rule(
      T_BATCH,
      code(javaSnippet(RING, "drain")) +
        `<p>The consumer takes everything published since its last look, then moves the head once.</p>`,
      "Rule four: batch when behind. The drain method reads the tail once, hands over every message between the head and the tail, and moves the head once at the end. If the gateway fell behind, one call catches it up, with one ordered write however many messages wait. The Disruptor paper describes the lagging consumer “quickly regaining pace with the producers when the producers burst ahead”. The cost: the head moves only at the end, so a long batch keeps the ring full until it is done. A real consumer caps the batch.",
    ),
    rule(
      T_FULL,
      `<p>When the tail is a whole ring ahead of the head, the offer is refused. Nothing is overwritten.</p>` +
        figure(FULL_RING, 1, "A full ring: tail minus head is 8, the size.") +
        steps([
          "Wait and try again.",
          "Tell the sender to slow down.",
          "Shed on purpose, and count it.",
        ]) +
        `<p>Never drop in silence.</p>`,
      "Rule five: a full ring means back-pressure. When the tail is a whole ring ahead of the head, the offer is refused, and nothing already in the ring is overwritten. The producer must then choose. It can wait and try again. It can tell the sender to slow down. Or it can shed the message on purpose and count it. What it must never do is drop it in silence. The bound is deliberate. The Disruptor paper warns that an unbounded queue “can grow unchecked until it reaches the point of catastrophic failure by exhausting memory”.",
    ),

    example(
      "The hop as a ring",
      table(
        1,
        "Latency in the paper's pipeline test.",
        ["Measure", "Blocking queue", "Ring"],
        [
          ["Mean", "33 µs", "52 ns"],
          ["99% under", "2.1 ms", "128 ns"],
          ["99.99% under", "4.2 ms", "8.2 µs"],
        ],
      ) +
        `<p>The ring's mean is about 630 times lower. The test used no CPU binding: session 8. Our hop budget is 1 µs.</p>` +
        `<p class="small">Disruptor paper, Table 4: 2.2 GHz Core i7, Java 1.6.</p>`,
      "Our first case is the hop as a ring. The Disruptor paper timed a three stage pipeline on a 2.2 gigahertz Core i7, with Java 1.6 and events a microsecond apart. Its mean latency per hop was 52 nanoseconds, against 32,757 for the blocking queue it compared with: about 630 times lower. The 99th percentile was under 128 nanoseconds against about 2.1 milliseconds, and the 99.99th under 8.2 microseconds against 4.2 milliseconds. The paper says no CPU binding was used; session 8 is about binding, one of the things that shapes such a tail. Our hop budget is one microsecond.",
    ),
    example(
      "A slow consumer, a full ring",
      `<p>Suppose a ring of 1,024 slots, one order every 5 µs, and a 10 ms gateway stall.</p>` +
        steps([
          "1,024 slots last 5.12 ms.",
          "A 10 ms stall brings 2,000 orders. 976 find the ring full.",
          "When the gateway returns, one drain takes all 1,024.",
        ]) +
        `<p>Our guidance: a refusal is a signal. Slow the sender; never lose an order in silence.</p>`,
      "Our second case is a slow consumer and a full ring. Suppose the ring has 1,024 slots, the engine offers one order every 5 microseconds, and the gateway stalls for 10 milliseconds. The ring fills after 5.12 milliseconds. A 10 millisecond stall brings 2,000 orders, so 976 of them find the ring full and are refused. Each refusal is a signal to the engine. Our guidance is to slow the sender and count the refusals, rather than lose an order without a trace. When the gateway returns, one drain call takes all 1,024 waiting orders.",
    ),
    example(
      T_WHO,
      table(
        2,
        "Each item has one writer.",
        ["Item", "Its one writer"],
        [
          ["Slot contents", "engine, before it publishes"],
          ["Tail counter", "engine"],
          ["Head counter", "gateway"],
          ["Order book", "engine"],
          ["Risk state", "gateway"],
        ],
      ) + `<p>The other side only reads. No item has two writers.</p>`,
      "Our last case is who writes what. The slot contents are written by the engine, before it moves the tail. The tail counter is the engine's alone. The head counter is the gateway's alone. The order book belongs to the engine, and the risk state to the gateway. Every item has one writer, and the other side only reads it. That is why the hop needs no lock and no compare-and-swap, only ordered writes. The Disruptor paper says the same of its design: with one producer, “no locks or CAS operations are required”.",
    ),

    questionSlide({
      id: "jl7-shared-queue",
      heading: "A shared queue",
      stem: "A producer and a consumer share one plain queue. Why does it break the single-writer principle?",
      options: [
        "It allocates each message",
        "Both sides write its state",
        "Its size is not a power of two",
        "Its slots are not padded apart",
      ],
      answer: 1,
      why: "Adding to a queue is a write, and so is removing from it, so the producer and the consumer both write its state. The ring splits that state so that each counter has one writer.",
      say: "A producer and a consumer share one plain queue. Why does it break the single-writer principle? Tap the answer you think is right.",
      teaches: heading("Rules", T_OWNER),
    }),
    questionSlide({
      id: "jl7-who-writes",
      heading: "Who writes",
      stem: "In the hop from engine to gateway, which thread writes the head counter of the ring?",
      options: [
        "The engine thread",
        "Both, in turn",
        "The operating system",
        "The gateway thread",
      ],
      answer: 3,
      why: "The gateway, the consumer, moves the head as it takes messages. The engine, the producer, moves the tail. Each counter has one writer, which is why the ring needs no lock.",
      say: "In the hop from engine to gateway, which thread writes the head counter of the ring? Tap the answer you think is right.",
      teaches: heading("Cases", T_WHO),
    }),
    questionSlide({
      id: "jl7-shared-line",
      heading: "Fighting counters",
      stem: "Each ring counter has one writer, yet a profile shows two cores fighting over them. They share a cache line. What is the fix?",
      options: [
        "Put a lock around both",
        "Merge them into one counter",
        "Pad each counter apart",
        "Make both counters volatile",
      ],
      answer: 2,
      why: "Counters written by different threads on one cache line contend like one variable. Padding gives each its own line. A lock adds the cost the ring avoids, and merging the counters would give one item two writers.",
      say: "Each ring counter has one writer, yet a profile shows two cores fighting over them. They share a cache line. What is the fix? Tap the answer you think is right.",
      teaches: heading("Rules", T_PAD),
    }),
    questionSlide({
      id: "jl7-catch-up",
      heading: "Catching up",
      stem: "The gateway stalled, and 400 orders now wait in the ring. How should it catch up?",
      options: [
        "Take all 400 in a batch",
        "Take one order per pass",
        "Drop the oldest 300",
        "Ask the engine to resend them",
      ],
      answer: 0,
      why: "The consumer can take everything published since its last look in one call, with one ordered write, so a stalled consumer catches up quickly. Dropping orders loses them, and one per pass is slower.",
      say: "The gateway stalled, and 400 orders now wait in the ring. How should it catch up? Tap the answer you think is right.",
      teaches: heading("Rules", T_BATCH),
    }),
    questionSlide({
      id: "jl7-ring-full",
      heading: "A full ring",
      stem: "The ring is full and the engine has another order to send. What must the ring do?",
      options: [
        "Overwrite the oldest message",
        "Refuse it and tell the caller",
        "Grow the ring to twice its size",
        "Drop it and say nothing at all",
      ],
      answer: 1,
      why: "A full ring is back-pressure: the offer is refused and nothing in the ring is overwritten. The caller then waits, slows the sender, or sheds on purpose and counts. Dropping silently or growing without limit hides the problem.",
      say: "The ring is full and the engine has another order to send. What must the ring do? Tap the answer you think is right.",
      teaches: heading("Rules", T_FULL),
    }),
  ],
};

export default deck;
