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

const JOURNAL = "lowlatency/journal/Journal.java";
const ENGINE_FILE = "lowlatency/journal/MatchingEngine.java";

/** Commands go in, the one thread applies them, events come out, and the journal keeps the commands. */
const FLOW = `<svg viewBox="0 0 640 110" width="640" role="img" aria-label="Commands enter a sequencer, which appends each one to the journal and passes it to a single-threaded matching engine. The engine emits events. A replay reads the journal into a fresh engine.">
<rect class="part" x="4" y="26" width="110" height="34"/><text x="59" y="48" text-anchor="middle">commands</text>
<rect class="part on" x="170" y="26" width="110" height="34"/><text x="225" y="48" text-anchor="middle">journal</text>
<rect class="part on" x="340" y="26" width="140" height="34"/><text x="410" y="48" text-anchor="middle">engine, 1 thread</text>
<rect class="part" x="530" y="26" width="106" height="34"/><text x="583" y="48" text-anchor="middle">events</text>
<line class="heavy" x1="114" y1="43" x2="170" y2="43"/>
<line class="heavy" x1="280" y1="43" x2="340" y2="43"/>
<line class="heavy" x1="480" y1="43" x2="530" y2="43"/>
<text x="225" y="92" text-anchor="middle">replay reads it again</text>
</svg>`;

