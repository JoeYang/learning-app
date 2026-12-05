import {
  code,
  env,
  figure,
  hl,
  questionSlide,
  slide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { ENGINE, TRACK, VOICE, javaSnippet } from "./java-ll/common";

const RING = "lowlatency/ring/SpscRing.java";
const SEQUENCE = "lowlatency/ring/Sequence.java";

/** Eight slots. Sequences 2 to 4 are published and not yet consumed. */
const SLOTS = `<svg viewBox="0 0 640 96" width="640" role="img" aria-label="A ring of eight slots numbered 0 to 7. Slots 2, 3 and 4 hold events that are published and not yet consumed. A marker after slot 1 says consumed 1, and a marker after slot 4 says published 4.">
<rect class="part" x="4" y="40" width="76" height="34"/><text x="42" y="62" text-anchor="middle">0</text>
<rect class="part" x="82" y="40" width="76" height="34"/><text x="120" y="62" text-anchor="middle">1</text>
<rect class="part on" x="160" y="40" width="76" height="34"/><text x="198" y="62" text-anchor="middle">2</text>
<rect class="part on" x="238" y="40" width="76" height="34"/><text x="276" y="62" text-anchor="middle">3</text>
<rect class="part on" x="316" y="40" width="76" height="34"/><text x="354" y="62" text-anchor="middle">4</text>
<rect class="part" x="394" y="40" width="76" height="34"/><text x="432" y="62" text-anchor="middle">5</text>
<rect class="part" x="472" y="40" width="76" height="34"/><text x="510" y="62" text-anchor="middle">6</text>
<rect class="part" x="550" y="40" width="76" height="34"/><text x="588" y="62" text-anchor="middle">7</text>
<line class="heavy" x1="159" y1="22" x2="159" y2="78"/><text x="159" y="16" text-anchor="middle">consumed 1</text>
<line class="heavy" x1="393" y1="22" x2="393" y2="78"/><text x="393" y="16" text-anchor="middle">published 4</text>
</svg>`;

/** Two variables that sit in one cache line, written by two cores. */
const LINE = `<svg viewBox="0 0 420 112" width="420" role="img" aria-label="One cache line holding two variables, x and y. Core 1 writes x and core 2 writes y, so the one line moves between the two cores.">
<text x="210" y="14" text-anchor="middle">one cache line, 64 bytes</text>
<rect class="part on" x="60" y="22" width="150" height="34"/><text x="135" y="44" text-anchor="middle">x</text>
<rect class="part on" x="210" y="22" width="150" height="34"/><text x="285" y="44" text-anchor="middle">y</text>
<line class="heavy" x1="135" y1="84" x2="135" y2="60"/><text x="135" y="104" text-anchor="middle">core 1 writes x</text>
<line class="heavy" x1="285" y1="84" x2="285" y2="60"/><text x="285" y="104" text-anchor="middle">core 2 writes y</text>
</svg>`;

const deck: DeckSource = {
  id: "java-ll-3-ring-buffer",
  version: 1,
  title: "Ring buffer, single writer, and false sharing",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "A ring of pre-allocated slots, two cursors that each have one writer, release and acquire ordering, and the cache line trap. The idea behind the Disruptor.",
      "Welcome to session three of five. The first two sessions kept allocation and copying off the hot path. Now we move events between threads without a lock. We will look at the ring buffer and the single writer principle that the Disruptor made famous. We will see how the producer and the consumer gate each other, why release and acquire ordering is enough, how waiting trades processor time for latency, and how false sharing can wreck all of it. Five questions will check you.",
    ),
    slide(
      "Why a ring, and not a queue?",
      table(
        1,
        "Three ways to pass events between two threads.",
        ["Structure", "What it costs"],
        [
          [
            "Array blocking queue",
            "One lock, shared by the producer and the consumer",
          ],
          [
            "Concurrent linked queue",
            "A node allocated for each event, and compare and swap loops",
          ],
          [
            "Ring buffer",
            "Slots made once. Two cursors, each with one writer.",
          ],
        ],
      ),
      "Why a ring, and not a queue? The standard array blocking queue guards its array with one lock, and both threads fight over it. A concurrent linked queue avoids the lock, but it allocates a node for each event, and its producers and consumers use compare and swap loops on shared nodes. A ring buffer does neither. Its slots are made once, at start-up, and events are written into them in place, so nothing is allocated. And its two cursors each have exactly one writer, which is the single writer principle.",
    ),
    slide(
      "The single writer principle",
      env(
        "definition",
        `${hl("Single writer")}: every variable has exactly one thread that writes it. Other threads only read it.`,
        { number: 1 },
      ) +
        steps([
          "With one writer there is nothing to arbitrate: a plain ordered store is enough.",
          "Compare and swap exists to decide between writers. Under contention it retries, and it bounces the cache line.",
        ]),
      "The single writer principle says that every variable has exactly one thread that writes it. Other threads may read it, but never write it. Why does that matter? Compare and swap exists to arbitrate between several writers. When there is one writer, there is nothing to arbitrate, and an ordinary store with the right ordering is enough. When there are many writers, compare and swap works by retrying, and every retry drags the cache line to a different core. In our ring, the producer writes the published cursor and the consumer writes the consumed cursor. Neither ever writes the other's.",
    ),
    slide(
      "Slots and sequences",
      figure(
        SLOTS,
        1,
        "Eight slots. Events 2 to 4 are published and not yet consumed.",
      ) +
        `<p>A sequence only grows. The slot is the sequence AND the mask, where the mask is the size minus one.</p>`,
      "Here is the ring. It has a power of two number of slots, here eight. A sequence number only ever grows, event after event. The slot for a sequence is the sequence bitwise ANDed with the mask, which is the size minus one. So sequence nine is slot one, and sequence seventeen is slot one again. A long sequence would take nearly three hundred years to overflow at a billion events a second, so we ignore it. The consumer has consumed up to sequence one. The producer has published up to sequence four. So events two, three and four are waiting. The slots are plain mutable objects, made once and overwritten for ever.",
    ),
    questionSlide({
      id: "ring-1-mask",
      heading: "A power of two",
      stem: "Why does the ring have a power of two number of slots?",
      options: [
        "So the slot index is one bitwise AND, not a remainder",
        "So that each slot starts exactly on a cache line boundary",
        "So that the JVM can place the whole array on the stack",
        "So that the sequence number can never overflow its type",
      ],
      answer: 0,
      why: "With a size of 2 to the power n, the sequence AND (size minus 1) equals the sequence modulo size, and it costs one instruction. Cache line placement, stack allocation and overflow have nothing to do with the size.",
      say: "Why does the ring have a power of two number of slots? Tap the answer you think is right.",
    }),
    slide(
      "Claim, then publish",
      code(javaSnippet(RING, "claim")),
      "The producer claims first. It asks for a number of slots, which may be one or a batch. It computes the next sequence, and the wrap point, which is that sequence minus the size. That is the sequence whose slot it would be overwriting. If the wrap point is ahead of the last consumer sequence it has seen, it reads the consumer's cursor again. If the wrap point is still ahead, the ring is full, and the claim fails. Otherwise it records the claim. Then the producer writes into the slots, in place, and publishes the highest sequence with a single release store.",
    ),
    slide(
      "Gating at the wrap point",
      steps([
        "A slot can be reused only when the consumer is done with it.",
        "Wrap point: next sequence minus the size.",
        "If the wrap point is past the consumed sequence, the ring is full.",
        "The producer keeps a copy of the consumer's cursor, and re-reads it only when it must.",
      ]),
      "Here is the rule, in words. A slot can be reused only when the consumer has finished with it. The wrap point is the next sequence minus the size, because that sequence has the same slot. If the wrap point is past the consumed sequence, the consumer has not read that slot yet, so the ring is full, and the producer must wait or fail. The producer keeps a private copy of the consumer's cursor. It checks the copy first, and re-reads the real cursor only when the copy says full. Most claims then touch no shared cache line at all. With several consumers the producer would gate on the slowest.",
    ),
    questionSlide({
      id: "ring-2-wrap",
      heading: "Is there room?",
      stem: "A ring has 1,024 slots. The producer has claimed up to sequence 1,900, and the consumer has consumed up to 900. The producer asks for 25 more slots. What happens?",
      options: [
        "It succeeds, because 1,000 slots are used and 25 is under 1,024",
        "It succeeds, and the consumer skips 25 events",
        "It is refused: 1,925 would reuse the slot of 901, unread",
        "It blocks the consumer until the producer has published",
      ],
      answer: 2,
      why: "1,000 slots are in flight, and 25 more make 1,025, which is more than the ring holds. The wrap point is 1,925 minus 1,024, which is 901, and the consumer has only reached 900. Nothing blocks the consumer.",
      say: "A ring has one thousand and twenty four slots. The producer has claimed up to sequence nineteen hundred, and the consumer has consumed up to nine hundred. The producer asks for twenty five more slots. What happens? Tap the answer you think is right.",
    }),
    slide(
      "Release and acquire",
      code(javaSnippet(SEQUENCE, "sequence")) +
        env(
          "note",
          "Plain stores to the slot, then one release store of the cursor. A reader that sees the cursor with an acquire load sees those stores. On x86 both are plain moves.",
        ),
      "Now memory ordering. The producer writes the slot fields with plain stores, and then publishes the sequence with set release. The consumer reads the sequence with get acquire. If the consumer sees the new sequence, then it sees every plain store the producer made to the slot before publishing. That is all the guarantee you need. A volatile store is stronger than that. It also orders against later loads, and on x86 it costs a full fence. A release store on x86 is an ordinary move, because the hardware already keeps stores in order. So release and acquire are the cheapest correct choice for a single writer.",
    ),
    slide(
      "Consume in batches",
      code(javaSnippet(RING, "consume")),
      "The consumer works in batches. It reads the producer's cursor once, with an acquire load, and keeps a copy. Then it handles every event up to that cursor, in a plain loop, reading the slots in place. Finally it publishes its own progress once, with a release store, for the whole batch. So the cost of the shared reads and writes is spread over the batch: the busier the system, the cheaper each event. The producer can do the same, by claiming a number of slots and publishing once. Batching is why a ring can be fast under load, and low latency when it is quiet, because a batch of one is no worse.",
    ),
    questionSlide({
      id: "ring-3-order",
      heading: "What the acquire sees",
      stem: "The producer fills a slot, then publishes its sequence with a release store. The consumer reads that sequence with an acquire load and sees the new value. What is guaranteed?",
      options: [
        "It may see the new sequence before the slot fields are visible",
        "Every plain store made to the slot before it is visible",
        "It must also read each slot field with an acquire load itself",
        "Nothing, until the producer executes a full memory fence first",
      ],
      answer: 1,
      why: "A release store orders all earlier stores before it, and an acquire load that sees the stored value orders all later loads after it. The consumer can then read the slot with plain loads. No full fence is needed.",
      say: "The producer fills a slot, then publishes its sequence with a release store. The consumer reads that sequence with an acquire load, and sees the new value. What is guaranteed? Tap the answer you think is right.",
    }),
    slide(
      "How to wait",
      table(
        2,
        "Wait strategies trade processor time for latency.",
        ["Strategy", "Latency", "Processor"],
        [
          ["Busy spin", "lowest", "a whole core, always"],
          ["Yield", "low", "a core, shared"],
          ["Sleep or park", "higher", "mostly idle"],
          ["Lock and condition", "highest", "idle until woken"],
        ],
      ),
      "What does a thread do when there is nothing to read? That is the wait strategy, and it trades processor time for latency. A busy spin loop gives the lowest latency, because the thread is already running when the event arrives, but it holds a whole core at full load, so it wants a dedicated, isolated core. Yielding gives some of the core back. Sleeping or parking uses little processor, but a wake up takes tens of microseconds on Linux. A lock and a condition variable use the least processor, with the highest and least predictable latency. For trading, the hot threads spin, and everything else parks.",
    ),
    questionSlide({
      id: "ring-4-wait",
      heading: "Waiting",
      stem: "A consumer thread must react to an event as fast as possible, and a core can be spared for it. Which wait strategy fits?",
      options: [
        "Park the thread and let the producer wake it",
        "Busy spin on a core that nothing else uses",
        "Block on a lock and a condition variable",
        "Sleep for a millisecond between checks",
      ],
      answer: 1,
      why: "Spinning keeps the thread running, so it sees the cursor change almost at once. Parking, blocking and sleeping all add a wake-up delay, in tens of microseconds or more, in return for using less of the processor.",
      say: "A consumer thread must react to an event as fast as possible, and a core can be spared for it. Which wait strategy fits? Tap the answer you think is right.",
    }),
    slide(
      "False sharing",
      figure(
        LINE,
        2,
        "Two independent variables in one line: each write moves the whole line.",
      ) +
        `<p>The hardware moves lines, not variables. A line is 64 bytes on x86-64, and 128 on some CPUs.</p>`,
      "Now the trap. Memory moves between cores in cache lines, not in single variables. A line is sixty four bytes on x86 sixty four bit machines, and one hundred and twenty eight on some other processors, such as Apple's chips. Suppose two variables share a line, and two threads each use their own variable, at least one of them writing. They share no data, but each write takes the whole line away from the other core. The line ping pongs between the cores, and both threads slow down. That is false sharing. In our ring, the producer's cursor and the consumer's cursor are written by different threads, so they must never share a line. Intel cores also fetch lines in adjacent pairs, so a hundred and twenty eight bytes is safer.",
    ),
    slide(
      "Padding by inheritance",
      code(javaSnippet(SEQUENCE, "padding")) +
        `<p>Padding classes sit in front of the value and behind it, so it has 120 bytes on each side.</p>` +
        env(
          "note",
          "HotSpot lays out a superclass's fields first, but since JDK 15 a small subclass field may fill a gap in it, so pad with longs and check the layout with JOL. The Contended annotation is JDK-internal: it needs a JVM flag to work, and an export to compile.",
        ),
      "The fix is padding. Here is the padding in front: fifteen longs, one hundred and twenty bytes. The class that holds the value extends it, and a class behind that extends the value class with fifteen more longs. We use inheritance because the JVM is free to reorder fields inside one class, but it lays out the fields of a superclass first. Since JDK fifteen a small field of a subclass can be placed in a gap in the superclass, so the padding is made of longs, which leave no gap, and you check the layout with the J O L tool. So the value sits in the middle, at least one hundred and twenty eight bytes from anything else that is written. There is also an annotation, Contended, but it is internal to the JDK. In application code it only works with the flag that turns off its restriction, and it needs an export to compile.",
    ),
    questionSlide({
      id: "ring-5-sharing",
      heading: "Independent, and slow",
      stem: "Two threads each update their own counter. The two counters sit side by side in one object. Throughput is poor, yet no data is shared. Why?",
      options: [
        "The garbage collector keeps moving the object, so the cores must reload it",
        "Both counters must be declared volatile, otherwise neither thread sees them",
        "They share a cache line, so each write steals it from the other core",
        "The JIT cannot compile two hot loops at once, so one runs interpreted",
      ],
      answer: 2,
      why: "Cores own memory a cache line at a time. Two counters in one line mean that every write invalidates the other core's copy. Padding the counters apart, so each has its own line, removes the contention.",
      say: "Two threads each update their own counter. The two counters sit side by side in one object. Throughput is poor, yet no data is shared. Why? Tap the answer you think is right.",
    }),
    slide(
      "Rules of the ring",
      steps([
        "One writer for each variable.",
        "A power of two size, and slots made once.",
        "Plain stores, then a release store to publish.",
        "Batch claims and batch reads.",
        "Spin only where a core is spare.",
        "Keep what one thread writes off any line another thread uses.",
      ]),
      "The rules of the ring, then. One writer for each variable. A power of two size, and slots that are made once. Plain stores into the slot, and then a release store to publish it. Batch your claims and your reads. Spin only where you can spare the core. And pad every variable that different threads write, by at least the cache line, and ideally one hundred and twenty eight bytes. In the next session we look at what the JIT does with the dispatch code on the hot path: strategies, states, and the difference between a call that is inlined and a call that is not.",
    ),
  ],
};

export default deck;
