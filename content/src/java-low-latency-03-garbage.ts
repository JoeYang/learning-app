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
 * Session 3 of the Java for low-latency trading course: why garbage hurts. Principle: allocating
 * is cheap, collecting is a pause you do not schedule, so on the hot path garbage is latency you
 * owe later. Rules: three strategies (no garbage, a low-pause collector, no collection), what a
 * low-pause collector still costs, and how to choose by the pause you can accept. Cases: a
 * gateway that pauses once a minute, the same path with no allocation, and the size of a heap
 * that never collects. It charges the budget row "Headroom for the tail". Every fact is in
 * `java-low-latency/sources-03-05.md`; the Java is in `java/lowlatency/garbage`.
 */

const PATHS = "lowlatency/garbage/TickPath.java";

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  owe: "Garbage is latency you owe",
  pauses: "A low-pause collector still pauses",
  tax: "The tax on reference reads",
  never: "Never collect during the session",
  choose: "Choose by the budget",
  heap: "Epsilon, and the size of the heap",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-03-garbage",
  version: 1,
  title: "Why garbage hurts",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 3. Allocating is cheap; collecting is a pause you do not schedule. Three ways to keep the collector off a 20 microsecond path, and why only no garbage fits on its own. Facts are from the sources named.",
      "Welcome to session three, on why garbage hurts. Allocating an object is cheap in Java. Collecting it later is a pause that nobody scheduled. First the principle, then three strategies for keeping the collector off the hot path, and why only one of them fits our budget on its own. Then three cases, and five questions to close.",
    ),

    principle(
      "Allocating is cheap",
      `<p>A new object usually takes space from a buffer that the thread owns. No lock, no wait.</p>` +
        `<p>The bill comes later. A dead object is garbage, and when memory fills, the collector must run.</p>` +
        env(
          "example",
          "Suppose each tick allocates 100 bytes, and the engine sees 100,000 ticks a second. That is 10 MB of garbage every second.",
          { number: 1 },
        ),
      "Allocating in Java is cheap. A new object usually takes its space from a buffer that belongs to the thread, so there is no lock and no waiting. The bill comes later. Every dead object is garbage, and when memory fills, the collector has to run. Suppose each tick allocates a hundred bytes, and the engine sees a hundred thousand ticks a second. That is ten million bytes of garbage every second, and the collections that clear it are on nobody's schedule.",
    ),
    principle(
      T.owe,
      `<p>${hl("On the hot path, garbage is latency you owe later.")}</p>` +
        `<p>A pause stops the application threads. It lands on whichever order is in flight.</p>` +
        table(
          1,
          "The row this session charges. The budget is made up.",
          ["Stage", "Budget"],
          [
            ["Headroom for the tail", "3 µs"],
            ["Total, 99.9th percentile", "20 µs"],
          ],
        ),
      "So here is the principle. On the hot path, garbage is latency you owe later. You do not pay when you allocate. You pay when the collector runs, and a pause stops the application threads, so it lands on whichever order happens to be in flight. This session charges the row called headroom for the tail: three microseconds, out of a total of twenty. Remember that the budget numbers in this course are made up. Session one showed why the slow tail is the cost.",
    ),

    rule(
      "Three strategies",
      table(
        2,
        "Three ways to keep the collector off the path.",
        ["Strategy", "In short"],
        [
          ["No garbage", "allocate nothing once running"],
          ["Low-pause collector", "collect, with short pauses"],
          ["No collection", "never collect in the session"],
        ],
      ) +
        `<p>Session 4 shows how to make no garbage. The third rests on it. The next rules take the other two.</p>`,
      "There are three strategies. One: make no garbage once the system is running. Two: use a collector built for short pauses, such as ZGC. Three: never collect during the session, by giving the program memory that does not fill before the close. The third rests on the first, because it only works when the garbage is small. The next rules take the second and the third in turn, and then give our guidance for choosing. Session four shows how to make no garbage.",
    ),
    rule(
      T.pauses,
      `<p>The goal of generational ZGC, in its JEP: “Pause times should not exceed 1 millisecond”. Java 25 has no other mode of ZGC.</p>` +
        `<p>1 millisecond is 1,000 microseconds: 50 times our whole budget of 20, and 333 times the 3 of headroom.</p>` +
        `<p>The JEP also says its pauses are “measured in microseconds”. Suppose a pause of 100 µs: still over 33 times the headroom.</p>`,
      "A low-pause collector still pauses. ZGC is one of them. Its JEP states the goal that pause times should not exceed one millisecond, and in Java 25 that generational mode is the only mode ZGC has. One millisecond is a thousand microseconds: fifty times our whole budget of twenty microseconds, and three hundred and thirty three times the three microseconds of headroom. The JEP also says the pauses are measured in microseconds. Suppose a hundred of them: that is still over thirty three times the headroom.",
    ),
    rule(
      T.tax,
      `<p>ZGC's load barrier is “a fragment of code injected by ZGC into the application” wherever it reads a reference field. Generational ZGC adds store barriers.</p>` +
        `<p>A steady cost on each read of a reference, and each store of one, not a pause. Paid even when nothing collects: “the choice of GC means choosing the set of GC barriers that the workload has to use”. Epsilon JEP.</p>`,
      "ZGC has a load barrier, which its JEP describes as a fragment of code injected into the application wherever the application reads a reference field. Generational ZGC adds store barriers too. That is a steady cost on every read of a reference and every store of one, not a pause. You pay it even when nothing is collected: the JEP for Epsilon says that choosing a collector means choosing the set of barriers the workload has to use. Other collectors have barriers too, and Epsilon's is empty.",
    ),
    rule(
      T.never,
      `<p>Size memory so that it does not fill before the close. With the default collector, size the young generation too. A low-pause collector starts before the heap is full, so check the GC log.</p>` +
        `<p>Epsilon “handles memory allocation but does not implement any actual memory reclamation mechanism”. When the heap is full, “the JVM will shut down”. It is experimental in Java 25.</p>` +
        `<p>The cost: the heap must hold everything the session allocates.</p>`,
      "The third strategy is to never collect during the session. Size the memory so that it does not fill before the close. With the default collector that includes the young generation, because a young collection runs when it fills. A low-pause collector starts its cycles before the heap is full, so check the collection log to be sure. The JDK even has a collector for this. Epsilon, in its JEP, handles memory allocation but implements no memory reclamation, and once the heap is exhausted the JVM shuts down. In Java 25 it is still experimental. The cost is plain: the heap must hold everything the session allocates.",
    ),
    rule(
      T.choose,
      table(
        3,
        "Our guidance: choose by the pause you can accept.",
        ["Pause you can accept", "Strategy"],
        [
          ["200 ms or more", "the default collector"],
          ["About 1 to 200 ms", "a low-pause collector"],
          ["Well under 1 ms", "no garbage"],
        ],
      ) +
        `<p>G1, the default, aims at 200 ms: an aim, not a bound. A heap that never fills rests on no garbage. Only no garbage fits 20 microseconds.</p>`,
      "Now our guidance for choosing. If you can accept pauses of two hundred milliseconds or more, the default collector will do. G1 aims at two hundred milliseconds by default, and the JEP for generational ZGC says that G1's pauses range from milliseconds to seconds: an aim, not a bound. From about one millisecond up to that, use a low-pause collector. Well under a millisecond, as in our engine, make no garbage. A heap that never fills rests on no garbage too. In Java 27 G1 is the default in all environments.",
    ),

    example(
      "A gateway that pauses once a minute",
      `<p>Suppose a gateway makes 5 MB of garbage a second, and a collection runs each 300 MB. Each stops it for 20 ms.</p>` +
        table(
          4,
          "One gateway, in numbers.",
          ["Quantity", "Value"],
          [
            ["A collection", "every 60 seconds"],
            ["Worst wait, against 20 µs", "1,000 times"],
            ["Pauses in 6.5 hours", "390"],
          ],
        ) +
        `<p>Orders arrive evenly: 1 in 3,000 meets a pause. That is past the 99.9th percentile, so watch the maximum too.</p>`,
      "First case: a gateway that pauses once a minute. Suppose it makes five megabytes of garbage a second, and a collection runs each time three hundred megabytes have piled up. That is one a minute. Suppose each stops the gateway for twenty milliseconds. An order that meets a pause waits up to a thousand times its twenty microsecond budget, and a six and a half hour session has three hundred and ninety pauses. If orders arrive evenly, one order in three thousand meets a pause. That is beyond the ninety ninth point nine percentile, so watch the maximum too.",
    ),
    example(
      "The same path, no allocation",
      code(javaSnippet(PATHS, "paths")) +
        `<p>A million calls of each. The first leaves an object a call; the second, nothing that grows.</p>`,
      "Second case: the same path, with no allocation after warm-up. Both methods do the same sum for a tick. The first makes a new quote for every tick, so it leaves one object behind on each call. The second writes into a slot that was made once. The check runs a million calls of each and counts the bytes the thread allocates. The first allocates at least one object a call. The second allocates nothing that grows with the calls. The answer is the same. What is left for the collector is not.",
    ),
    example(
      T.heap,
      `<p>The Epsilon JEP names the case: for an application that is “(almost) completely garbage-free”, “accepting the GC cycle might be a design issue”.</p>` +
        table(
          5,
          "Suppose: the heap for a 6.5-hour session of 23,400 seconds.",
          ["Garbage a second", "Heap needed"],
          [
            ["10 MB", "234 GB"],
            ["1 KB", "23.4 MB"],
          ],
        ),
      "Third case: the JDK's own precedent. The Epsilon JEP names this use. For an application that is almost completely garbage free, it says, accepting the collection cycle might be a design issue. What does it take? Suppose the engine makes ten megabytes of garbage a second, as on our first slide. A session is twenty three thousand four hundred seconds, so the heap would need two hundred and thirty four gigabytes. Suppose instead it makes one kilobyte a second: that is twenty three point four megabytes. No garbage is what makes no collection possible.",
    ),

    questionSlide({
      id: "jl3-quote-feed",
      heading: "A quote feed",
      stem: "A quote feed allocates freely and can accept pauses of a few hundred milliseconds. What is the cheapest strategy?",
      options: [
        "A low-pause collector",
        "Rewrite to make no garbage",
        "The default collector",
        "A heap that never fills",
      ],
      answer: 2,
      why: "G1, the default, aims at 200 ms, so a few hundred milliseconds needs no code change and no special collector. The other strategies cost more than this feed needs.",
      say: "A quote feed allocates freely and can accept pauses of a few hundred milliseconds. What is the cheapest strategy? Tap the answer you think is right.",
      teaches: heading("Rules", T.choose),
    }),
    questionSlide({
      id: "jl3-zgc-for-engine",
      heading: "ZGC for the engine",
      stem: "A team picks ZGC for the 20 microsecond engine, since its pauses are under a millisecond. What is wrong with that?",
      options: [
        "ZGC is not in Java 25",
        "1 ms is 50x the budget",
        "ZGC pauses for seconds",
        "Pauses hit the mean only",
      ],
      answer: 1,
      why: "One millisecond is 1,000 microseconds, 50 times the whole 20 microsecond budget and 333 times the 3 of headroom. ZGC is a good low-pause collector, but the wrong strategy for this path.",
      say: "A team picks ZGC for the 20 microsecond engine, since its pauses are under a millisecond. What is wrong with that? Tap the answer you think is right.",
      teaches: heading("Rules", T.pauses),
    }),
    questionSlide({
      id: "jl3-barriers-no-garbage",
      heading: "No garbage, still ZGC",
      stem: "The path allocates nothing after warm-up, but the process runs ZGC. Does the collector still cost it something?",
      options: [
        "No: no garbage means no cost",
        "Only while a collection runs",
        "Only during JVM start-up",
        "Yes: barriers on references",
      ],
      answer: 3,
      why: "The load barrier is code in the application wherever it reads a reference field, and generational ZGC adds store barriers. So the choice of collector is paid on every read and store of a reference, even when no collection cycle happens. It is a steady cost, not a pause.",
      say: "The path allocates nothing after warm-up, but the process runs ZGC. Does the collector still cost it something? Tap the answer you think is right.",
      teaches: heading("Rules", T.tax),
    }),
    questionSlide({
      id: "jl3-session-heap",
      heading: "Pick for the session",
      stem: "The path makes 10 MB of garbage a second over 6.5 hours, on a 64 GB box. The budget is 20 microseconds. What fits?",
      options: [
        "A low-pause collector",
        "The default collector",
        "Allocate nothing",
        "A heap that never fills",
      ],
      answer: 2,
      why: "10 MB a second for 23,400 seconds is 234 GB, more than the box holds, so the heap fills and a collector must pause, for longer than 20 microseconds. Only no garbage fits.",
      say: "The path makes 10 megabytes of garbage a second over 6.5 hours, on a 64 gigabyte box. The budget is 20 microseconds. What fits? Tap the answer you think is right.",
      teaches: heading("Rules", T.choose),
    }),
    questionSlide({
      id: "jl3-pricing-service",
      heading: "A pricing service",
      stem: "A pricing service allocates freely and can accept pauses of about a millisecond. What is the cheapest strategy that fits?",
      options: [
        "A low-pause collector",
        "The default collector",
        "Make no garbage at all",
        "Never collect, ever",
      ],
      answer: 0,
      why: "About a millisecond is a low-pause collector's goal. The default collector aims at 200 ms and its pauses range from milliseconds to seconds, and the other two ask for work that this service does not need.",
      say: "A pricing service allocates freely and can accept pauses of about a millisecond. What is the cheapest strategy that fits? Tap the answer you think is right.",
      teaches: heading("Rules", T.choose),
    }),
  ],
};

export default deck;
