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
 * Session 21 of the Java for low-latency trading course: which collector for which process.
 * Principle: every collector sends a bill, in pauses or in room and cores. Rules: name the
 * collector, who stops the threads and for what, the same load under each, the room that a
 * collector needs, very large arrays, and Azul's C4. Cases: a gateway and an engine side by side,
 * and a small container that got another collector. It charges the budget row "Headroom for the
 * tail". Session 3 chose a strategy by the pause that a path can take; this one measures the
 * collectors and shows what each needs. Every fact is in `java-low-latency/sources-20-22.md`; the
 * Java, a model, is in `java/lowlatency/collector`.
 */

const GUARD = "lowlatency/collector/Guard.java";

const SRC_RUN = `<span class="small">Measured on Java 25</span>`;
const SRC_TUNE = `<span class="small">Java 25, garbage collection tuning guide</span>`;
const SRC_AZUL = `<span class="small">Azul Prime documentation</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  name: "Name the collector",
  stops: "Who stops you, and for what",
  load: "One load, five collectors",
  room: "Short pauses need spare room",
  big: "Very large arrays",
  zing: "On Zing it is chosen for you",
  two: "The gateway and the engine",
  small: "The small container",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-21-choosing-a-collector",
  version: 1,
  title: "Choosing a collector",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 21. Every collector sends a bill: pauses, or spare memory and cores. The same load under five collectors, the stall that no pause log shows, and what to choose for a gateway and for an engine. Facts are from the sources named.",
      "Welcome to session twenty one, on choosing a collector. Session three said that garbage is latency you owe later, and that only a path with no garbage fits twenty microseconds. But the engine is not the only process you run. Gateways, monitors and tools all make garbage, and each needs a collector that suits it. We run the same load under five collectors, and compare the bills. We look at a delay that no pause log shows. Two cases follow, then five questions.",
    ),

    principle(
      "The pause follows what lives",
      `<p>A dead object costs almost nothing. A live one is found, and often copied.</p>` +
        table(
          1,
          "A million orders a second, 2 GB, 20 cores. Longest pause, in ms.",
          ["Each order lives", "G1", "Parallel"],
          [
            ["an instant *", "2", "1 to 5"],
            ["0.1 s", "4", "4"],
            ["1 s", "6 to 10", "10 to 15"],
            ["3 s", "21", "28 to 30"],
          ],
        ) +
        `<p>${SRC_RUN}. Each row makes 96 MB a second.<br>* Beside 3 million that stay.</p>`,
      "What makes a pause long? Not the garbage. A dead object costs a collection almost nothing, because nobody looks at it. A live object must be found, and often copied. We made a million orders a second, and changed only how long each one lived. When they died at once, the longest pause was a few milliseconds. When each lived for three seconds, it was twenty to thirty, with the same amount of garbage. So the expensive objects live for a while and then die: resting orders, the state of a session, a cache that turns over. The first row also kept three million old orders, and those cost little, because a young collection leaves the old part of the heap alone.",
    ),
    principle(
      "Every collector sends a bill",
      `<p>${hl("Every collector sends a bill: in pauses, or in spare memory and cores. Choose the bill that this process can pay.")}</p>` +
        `<p>So there is no best collector. There is one for the gateway, one for the engine, and one for the overnight report.</p>` +
        `<p>This session charges the row Headroom for the tail: 3 µs. The budget is made up.</p>`,
      "So here is the principle. Every collector sends a bill. Some send it in pauses: all your threads stop while the work is done. Others do the work beside you, and send the bill in spare memory, in cores, and in a small tax on reading references. Session three named that tax. So there is no best collector. Choose the bill that this process can pay. This session charges the row called headroom for the tail, three microseconds. The budget is made up, and no pause on the last slide fits into it.",
    ),

    rule(
      T.name,
      code(javaSnippet(GUARD, "require")) +
        `<p>With one processor, or under 1,792 MB of memory, Java 25 picks Serial and not G1. ${SRC_TUNE} From Java 27 it always picks G1 (JEP 523).</p>` +
        `<p>So name the collector on the command line, and check it at start-up. The JVM's own names: G1, ZGC, Shenandoah, PS for Parallel.</p>`,
      "Rule one: name the collector. If you do not, the JVM looks at the machine and picks one. Java twenty five picks G1 on a server. But with one processor, or with less than about one point eight gigabytes of memory, it picks Serial, which does all its work in one thread while yours stand still. So a new container can change your collector. From Java twenty seven, it always picks G1. Name the collector on the command line. Then let the program check it at start-up, as this method does. It asks the JVM for the names of its collectors, and refuses to start without the right one.",
    ),
    rule(
      T.stops,
      table(
        2,
        "When each does its work.",
        ["Collector", "Finds the live", "Moves them"],
        [
          ["Serial, Parallel", "in a pause", "in a pause"],
          ["G1", "partly beside", "in a pause"],
          ["ZGC, Shenandoah", "beside you", "beside you"],
          ["Epsilon", "never", "never"],
        ],
      ) +
        `<p>Both jobs grow with what is alive. So a pause that contains neither stays short, however large the heap is.</p>`,
      "Rule two: ask who stops you, and for what. A collector has two big jobs. It must find the objects that are alive, and it must move them together, so that there is free space in one piece. Serial and Parallel do both while your threads stand still. G1 looks through the old part of the heap beside you, but it looks through the young part, and moves objects, in pauses. Z and Shenandoah do both jobs beside you, and stop you only for short steps in between. Both jobs grow with the number of live objects. So a pause that contains neither stays short, even on a very large heap.",
    ),
    rule(
      T.load,
      table(
        3,
        "A million orders a second, each alive for one second. 2 GB, 20 cores.",
        ["Collector", "Longest, ms", "Pauses"],
        [
          ["Serial", "43 to 47", "3"],
          ["Parallel", "10 to 15", "3"],
          ["G1", "6 to 10", "1"],
          ["Shenandoah", "0.4 to 0.7", "7"],
          ["ZGC", "0.1", "15"],
        ],
      ) +
        `<p>${SRC_RUN}, 15 seconds each, after the first three. Even 0.1 ms is five times the whole budget of the engine.</p>`,
      "Rule three: compare them on one load, and make it yours. Here is ours. One thread makes a million orders a second, each order lives for a second, and the heap has two gigabytes. The longest pause with Serial was over forty milliseconds. With Parallel and G1 it was ten or so, because they shared the work among fifteen threads, and Serial has one. With Shenandoah, under one. With Z, a tenth of a millisecond. For a gateway that may be all you need. But a tenth of a millisecond is five times the whole budget of the engine. And this is one load on one machine. Replay a recorded day of yours, at its peak rate, before you choose.",
    ),
    rule(
      T.room,
      table(
        4,
        "ZGC, 96 MB alive, one thread making orders as fast as it can.",
        ["Heap, MB", "Orders a second", "Longest stall"],
        [
          ["2,048", "80 million", "none"],
          ["512", "44 million", "none"],
          ["256", "11 million", "233 ms"],
        ],
      ) +
        `<p>${SRC_RUN}. ZGC's own pause lines never passed 0.05 ms.</p>` +
        `<p>The heap must hold the live objects, with “enough headroom in the heap to allow allocations to be serviced while the GC is running”. ${SRC_TUNE}</p>`,
      "Rule four: short pauses need spare room. A collector that works beside you is in a race with you. If the heap fills before it is done, your thread must wait for memory. That is an allocation stall. It is not a pause, so it is not among the pauses in the log. We gave Z the same work in three heaps. With half a gigabyte, the collector kept two or three more cores busy. With a quarter, our thread was held for up to two hundred and thirty milliseconds, while the pause lines of the log showed less than a twentieth of a millisecond. So search the log for the words allocation stall. Suppose the gateway makes four hundred megabytes a second at its peak, and a cycle takes half a second. Two hundred megabytes come during one cycle, and only the next one frees them. So leave twice that, four hundred, beyond what is alive, and then some.",
    ),
    rule(
      T.big,
      `<p>G1 cuts the heap into regions: 1 MB each in a 2 GB heap. An object of more than half a region is treated specially, and a stream of them makes G1 collect far more often.</p>` +
        table(
          5,
          "The load of table 3, plus 1,000 byte arrays a second.",
          ["Each array", "Pauses in 12 s"],
          [
            ["500 KB", "6"],
            ["600 KB", "47 to 54"],
          ],
        ) +
        `<p>${SRC_RUN}. A HashMap's table passes that size at 49,153 entries. So build large tables at start-up, at full size.</p>`,
      "Rule five: look out for very large arrays on G1. G1 cuts the heap into about two thousand regions. In a heap of two gigabytes, each has one megabyte. An object larger than half a region gets whole regions of its own, outside the young part of the heap. Making many of them starts collections. We added a thousand arrays a second to our load. With arrays of five hundred kilobytes, there were six pauses in twelve seconds. With six hundred, about fifty. Such arrays come from a map, a list or a text buffer that grows. And a table of references is worse than our arrays of bytes, because G1 frees large arrays of plain numbers early, and the others only at the end of a long cycle. The table of a hash map passes that size at forty nine thousand, one hundred and fifty three entries. So build large tables at start-up, at full size, and keep them.",
    ),
    rule(
      T.zing,
      `<p>Azul's Zing has one collector, C4, “replacing the other Garbage Collectors which are available in OpenJDK”. ${SRC_AZUL}</p>` +
        `<p>It finds and moves objects beside you, as ZGC does, and “eliminates almost all stop-the-world pauses”. We have not run it.</p>` +
        `<p>You still choose two things: the size of the heap, and how much each process allocates. So rule four still holds.</p>`,
      "Rule six: on Zing, it is chosen for you. Azul's Zing is a JVM with one collector, called C4, which replaces all the others. Like Z, it finds and moves objects while your threads run. Azul says that it eliminates almost all pauses that stop the world. We have not run it, so we give no numbers. What is left for you is the heap size, and how much each process allocates. C4 is in the same race as Z. So test it at your peak rate, and ask Azul where its log shows a thread that had to wait for memory.",
    ),

    example(
      T.two,
      table(
        6,
        "Our guidance, while the market is open.",
        ["", "Gateway", "Engine"],
        [
          ["Work", "many sessions", "one thread"],
          ["Garbage", "kept low", "none"],
          ["Collector", "ZGC, or C4", "must not run"],
          ["Heap", "room for the peak", "fixed"],
          ["Watch", "stalls", "the count"],
        ],
      ) +
        `<p>The engine's thread should also have little to do with references: they carry the tax of session 3.</p>`,
      "First case: the gateway and the engine. The gateway talks to many clients, and it handles text, timers and logins. Making no garbage at all there is hard, and not worth the effort. So keep garbage low, choose a collector with short pauses, give it room for the peak, and watch for stalls. The engine is one thread with an order book. There, make no garbage while the market is open, as session four showed, so that the collector never runs. Our guard can count collections. Read the count at the open and at the close. With G1, the two must be equal on the engine. If they are not, something allocates, and session fifteen shows how to find it. Shenandoah does not suit this check: it also collects every five minutes, by the clock.",
    ),
    example(
      T.small,
      env(
        "example",
        "Suppose a gateway moves into a container with the same 16 cores, but only 1.5 GB of memory. The code is the same, and so are the flags. No flag names a collector.",
        { number: 1 },
      ) +
        `<p>Java 25 now picks Serial. We ran our load in such a container: its longest pause was 46 ms, and 8 ms with G1 named. ${SRC_RUN}, 20 cores</p>` +
        `<p>The flag in the script would have kept G1. The guard would have refused to start.</p>`,
      "Second case: the small container. Suppose a gateway moves from a large server into a container. It still sees sixteen cores, but it gets only one and a half gigabytes of memory. Code and flags are the same, and no flag names a collector. The next day, some orders wait more than forty milliseconds. Nothing in the release explains it. What changed is that the JVM saw little memory, and picked Serial. We ran our load in such a container, and the longest pause was forty six milliseconds. With G1 named on the command line, it was eight. The guard from rule one would have shown it at once. Cores matter too. Tied to one core, G1 paused as long as Serial, because it had only one thread to work with.",
    ),

    questionSlide({
      id: "jl21-clean-log",
      heading: "A clean pause log",
      stem: "A gateway runs ZGC. No pause in the log is above 0.1 ms, but at the peak one order waited 60 ms for memory. What do you look for?",
      options: [
        "Allocation stalls, and a larger heap",
        "A shorter pause target",
        "Full collections",
        "An array of more than half a region, made at start-up",
      ],
      answer: 0,
      why: "A thread that allocates faster than the collector frees must wait. That is a stall, and not a pause, so the pause lines stay clean. More room, or less garbage, cures it.",
      say: "A gateway runs Z. No pause in the log is above a tenth of a millisecond, but at the peak one order waited sixty milliseconds for memory. What do you look for? Tap the answer you think is right.",
      teaches: heading("Rules", T.room),
    }),
    questionSlide({
      id: "jl21-same-garbage",
      heading: "The same garbage",
      stem: "Two G1 services make 100 MB of garbage a second. In A every object dies at once. In B each lives two seconds. Which pauses longer?",
      options: [
        "A: more is dead",
        "Neither: the rate is the same",
        "It depends only on the heap size",
        "B: more is alive to copy",
      ],
      answer: 3,
      why: "A young collection copies what is alive and never looks at the dead. In B, about 200 MB are alive at any moment. So the lifetime sets the pause, at the same rate of garbage.",
      say: "Two services on G1 make a hundred megabytes of garbage a second. In A, every object dies at once. In B, each lives for two seconds. Which pauses longer? Tap the answer you think is right.",
      teaches: heading("Principle", "The pause follows what lives"),
    }),
    questionSlide({
      id: "jl21-new-container",
      heading: "A new container",
      stem: "A service on Java 25 moves to a container with the same cores and 1.5 GB of memory. No flag names a collector. Pauses grow from 10 to 45 ms. Why?",
      options: [
        "G1 is slower there",
        "The JVM now picks Serial",
        "The code must be compiled again",
        "Containers turn the collector off",
      ],
      answer: 1,
      why: "Under 1,792 MB, Java 25 picks Serial, which does all its work in one thread while yours stand still, however many cores there are. Name the collector on the command line, and check it at start-up.",
      say: "A service on Java twenty five moves to a container with the same cores, but one and a half gigabytes of memory. The flags name no collector. Its pauses grow from ten to forty five milliseconds. Why? Tap the answer you think is right.",
      teaches: heading("Cases", T.small),
    }),
    questionSlide({
      id: "jl21-growing-map",
      heading: "A map that grows",
      stem: "G1, 2 GB. A map is built a hundred times a second, and dropped. Since it passed 50,000 entries, there are many more pauses. What fixes it best?",
      options: [
        "A map with smaller keys",
        "A shorter pause target",
        "One map, made at full size and kept",
        "More threads for the collector to use in each pause",
      ],
      answer: 2,
      why: "Past 49,152 entries the map's table is larger than half a region, and G1 gives each new one whole regions of its own. Make the table once, at start-up, and empty it when you reuse it.",
      say: "G1, with a heap of two gigabytes. A map is built a hundred times a second, and dropped. Since it has more than fifty thousand entries, there are many more pauses. What fixes it best? Tap the answer you think is right.",
      teaches: heading("Rules", T.big),
    }),
    questionSlide({
      id: "jl21-three-then-five",
      heading: "Three, then five",
      stem: "The engine runs G1. The guard counts 3 collections at the open, and 5 at the close. Every pause was short. What does it tell you?",
      options: [
        "Nothing: a few collections a day are normal",
        "The heap is too large",
        "The engine runs the wrong collector",
        "Something there makes garbage",
      ],
      answer: 3,
      why: "G1 collects when memory fills up. An engine that allocates nothing while the market is open does not fill it, so two more collections mean that something allocates, and each pause landed on some order. Session 15 shows how to find it.",
      say: "The engine runs G1. The guard counts three collections at the open, and five at the close. Every pause was short. What does it tell you? Tap the answer you think is right.",
      teaches: heading("Cases", T.two),
    }),
  ],
};

export default deck;
