import {
  code,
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
 * Session 12 of the course on Java for low-latency trading. Principle: if the same inputs in the
 * same order always give the same state, you can replay, recover and replicate, so keep the
 * business logic on one thread and feed it a log. Rules: one sequenced stream, state as the
 * result of the log, snapshots, no clocks or random numbers in the logic, and what breaks replay.
 * Cases: the LMAX architecture as Martin Fowler described it, a standby that takes over (Aeron
 * Cluster), and a day replayed. Every fact is in `java-low-latency/sources-11-13.md`. The Java is
 * in `java/lowlatency/core`.
 */

const CORE = "lowlatency/core/Core.java";

const src = (text: string): string => `<span class="small">${text}</span>`;

const deck: DeckSource = {
  id: "java-low-latency-12-deterministic-core",
  version: 1,
  title: "A deterministic core",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 12. If the same inputs in the same order always give the same state, you can replay, recover and replicate: one thread, one sequenced log, snapshots, and no clock or random number in the logic. Facts are from the sources named.",
      "Welcome to session twelve, on a deterministic core. Session eleven ended with a feed that carries sequence numbers. This session shows what the engine does with a numbered stream: it keeps the business logic on one thread, and feeds it a log. We start with the principle, then five rules: one sequenced stream, state as the result of the log, snapshots, no clocks or random numbers, and what breaks replay. Then three cases, and five questions.",
    ),

    principle(
      "Same inputs, same state",
      `<p>${hl("The same inputs, in the same order, always give the same state.")}</p>` +
        table(
          1,
          "What that buys.",
          ["You can", "How"],
          [
            ["Replay", "run the log again to find a bug"],
            ["Recover", "rebuild the state after a crash"],
            ["Replicate", "feed a second copy the same log"],
          ],
        ) +
        src("Martin Fowler, The LMAX Architecture"),
      "Here is the idea. Treat the engine as a machine that takes events one at a time. If the same inputs, in the same order, always give the same state, three things become possible. You can replay: run the log again, offline, to find a bug. You can recover: rebuild the state after a crash from the log. And you can replicate: feed a second copy the same log, and it ends in the same state. Martin Fowler's account of the LMAX architecture describes all three.",
    ),
    principle(
      "One thread, fed a log",
      `<p>${hl("Keep the business logic single-threaded, and feed it a log.")}</p>` +
        `<p>With many threads the order of events is not fixed, so neither is the state. One thread takes the log in order.</p>` +
        `<p><b>Budget</b> (made up): the core is two rows: update the book, 2 µs, and strategy decides, 5 µs. That is 7 of the 20 µs. Our design writes the journal beside the path, so it has no row.</p>`,
      "So keep the business logic single-threaded, and feed it a log. With many threads, the order in which things happen is not fixed, so neither is the state. One thread takes the log in order. In our budget, the core is two rows: update the book, two microseconds, and strategy decides, five. That is seven of the twenty microseconds. Our table has no journal row because our design writes the journal beside the path: the core does not wait for it, and the price is that a standby may lack the last few events. LMAX made the other choice and waited, as case one shows.",
    ),

    rule(
      "One sequenced stream",
      `<p>Ticks, fills, timers and operator commands come from many places. One writer puts them in one numbered stream.</p>` +
        `<p>The core takes event n + 1 only after event n. Any other event is refused, and changes nothing.</p>` +
        `<p>Fowler: “IP messages can arrive in a different order on different nodes. The leader node provides a deterministic sequence for the rest of the processing.”</p>`,
      "Rule one: one sequenced stream. Ticks, fills, timers and operator commands come from many places. One writer puts them into a single numbered stream, and that stream is the only input of the core. The core takes event n plus one only after event n. Any other event is refused, and the state is left as it was. Fowler explains why the sequence is made once: in LMAX, messages can arrive in a different order on different nodes, so the leader node provides a deterministic sequence for the rest of the processing.",
    ),
    rule(
      "State follows the log",
      `<p>The log is the truth. The state is what applying it, in order, gives.</p>` +
        code(javaSnippet(CORE, "replay")),
      "Rule two: state is the result of the log. The log is the truth, and the state is what you get by applying it in order. This is the whole replay: start from an empty core, and apply every event of the log, one after the other. Fowler puts it this way: the current state of the processor is entirely derivable by processing the input events. The consequence is that the state is only a copy of what the log says. Lose it, and you can build it again.",
    ),
    rule(
      "Snapshots recover quickly",
      `<p>Replaying from the start is slow. A <b>snapshot</b> saves the state as of one event number.</p>` +
        `<p>Aeron Cluster: “Snapshots enable recovery by loading the most recent snapshot and replaying logs from that point forward.”</p>` +
        `<p>Our guidance: test that a snapshot plus the tail gives the state of a full replay.</p>`,
      "Rule three: snapshots. Replaying every event since the start would take too long. A snapshot saves the state as of one event number. To recover, load the latest snapshot and replay only the events after it, as Aeron Cluster describes. LMAX takes one every night. Fowler says a restart from it, replaying a day of journals, takes less than a minute, which is still not quick enough for a crash at two in the afternoon, so LMAX also runs replicas, as case two shows. Our guidance: test that snapshot plus tail gives the state of a full replay, and refuse a damaged snapshot.",
    ),
    rule(
      "No clocks, no randomness",
      `<p>Time arrives in the event, so a replay sees the same time. A random draw is an event too.</p>` +
        code(javaSnippet(CORE, "beat")),
      "Rule four: no clocks and no random numbers inside the logic. A clock read gives a different answer on a replay, and so does a random number. So each of them arrives as an event, with its value inside. In our model core, a quote is stale when the age of the last tick, taken from the event times, is over the limit. The machine is never asked for the time. Aeron Cluster passes a timestamp to its message and timer handlers, and offers timers as events.",
    ),
    rule(
      "What breaks replay",
      table(
        2,
        "Breaks and fixes.",
        ["Break", "Fix"],
        [
          ["Clock read", "time in the event"],
          ["Random draw", "the draw in the log"],
          ["Outside call", "answer as an event"],
          ["Second thread", "one owner thread"],
          ["Map order", "an order you define"],
        ],
      ) +
        `<p>JDK timer: “other virtual machine instances are likely to use a different origin”.</p>` +
        `<p>Hash map: “no guarantees as to the order of the map”.</p>` +
        src("JDK 25 docs"),
      "Rule five: what breaks replay. A clock read: a replay runs at another time and speed, and for the nanosecond timer, the Java documentation says other virtual machine instances are likely to use a different origin. A random number. An outside call from inside the logic: Fowler's rule is to finish it with an output event, and wait for another input event. A second thread. And hash map order: the documentation makes no guarantees as to the order of the map, and in practice it changes with the JDK version, the capacity, or keys whose hash codes are not their values. Define the order.",
    ),

    example(
      "LMAX: one thread and a journal",
      `<p>Fowler (2011): LMAX's core “can handle 6 million orders per second on a single thread”, measured on “a 3Ghz dual-socket quad-core Nehalem based Dell server with 32GB RAM”.</p>` +
        `<p>Input is “unmarshaled, replicated and journaled” first, by “concurrent components”. “The business logic is deterministic and very fast”, so its output is not stored.</p>` +
        src("Martin Fowler, The LMAX Architecture"),
      "Case one: LMAX, as Martin Fowler described it in two thousand eleven. The core, which he calls the business logic processor, handles six million orders per second on a single thread, measured on a three gigahertz dual socket Nehalem server. It runs entirely in memory, using event sourcing. Around it, concurrent components unmarshal, replicate and journal each input message, and all of that is done before the logic works on the message. So for LMAX the journal is a cost on the path. Our design writes it beside the path instead. The logic is deterministic, so the output is not stored.",
    ),
    example(
      "A standby with the same state",
      `<p>Aeron Cluster: “Cluster services deterministically process the log”. The leader “sequences the log”; followers replicate it.</p>` +
        `<p>LMAX ran several processors on every input: “all but one processor has its output ignored”. If the live one fails, “the system switches to another one”.</p>` +
        src("Aeron Cluster README; Martin Fowler"),
      "Case two: a standby that takes over with the same state. Aeron Cluster is built on this. Its README says cluster services deterministically process the log, and that the leader sequences the log and replicates it to followers. Services consume the log once a majority of members have safely recorded it, which adds a step before the logic runs. LMAX did it with replicas: every processor gets every input event, all but one has its output ignored, and if the live one fails, the system switches to another one. Fowler says the switch takes a matter of microseconds.",
    ),
    example(
      "A day, replayed",
      `<p>Suppose a replay runs at 2 million events a second.</p>` +
        table(
          3,
          "Suppose: made-up numbers.",
          ["Way", "Events", "Time"],
          [
            ["Full replay", "600 million", "300 s"],
            ["Snapshot, then tail", "20 million", "10 s"],
          ],
        ) +
        `<p>A bad order went out? Replay the log on a test build, up to the event that sent it.</p>`,
      "Case three: a day, replayed, in numbers, which are made up. Suppose the day's log holds six hundred million events, and a replay runs at two million events a second. A full replay takes three hundred seconds, five minutes. Suppose a snapshot was taken twenty million events before the crash. Load it, replay the twenty million, and the engine is back in ten seconds. And when a bad order has gone out, replay the same log on a test build, up to the event that sent it. The same inputs give the same state, so you see what the engine saw.",
    ),

    questionSlide({
      id: "jl12-reproduce",
      heading: "A bad order at 10:03",
      stem: "A bad order went out at 10:03. How do you reproduce the engine's state at that moment, offline?",
      options: [
        "Rerun on today's feed",
        "Restore last snapshot only",
        "Replay log to 10:03",
        "Read the output log",
      ],
      answer: 2,
      why: "The same inputs in the same order give the same state. Replay the log up to the event at 10:03, on a test build, and you have the state the engine had. A snapshot alone is the state of an earlier time, not of 10:03.",
      say: "A bad order went out at 10:03. How do you reproduce the engine's state at that moment, offline? Tap the answer you think is right.",
      teaches: heading("Principle", "Same inputs, same state"),
    }),
    questionSlide({
      id: "jl12-event-gap",
      heading: "Event 43",
      stem: "The core has applied event 41. Event 43 arrives next. What does it do?",
      options: [
        "Apply 43 now, and 42 later",
        "Refuse 43, and wait for 42",
        "Skip 42 and carry on",
        "Sort by time stamp, then apply",
      ],
      answer: 1,
      why: "The core takes event n plus one only after event n. Event 43 is refused and the state is left as it was. Applying it first, or skipping 42, gives a state that no replay of the log can reproduce.",
      say: "The core has applied event 41. Event 43 arrives next. What does it do? Tap the answer you think is right.",
      teaches: heading("Rules", "One sequenced stream"),
    }),
    questionSlide({
      id: "jl12-which-rule",
      heading: "A stale quote",
      stem: "A core marks a quote stale 5 ms after the last tick. Which test replays safely?",
      options: [
        "Machine clock minus tick time",
        "A random draw each tick",
        "A flag set by a timer thread",
        "Event time minus tick time",
      ],
      answer: 3,
      why: "Only the event time is in the log, so only the event time gives the same answer on every replay. The machine clock, a random draw and a flag set by another thread all differ from one run to the next.",
      say: "A core marks a quote stale 5 milliseconds after the last tick. Which test replays safely? Tap the answer you think is right.",
      teaches: heading("Rules", "No clocks, no randomness"),
    }),
    questionSlide({
      id: "jl12-outside-answer",
      heading: "A risk answer",
      stem: "The core needs a risk service's answer. In a replayable core, how does it arrive?",
      options: [
        "As a later event",
        "A blocking call",
        "A thread that sets state",
        "A cache it fills",
      ],
      answer: 0,
      why: "The core sends a request as output and applies the answer as a later input event, so the answer is in the log and a replay sees it again. A call from inside the logic, or another thread, would change the state outside the log.",
      say: "The core needs a risk service's answer. In a replayable core, how does it arrive? Tap the answer you think is right.",
      teaches: heading("Rules", "What breaks replay"),
    }),
    questionSlide({
      id: "jl12-recovery-time",
      heading: "Recovery time",
      stem: "Replay runs at 2 million events a second. A snapshot is 30 million events behind the crash. How long to recover?",
      options: ["30 seconds", "300 seconds", "15 seconds", "60 seconds"],
      answer: 2,
      why: "30 million events at 2 million a second is 15 seconds. Load the snapshot, then replay only the tail. A full replay of the whole day would take far longer.",
      say: "Replay runs at 2 million events a second. A snapshot is 30 million events behind the crash. How long to recover? Tap the answer you think is right.",
      teaches: heading("Cases", "A day, replayed"),
    }),
  ],
};

export default deck;