const deck: DeckSource = {
  id: "java-ll-5-event-sourcing",
  version: 2,
  title: "Event sourcing and a deterministic matching engine",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Keep the commands, not the state. A journal with fixed records, a single-threaded engine that is a pure function of it, and replay from a snapshot.",
      "Welcome to the last session. The first four gave us parts: a pool, a codec, a ring, and code that the JIT can inline. Now we put them in the shape that trading systems use. We keep a journal of every command, and one thread turns the journal into state. We will see why that makes the engine deterministic, how a matching engine decides who trades, how a snapshot shortens recovery, and what breaks determinism. Five questions will check you.",
    ),
    slide(
      "Commands, not state",
      figure(
        FLOW,
        1,
        "Every command is written to the journal first. The engine is a function of the journal.",
      ) + `<p>The journal is the truth. The state is a cache of it.</p>`,
      "Here is the idea. Instead of keeping the current state, and changing it in place, we keep the list of commands that were sent to the system, in order. Each command gets a sequence number, and is appended to a journal. The engine reads the commands one by one, and produces events: accepted, traded, cancelled, rejected. The state of the book is just what you get by applying the commands. So the journal is the truth, and the state is a cache of it. If the process dies, you start a new one and replay the journal. That is event sourcing in the style of the LMAX architecture, though strictly it journals the commands, the inputs, and not the resulting events. That is why the logic must be deterministic.",
    ),
    slide(
      "Why determinism matters",
      steps([
        "Recovery: replay gives the same book.",
        "Replication: a standby that reads the same journal reaches the same state.",
        "Audit: show why a trade happened, by replaying up to it.",
        "Testing: a bug in production becomes a replay on a laptop.",
      ]),
      "Why is this worth the discipline? Because the engine becomes deterministic. Given the same commands in the same order, it produces the same state and the same events. That gives you four things. Recovery: replay the journal after a crash and the book is back. Replication: a standby that reads the same journal reaches the same state, so failover is quick. Audit: you can show exactly why a trade happened, by replaying up to that command. And testing: a bug seen in production is a replay on a laptop, and you can debug it for as long as you like.",
    ),
    slide(
      "A fixed-size record",
      code(javaSnippet(JOURNAL, "layout")) +
        `<p>48 bytes: 38 used, the rest padding. Every record is at an offset you can compute.</p>`,
      "The journal uses the same ideas as the codec in session two. Each record has a fixed size of forty eight bytes. The sequence is at offset zero, the time at eight, the order id at sixteen, the price in ticks at twenty four, the quantity at thirty two, then the command type and the side in one byte each. Thirty eight bytes are used, and the rest is padding, so every record starts at a multiple of eight, though forty eight does not divide a cache line. Record number n is at offset n minus one, times forty eight. So you can read any record in constant time, and a replay can start from any sequence number. The time is part of the command, not read from a clock, and we will see why in a moment.",
    ),
    slide(
      "Append, then apply",
      code(javaSnippet(JOURNAL, "append")),
      "Appending is a handful of puts at fixed offsets. The method first refuses when the journal is full. Then it assigns the next sequence number, and these are the puts. Note that nothing is allocated, and nothing is read back. In a real system, the sequencer is one thread. It stamps the sequence and the time, writes the record to a memory mapped file, or sends it to a replicated log, and only then passes the command to the engine. A mapped file survives a process crash, but surviving a machine failure needs a forced write or a replica, and in the LMAX design journalling and replication run in parallel before the engine sees the command. The write must come first. If the engine applied a command that the journal did not hold, a replay would lose it.",
    ),
    questionSlide({
      id: "es-1-order",
      heading: "Write first",
      stem: "Why must a command reach the journal before the engine applies it?",
      options: [
        "Otherwise the engine could not read its own sequence number",
        "A replay would miss a command whose effect was seen",
        "The journal makes the engine thread run much faster",
        "Journal writes are cheaper than the book updates are",
      ],
      answer: 1,
      why: "If the engine acted first and the process then died, an event could already have gone out that no replay can reproduce. Writing first makes the journal at least as new as the visible effects. Speed is not the reason.",
      say: "Why must a command reach the journal before the engine applies it? Tap the answer you think is right.",
    }),
    slide(
      "The engine applies one command",
      code(javaSnippet(ENGINE_FILE, "apply")),
      "Here is the body of the entry point of the engine, which takes one command and one place to send events. First it checks the sequence. The next command must be exactly the last one plus one, so a lost or repeated command is caught at once, instead of corrupting the book quietly. Then it records the sequence and the time from the command, and switches on the type: a new order, or a cancel. Anything else is an error. This method is the whole interface. Everything the engine knows comes in through its argument, and everything it says goes out through the events.",
    ),
    slide(
      "Price, then time",
      env(
        "definition",
        `${hl("Price-time priority")}: an incoming order trades with the best price first. At one price, the order that arrived first trades first. The trade is at the price of the resting order.`,
        { number: 1 },
      ) +
        `<p>A buy at 101 against sells of 10 at 100, 5 at 101 and 4 at 100 takes the first sell at 100, then the other one at 100, then the one at 101.</p>`,
      "The matching rule is price time priority. An incoming order trades against the best price on the other side first. Among resting orders at the same price, the one that arrived first trades first. And the trade happens at the price of the resting order, not the incoming one. So a buy at one hundred and one, against a sell of ten at one hundred, a sell of five at one hundred and one, and a sell of four at one hundred, takes the first sell, then the other one at one hundred, and only then the one at one hundred and one. The buyer is willing to pay one hundred and one, and gets fourteen shares at the better price of one hundred.",
    ),
    slide(
      "The matching loop",
      code(javaSnippet(ENGINE_FILE, "match")),
      "Here is the body of the loop. While the incoming order has quantity left, take the best resting order on the other side. If there is none, or the prices do not cross, stop. Otherwise trade the smaller of the two quantities, reduce both, and emit a trade event at the resting price. A resting order that is used up leaves the book. When the loop ends, the caller rests whatever is left of the incoming order in the book. There is no clock, no random number, and no other thread in it. Only the book, the order, and the time that came with the command. One caveat for this teaching version: it allocates an order object for each new order, and map entries and boxed prices as it matches. A production engine would take it from a pool, as in session one.",
    ),
    questionSlide({
      id: "es-2-match",
      heading: "Who trades first?",
      stem: "Resting sells: order 1 is 10 at 100, order 2 is 5 at 101, order 3 is 4 at 100. A buy of 16 at 101 arrives. Which trades does it make, in order?",
      options: [
        "Order 1 at 100, 3 at 100, then 2 for 2 at 101",
        "Order 2 for 5 at 101, then order 1, then order 3",
        "Order 1 at 100, then 2 at 101, then 3 at 100",
        "Orders 1, 2 and 3, all at 101, the price of the buy",
      ],
      answer: 0,
      why: "The best price is 100, where order 1 is older than order 3. That is 10 then 4, and 14 shares. Then the next price, 101, gives 2 from order 2. Trades are at the resting price, and 3 of order 2 is left in the book.",
      say: "Resting sells: order one is ten at one hundred, order two is five at one hundred and one, order three is four at one hundred. A buy of sixteen at one hundred and one arrives. Which trades does it make, in order? Tap the answer you think is right.",
    }),
    slide(
      "What breaks determinism",
      table(
        1,
        "Things an engine must not read, and what to do.",
        ["Do not read", "Use instead"],
        [
          ["The clock", "The time stamped on the command"],
          ["Random numbers", "A seed, or an id from the journal"],
          [
            "Hash order of a plain hash map",
            "A sorted or insertion-ordered structure",
          ],
          ["Another thread's data", "Nothing: one thread owns it"],
        ],
      ),
      "What breaks determinism? Anything the engine reads that is not in the journal. The wall clock is the first: two runs read two times. So the sequencer stamps the time on the command, and the engine uses that. Random numbers are the second. Use a seed, or an id that came from the journal. Third, the iteration order of a hash based collection can change between runs for keys hashed by identity, for the immutable Map dot of and Set dot of, and between JDK versions, so never let it decide who trades. Use a sorted structure or one that keeps insertion order. And fourth, data owned by another thread. In the engine, one thread owns everything. That is also why there is no lock: nothing is shared.",
    ),
    questionSlide({
      id: "es-3-clock",
      heading: "The clock",
      stem: "An engine stamps each trade with System.nanoTime read inside the matching code. Replaying the same journal gives different events. What is the fix?",
      options: [
        "Replay on the same machine, with the same JVM flags",
        "Read the clock only once for each batch",
        "Warm the JIT up before the replay, for determinism",
        "Take the time from the command, as stamped once",
      ],
      answer: 3,
      why: "The time must be an input that the journal holds. Then every replay sees the same value. The same machine or batch size would still read a different clock, and the JIT has no effect on what the program computes.",
      say: "An engine stamps each trade with System dot nano time, read inside the matching code. Replaying the same journal gives different events. What is the fix? Tap the answer you think is right.",
    }),
    slide(
      "Replay",
      code(javaSnippet(JOURNAL, "replay")) +
        `<p>Replay reads each record into one reused command, and hands it on.</p>`,
      "Replay is simple, and that is the point. Read each record, from a chosen sequence to the end, into one reused command object, and hand it to a handler. The handler is the engine's apply method, with events going to nowhere, or to a recorder that a test can compare. The same journal gives the same events, which is exactly what a test in this session's check class asserts. It runs a few thousand random commands twice, and compares every event. A full replay is the most trustworthy form of recovery, but it takes time in proportion to the length of the day. So we add a snapshot.",
    ),
    slide(
      "Snapshot, then the tail",
      code(javaSnippet(ENGINE_FILE, "snapshot")),
      "A snapshot is the state of the engine at one sequence number, written out as bytes. Here, the last sequence and time, the number of resting orders, and then each order in priority order, so that restoring it keeps the queue. To recover, you restore the most recent snapshot, which is quick, and then replay only the tail of the journal after it. The result must be exactly what a replay from the start would give. The check class tests that: it snapshots after three thousand two hundred and seventeen commands, restores, applies the rest, and compares the final state and the events with a full replay.",
    ),
    slide(
      "Restoring",
      code(javaSnippet(ENGINE_FILE, "restore")),
      "Restoring reads the header, which holds the sequence the snapshot was taken at, and then the orders. It checks that the byte count matches the number of orders, and refuses anything else. Then it rebuilds the book, in order. After a restore, the engine insists that the next command be the snapshot's sequence plus one, because of the gap check we saw. So you cannot apply the wrong tail by mistake. And a snapshot is only a cache. If it is damaged, which here is checked only by its length, or its version is wrong, the safe answer is to throw it away and replay the journal from the start.",
    ),
    questionSlide({
      id: "es-4-snapshot",
      heading: "After the snapshot",
      stem: "An engine is restored from a snapshot taken at sequence 3,217. Which commands must it apply to reach the present?",
      options: [
        "All commands from sequence 1, for safety",
        "Only the commands after 3,217, in order",
        "Only the commands since the clock time of the snapshot",
        "The commands after 3,217, in any order",
      ],
      answer: 1,
      why: "The snapshot already holds the effect of 1 to 3,217, so the tail starts at 3,218. Order matters, and the engine rejects a gap. Applying from 1 would repeat commands, and the clock is not part of the journal.",
      say: "An engine is restored from a snapshot taken at sequence three thousand two hundred and seventeen. Which commands must it apply to reach the present? Tap the answer you think is right.",
    }),
    questionSlide({
      id: "es-5-threads",
      heading: "One thread",
      stem: "Why is the matching engine run on a single thread?",
      options: [
        "The language cannot match orders on two threads at all",
        "A single thread is always faster than two or more",
        "The journal can only be read by one single thread",
        "The result must not depend on how threads interleave",
      ],
      answer: 3,
      why: "If two threads matched in parallel, the order of trades would depend on timing, and a replay could differ. One thread gives one order, and no locks. It is not always faster, though in this design it avoids the cost of sharing.",
      say: "Why is the matching engine run on a single thread? Tap the answer you think is right.",
    }),
    slide(
      "The pattern, and the five sessions",
      steps([
        "Pool: no allocation on the hot path.",
        "Codec: read bytes where they are.",
        "Ring: pass events with no lock.",
        "Dispatch: help the JIT to inline.",
        "Journal: one thread, one order, replayable.",
      ]),
      "To finish, the five sessions fit together. A pool keeps allocation off the hot path. A codec reads messages where the network put them. A ring passes them between threads with no lock. Dispatch code is written so the JIT can inline it. And the journal and the single thread make the whole thing replayable. None of it is magic, and every one of them has a trap that we looked at: stale references, stale views, false sharing, profile pollution, and a clock read in the wrong place. Measure all of it. Thank you.",
    ),
  ],
};

export default deck;
