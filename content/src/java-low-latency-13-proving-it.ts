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
 * Session 13 of the course on Java for low-latency trading, the last. Principle: a benchmark is
 * easy to write and easy to fool yourself with, so measure the real path and keep measuring after
 * every change. Rules: what a micro-benchmark can say, the compiler removing work whose result is
 * ignored, profilers and safepoints, time on the wire, and a latency gate that fails the build.
 * Cases: a benchmark that measured nothing, a regression the mean missed, and the whole path
 * against 20 µs. Every fact is in `java-low-latency/sources-11-13.md`. The Java is in
 * `java/lowlatency/proof`.
 */

const GATE = "lowlatency/proof/Gate.java";
const BENCH = "lowlatency/proof/Bench.java";

const src = (text: string): string => `<span class="small">${text}</span>`;

const deck: DeckSource = {
  id: "java-low-latency-13-proving-it",
  version: 1,
  title: "Proving it",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 13. A benchmark is easy to write and easy to fool yourself with: what a micro-benchmark can say, code the compiler removes, profilers that mislead, time on the wire, and a latency check that fails the build. Facts are from the sources named.",
      "Welcome to session thirteen, the last on the path itself. Twelve sessions each spent part of a twenty microsecond budget. This session asks how you would know. We start with why benchmarks fool us, then five rules: what a micro-benchmark can say, code the compiler removes, profilers and safepoints, time on the wire, and a gate that fails the build. Then three cases, one of which closes the budget table, and five questions.",
    ),

    principle(
      "Numbers are easy to get",
      `<p>${hl("A benchmark answers the question it asked, not the one you meant.")}</p>` +
        table(
          1,
          "What you think you measure.",
          ["You think", "You measure"],
          [
            ["The decode step", "an empty loop"],
            ["The strategy", "one warm path"],
            ["The hot method", "code near a safepoint"],
            ["Wire to wire", "time inside the process"],
          ],
        ),
      "A benchmark is easy to write, and it always gives you a number. That is the trouble. A benchmark answers the question it asked, not the one you meant. You think you are measuring the decode step, and you measure an empty loop, because the compiler removed the work. You think you measure the strategy, and you measure one warm path. You think you have found the hot method, and you have found the code near a safepoint. You think you measured wire to wire, and you timed inside the process. Each rule that follows is one of these traps.",
    ),
    principle(
      "Measure the real path",
      `<p>${hl("Measure the real path, and keep measuring after every change.")}</p>` +
        `<p>The <b>real path</b>: the build that ships, real or replayed traffic, wire to wire, read at the tail.</p>` +
        `<p><b>Budget</b> (made up): the last row, 20 µs at the 99.9th percentile, is the whole path. Every row above it is a guess until the whole path is measured.</p>`,
      "So the principle: measure the real path, and keep measuring after every change. The real path is the build that ships, with real or replayed traffic, from the wire in to the wire out, read at the tail. In the budget table the last row is the whole path: twenty microseconds at the ninety nine point nine percentile. Every row above it is a guess until the whole path is measured. Session one showed why we read the tail, and why we measure from when the event should have been handled. A change can move the tail and slip past a benchmark of one piece.",
    ),

    rule(
      "What a micro-benchmark says",
      `<p>JMH, the Java Microbenchmark Harness, builds “nano/micro/milli/macro benchmarks”. A micro-benchmark times one piece, warm, alone.</p>` +
        `<p>Our view: it cannot say how that piece behaves in the whole path: cold caches, other threads, the real mix of calls.</p>` +
        `<p>JMH's samples: tests can “mix their profiles together”, so each runs in its own forked process.</p>` +
        src("JMH README and samples"),
      "Rule one: know what a micro-benchmark can say. A harness such as JMH, the Java Microbenchmark Harness, times one piece of code, warmed up, alone. That is useful for choosing between two versions of a method. Our view: it cannot tell you how that piece behaves inside the whole path, with cold caches, other threads and the real mix of calls. JMH's own samples warn that tests can mix their profiles together, which is why it runs each test in a forked process by default. Session nine showed how the profile steers the compiler.",
    ),
    rule(
      "The compiler drops unused work",
      `<p>JMH samples: unused result, “optimized away”; predictable input, “foldable”; your own loop, “merge the loop iterations”.</p>` +
        code(javaSnippet(BENCH, "keep")),
      "Rule two: the compiler removes work whose result you ignore. The JMH samples say that if the result is not used, the entire computation is optimized away. If the input is predictable, the computation is foldable: the compiler may do it once and reuse the answer. A loop of your own is no safe harbour either: optimizers merge the loop iterations. The model shows one idea only: the body returns its result, and the harness takes it. It measures nothing. JMH is what you use: it runs the loop for you, takes results in a black hole, and you read inputs from fields of its state objects that can change.",
    ),
    rule(
      "Profilers and safepoints",
      `<p><b>Safepoint bias</b>: a profiler that samples only at safepoints is “biased towards the next available safepoint poll location”.</p>` +
        `<p><b>JFR</b> avoided it by parsing stacks “at code locations that are not necessarily safepoints”. <b>Java 25</b>, JEP 518, for stability: it records where the thread was and walks the stack at the next safepoint, “adjusting for safepoint bias”. Some remains, in intrinsics.</p>` +
        `<p>async-profiler “does not suffer from” it. Our guidance: cross-check with another tool.</p>` +
        src("JEP 518; Psy-Lob-Saw; async-profiler"),
      "Rule three: know how your profiler samples. A profiler that samples only at safepoints is, in the words of a 2016 post on the Psy-Lob-Saw blog, biased towards the next available safepoint poll location. Before Java 25, the JDK Flight Recorder already avoided this bias: it parsed stacks wherever the thread stopped. JEP 518, delivered in Java 25, changed that for stability: JFR now records where the thread was and walks its stack at the next safepoint, adjusting for safepoint bias. The JEP says some bias remains, for example inside intrinsics. The async-profiler README says it does not suffer from the problem. Our guidance: cross-check one tool with another.",
    ),
    rule(
      "Time on the wire",
      `<p>The budget is wire to wire. A timer inside your process starts after the packet arrived and stops before it left.</p>` +
        `<p>Linux can ask the network card to stamp packets: “rx timestamps generated by the network adapter”, and the same for tx.</p>` +
        `<p>A bypass stack has its own way, or stamp at a tap on the wire.</p>` +
        `<p>Our guidance: stamp at the wire, then read the tail of the whole path.</p>` +
        src("Linux kernel documentation, Timestamping"),
      "Rule four: take the time on the wire, not inside the process. The budget is wire to wire. A timer inside your process starts after the packet has already arrived, and stops before it has left, so it cannot see the time in the card and the kernel. The Linux timestamping documentation describes a way to request receive timestamps generated by the network adapter, and the same for transmit. That is the kernel's way: a bypass stack has its own, or you stamp at a tap on the wire. Our guidance: stamp at the wire, and read the tail of the whole path.",
    ),
    rule(
      "A latency gate",
      `<p>Replay a recorded day on a box tuned like production. Fail the build when p99.9 is over the cap.</p>` +
        code(javaSnippet(GATE, "gate")),
      "Rule five: make the build do the measuring. On every change, replay a recorded day; with a deterministic core, the log of session twelve is that input. Run it on the same kind of box, tuned the same way, or noise will fail the build. The gate throws, and the build fails, when the ninety nine point nine percentile is over the cap. Our guidance: give the gate enough samples. At one thousand, that percentile is set by the two slowest, so it moves by luck: take far more. Session one showed that it ignores the slowest few; gate the worst as well if a single outlier matters.",
    ),

    example(
      "A benchmark that measured nothing",
      `<p>Suppose a benchmark of the decode step reports 0.5 ns a call. The row is 1 µs: 1,000 ns, 2,000 times more.</p>` +
        `<p>Nobody used the result, so the compiler removed the decode.</p>` +
        `<p>Our guidance: a result far under budget is a bug in the benchmark until proved otherwise.</p>`,
      "Case one: a benchmark that measured nothing. Suppose a benchmark of the decode step reports half a nanosecond a call. The row of the budget says one microsecond, which is a thousand nanoseconds. The benchmark claims to be two thousand times better than the budget. That is too good to be true. Suppose nobody used the result, so the compiler removed the decode, and the loop timed nothing. Our guidance: a result far under the budget is a bug in the benchmark until proved otherwise.",
    ),
    example(
      "A regression the mean missed",
      table(
        2,
        "Suppose 1,000 samples, in µs.",
        ["Run", "Mean", "p99.9"],
        [
          ["Before", "10.01", "16"],
          ["After", "10.06", "40"],
        ],
      ) +
        `<p>998 samples are 10 in both runs. The two slowest go from 16 to 40.</p>` +
        `<p>The mean moves 0.05. The gate, with a cap of 20, fails on p99.9.</p>`,
      "Case two: a regression that the mean did not see. These numbers are made up. Suppose one thousand wire to wire samples. In both runs, nine hundred and ninety eight of them are ten microseconds. Before the change, the two slowest are sixteen microseconds, so the mean is ten point oh one, and the ninety nine point nine percentile is sixteen. After the change, the two slowest are forty. The mean moves by five hundredths of a microsecond. The percentile is forty, over the cap of twenty, and the gate fails the build. At one thousand samples that percentile is decided by the two slowest, so take more.",
    ),
    example(
      "The whole path against 20 µs",
      table(
        3,
        "The budget, closed. Made up.",
        ["Stage", "µs"],
        [
          ["Network in", "2"],
          ["Decode the tick", "1"],
          ["Update the book", "2"],
          ["Strategy decides", "5"],
          ["Hop to the gateway", "1"],
          ["Risk checks", "3"],
          ["Encode, network out", "3"],
          ["Headroom for the tail", "3"],
          ["Total at p99.9", "20"],
        ],
      ) +
        `<p>It holds only with: kernel bypass, pinned cores, no collections, the journal beside the path, time on the wire.</p>`,
      "Case three: the budget, closed. Add the rows: two, one, two, five, one, three, three and three. That is twenty microseconds. The rows are allocations, not measurements: percentiles do not add, as session one showed, so the twenty at the ninety nine point nine percentile is proved only by measuring the whole path. It holds only under five assumptions. Cards that go around the kernel: session eleven. Pinned cores: session eight. No garbage collection: sessions three and four. A journal written beside the path: session twelve. And time on the wire: this session. It is the class of an execution algo system, not of the fastest market makers.",
    ),

    questionSlide({
      id: "jl13-too-fast",
      heading: "Too fast",
      stem: "A benchmark of the decode step reports 0.5 ns a call, against a row of 1 µs. What do you suspect first?",
      options: [
        "Decode is that fast here",
        "Work was optimized away",
        "The cache was warm",
        "The garbage collector ran",
      ],
      answer: 1,
      why: "A figure 2,000 times under budget is a bug in the benchmark until proved otherwise. The usual cause is a result nobody uses, which lets the compiler remove the work, so the loop times nothing.",
      say: "A benchmark of the decode step reports 0.5 nanoseconds a call, against a row of 1 microsecond. What do you suspect first? Tap the answer you think is right.",
      teaches: heading("Cases", "A benchmark that measured nothing"),
    }),
    questionSlide({
      id: "jl13-constant-input",
      heading: "A constant input",
      stem: "A benchmark runs decode on the same constant message each time, and uses the result. Why can it still be too fast?",
      options: [
        "The loop runs too long",
        "Decode is not inlined",
        "The answer may be folded",
        "The result type is too small",
      ],
      answer: 2,
      why: "With a predictable input the compiler can compute the answer once and reuse it, so the loop times almost nothing. JMH's samples read their inputs from fields that can change.",
      say: "A benchmark runs decode on the same constant message each time, and uses the result. Why can it still be too fast? Tap the answer you think is right.",
      teaches: heading("Rules", "The compiler drops unused work"),
    }),
    questionSlide({
      id: "jl13-profile-blame",
      heading: "The blamed method",
      stem: "A profiler that stops threads only at safepoints blames one small method. What is the sound next step?",
      options: [
        "Check with another tool",
        "Rewrite it at once",
        "Trust it: samples are exact",
        "Sample every millisecond",
      ],
      answer: 0,
      why: "Samples fall at safepoint polls, so the hot code may lie anywhere between two of them. Check with a profiler that does not sample only at safepoints. A higher rate does not remove the bias.",
      say: "A profiler that stops threads only at safepoints blames one small method. What is the sound next step? Tap the answer you think is right.",
      teaches: heading("Rules", "Profilers and safepoints"),
    }),
    questionSlide({
      id: "jl13-what-to-measure",
      heading: "What to measure",
      stem: "You must show 20 µs at the 99.9th percentile, wire to wire. Which measurement answers it?",
      options: [
        "Mean of a micro-benchmark loop",
        "Timers inside the process",
        "A profile taken at idle",
        "Card timestamps, real traffic",
      ],
      answer: 3,
      why: "The budget is wire to wire at the tail, so you need timestamps taken at the wire, over real or replayed traffic. A mean, a timer inside the process or an idle profile each measure something else.",
      say: "You must show 20 microseconds at the 99.9th percentile, wire to wire. Which measurement answers it? Tap the answer you think is right.",
      teaches: heading("Rules", "Time on the wire"),
    }),
    questionSlide({
      id: "jl13-mean-or-tail",
      heading: "The gate decides",
      stem: "After a change the mean goes from 9.90 to 9.95 µs, and p99.9 from 18 to 19. The cap is 20. What does the gate do?",
      options: [
        "Fails: the mean rose",
        "Passes: p99.9 is under 20",
        "Fails: p99.9 rose",
        "Passes if you run it again",
      ],
      answer: 1,
      why: "The gate compares p99.9 with the cap, not with the last run: 19 is under 20, so it passes, whatever the mean did.",
      say: "After a change the mean goes from 9.90 to 9.95 microseconds, and the 99.9th percentile from 18 to 19. The cap is 20. What does the gate do? Tap the answer you think is right.",
      teaches: heading("Rules", "A latency gate"),
    }),
  ],
};

export default deck;
