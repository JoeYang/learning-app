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
 * Session 1 of the Java for low-latency trading course: latency is a distribution. Principle: the
 * average hides the orders that lost, and the slow tail is the cost. Rules: percentiles, a budget
 * for each stage, the clock that stalls with the system (coordinated omission), measuring from
 * when the work was due, and a histogram built for the job. Cases: a mean of 20 with a worst of
 * 2,000, a load test that paused with the system, and one stall measured two ways. The Java is in
 * `java/lowlatency/histogram`; every fact is in `java-low-latency/sources-01-02.md`.
 */

const HISTOGRAM = "lowlatency/histogram/LatencyHistogram.java";
const LATENCIES = "lowlatency/histogram/Latencies.java";

const SOURCE_WRK2 = `<span class="small">Gil Tene, wrk2 README</span>`;
const SOURCE_HDR = `<span class="small">HdrHistogram and wrk2 READMEs</span>`;

const deck: DeckSource = {
  id: "java-low-latency-01-latency-distribution",
  version: 1,
  title: "Latency is a distribution",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 1 of 13. The average hides the orders that lost, so you design and measure for the tail: percentiles, a budget for each stage, and a clock that starts when the work was due. Facts are from the sources named.",
      "Welcome to session one of thirteen on Java for low-latency trading. This session is about latency as a distribution, not a single number. First the principle: why the average hides the orders that lost. Then the rules: percentiles, a budget for each stage, and measuring from when the work was due. Then three cases, one of them a load test that paused with the system. Five questions close the session.",
    ),

    principle(
      "The average hides the losers",
      `<p>A mean blends the orders that won with the orders that lost.</p>` +
        env(
          "example",
          "Suppose 999 orders take 10 µs and one takes 2,000 µs: 200 times longer.",
          { number: 1 },
        ) +
        `<p>The mean is 12 µs. No order took 12 µs.</p>`,
      "Latency is not one number. It is a distribution, and the average is the part of it that tells you least. Suppose nine hundred ninety nine orders take ten microseconds, and one takes two thousand. The mean is twelve microseconds, which looks healthy. Yet no order took twelve: nine hundred ninety nine took ten, and one took two hundred times longer. A mean blends the orders that won with the orders that lost, and the twelve it reports is the time of no order at all. If you watch only the mean, you cannot see the order that lost.",
    ),
    principle(
      "The tail is the cost",
      `<p>In trading the slow order is the one that loses: the price moved, or the fill went elsewhere. Our view.</p>` +
        `<p>${hl("The average hides the orders that lost. The slow tail is the cost, so design and measure for the tail.")}</p>` +
        `<p class="small">Row charged, made up: 20 µs wire to wire at the 99.9th percentile.</p>`,
      "In trading the slow order is the one that loses. By the time it arrives, the price has moved, or the fill went to someone else. That is our view. So here is the principle. The average hides the orders that lost, and the slow tail is the cost, so you design and measure for the tail. Our course has one budget for the whole path: twenty microseconds, wire to wire, at the ninety ninth point nine percentile. Its numbers are made up. This session charges the last row.",
    ),

    rule(
      "Percentiles, not means",
      `<p>A percentile is the value that a share of the samples stay at or under.</p>` +
        `<p><b>p50</b>: the typical order.</p>` +
        `<p><b>p99.9</b>: 999 orders in 1,000 are at or under it.</p>` +
        `<p><b>Worst</b>: report it too. The p99.9 says nothing of the last order in 1,000.</p>` +
        `<p>Our guidance: p50, p99, p99.9 and the worst. Never the mean alone.</p>`,
      "The first rule: report percentiles, not means. A percentile is the value that a given share of the samples stay at or under. The fiftieth percentile is the typical order. The ninety ninth point nine percentile is the value that nine hundred ninety nine orders in a thousand are at or under. Report the worst as well, because the ninety ninth point nine says nothing about the last order in a thousand. Our guidance: report the median, the ninety ninth, the ninety ninth point nine, and the worst. Never the mean alone.",
    ),
    rule(
      "A budget for each stage",
      `<p>Split the 20 µs over the path:</p>` +
        `<p class="small">Network in 2 · Decode 1 · Book 2 · Strategy 5 · Hop 1 · Risk 3 · Out 3 · Headroom 3</p>` +
        `<p>But percentiles do not add. Suppose two stages are each slow for one order in 1,000, on different orders. Each is clean at p99.9. The path is not. Measure it whole.</p>`,
      "The second rule: give each stage of the path its own budget. Our made up budget splits the twenty microseconds. Two for the network in, one to decode, two for the book, five for the strategy, one for the hop, three for risk checks, three to encode and send, and three of headroom for the tail. Each team owns a stage. But percentiles do not add. Suppose two stages are each slow for one order in a thousand, on different orders. Each looks clean at the ninety ninth point nine. The path does not. So measure the whole path too.",
    ),
    rule(
      "Where the clock starts",
      `<p>A test sends a request, waits for the reply, then sends the next.</p>` +
        `<p>If the system stalls, the test waits too: it records one slow reply, and nothing else for the whole stall.</p>` +
        env(
          "note",
          `“the load generator coordinating with the server to avoid measurement during high latency periods”<br>${SOURCE_WRK2}`,
        ) +
        `<p>This is ${hl("coordinated omission")}.</p>`,
      "The third rule is about where the clock starts. A simple test sends a request, waits for the reply, and then sends the next. When the system stalls, the test stalls with it. It sends nothing while the system is slow, so it records the one slow reply, and nothing else about that time. The wrk2 readme describes the load generator coordinating with the server to avoid measurement during high latency periods. This is called coordinated omission, and the readme says it is extremely common. Our guidance: for every tool, ask how it starts its clock.",
    ),
    rule(
      "Start at the due time",
      `<p>Measure from when the work was due, not when it was sent.</p>` +
        code(javaSnippet(LATENCIES, "latencies")) +
        `<p>Pass the due times.</p>`,
      "Here is one correction, the one wrk2 uses. For each reply, subtract the start time from the time it was done. The only choice is which start time you pass. Pass the times at which each request was due, taken from your plan, and a stall counts against every request it delayed. Pass the times at which each was actually sent, and the stall shrinks to one slow reply: the requests it delayed look fine. The wrk2 load generator measures from the time a request should have gone out, for the same reason.",
    ),
    rule(
      "The histogram",
      code(javaSnippet(HISTOGRAM, "percentile")) +
        `<p>A model: one counter per microsecond. p99.9 of 1,000 samples is rank 999: add counts up until you reach it.</p>`,
      "The last rule: record into a histogram built for the job. This is a model of the idea, not a library: one counter for each microsecond, in an array that never grows. Recording a sample is one increment, so it allocates nothing and does the same small amount of work every time. To read a percentile, work out its rank, then add up the counts from the smallest value until the total reaches the rank. HdrHistogram, a real library, keeps a fixed memory footprint and does not allocate when it records.",
    ),

    example(
      "Average 20, worst 2,000",
      table(
        1,
        "Suppose 1,000 orders, wire to wire.",
        ["Measure", "Time"],
        [
          ["Mean", "about 20 µs"],
          ["p50", "16 µs"],
          ["p99", "100 µs"],
          ["p99.9", "1,000 µs"],
          ["Worst", "2,000 µs"],
        ],
      ) +
        `<p>The budget is 20 µs at p99.9. The mean says yes. The path is 50 times over.</p>`,
      "Our first case is a made up day of a thousand orders. The mean is about twenty microseconds, the same number as the budget, so a dashboard that shows the mean is green. But the median is sixteen. The ninety ninth percentile is a hundred. The ninety ninth point nine is a thousand microseconds, and the worst order took two thousand. The budget is twenty microseconds at the ninety ninth point nine, so this path is fifty times over, while its average looks fine.",
    ),
    example(
      "A load test that paused too",
      `<p>HdrHistogram's README, a hypothetical test: a sample every 10 ms. It answers in 1 ms for 100 seconds, then pauses for 100 seconds: one sample.</p>` +
        `<p><b>Raw</b>: about 99.99 percent at 1 ms or below. <b>Corrected</b>, filling in missed samples: about 50 percent.</p>` +
        `<p>A real wrk2 run, Apache paused by hand for 1.4 s: the true p99 was 200 times the uncorrected.</p>${SOURCE_HDR}`,
      "Gil Tene gave the talk How NOT to Measure Latency. In the readme of his HdrHistogram, a hypothetical test samples every ten milliseconds. The system answers in one millisecond for a hundred seconds, then pauses for a hundred seconds, and the test records one sample. Raw, about ninety nine point nine nine percent of results are at one millisecond or below. Corrected, by filling in the missed samples, only about half. In a real wrk2 run, with the web server paused by hand for one point four seconds, the true ninety ninth percentile was two hundred times the uncorrected one.",
    ),
    example(
      "One stall, measured two ways",
      table(
        2,
        "Suppose 100 ticks, one every 100 µs, each answered in 20 µs. Tick 3 meets a 1,000 µs stall.",
        ["Clock starts", "Result"],
        [
          ["At send", "p99 20 µs; 1 slow tick"],
          ["When due", "p99 940 µs; 13 slow ticks"],
        ],
      ) +
        `<p>The sender waited, so ticks 4 to 15 went out late. From the send time, only tick 3 looks slow.</p>`,
      "Here is the same effect with our own made up numbers. A hundred ticks, one every hundred microseconds, each answered in twenty. Tick three meets a stall of a thousand microseconds. The sender waits for the reply, so ticks four to fifteen all go out late. Measured from the send time, the ninety ninth percentile is twenty microseconds and one tick was slow. Measured from when each tick was due, the ninety ninth percentile is nine hundred forty, and thirteen ticks were slow. Same run, same stall.",
    ),

    questionSlide({
      id: "jl1-read-the-chart",
      heading: "Read the chart",
      stem: "A day's report: mean 12 µs, p50 9, p99 40, p99.9 900, worst 3,000. The budget is 20 µs at p99.9. Does it hold?",
      options: [
        "Yes: the mean is 12",
        "Yes: the median is 9",
        "No: p99.9 is 900",
        "No: only the worst is over",
      ],
      answer: 2,
      why: "The budget is set at p99.9, and the report gives 900 µs there: 45 times over. The mean and the median are blind to the tail. The p99 of 40 is already over 20 too, so the worst is not the only number out.",
      say: "A day's report: mean 12 microseconds, median 9, ninety ninth percentile 40, ninety ninth point nine percentile 900, worst 3,000. The budget is 20 microseconds at the ninety ninth point nine percentile. Does it hold? Tap the answer you think is right.",
      teaches: heading("Rules", "Percentiles, not means"),
    }),
    questionSlide({
      id: "jl1-stages-clean",
      heading: "Stages clean, path not",
      stem: "Every stage meets its budget at p99.9. The stage budgets add to 20 µs. Can the whole path still miss 20 µs at p99.9?",
      options: [
        "No: the stages add up to 20",
        "Yes: tails hit other orders",
        "No: p99.9 cannot be exceeded",
        "Only if a stage is mismeasured",
      ],
      answer: 1,
      why: "Percentiles do not add. If stage A is slow for one order in 1,000 and stage B for a different one, each is clean at p99.9, but two orders in 1,000 are slow on the path. So measure the whole path as well as each stage.",
      say: "Every stage meets its budget at the ninety ninth point nine percentile. The stage budgets add to twenty microseconds. Can the whole path still miss twenty microseconds at the ninety ninth point nine percentile? Tap the answer you think is right.",
      teaches: heading("Rules", "A budget for each stage"),
    }),
    questionSlide({
      id: "jl1-load-test",
      heading: "A test that waits",
      stem: "A load test sends a request, waits for the reply, then sends the next. The system freezes for a second. What does it record?",
      options: [
        "One slow sample",
        "A second of slow samples",
        "Nothing: the test crashes",
        "The freeze in every percentile",
      ],
      answer: 0,
      why: "The test waits, so it sends nothing during the freeze. It records the one request that was in flight, and the requests that should have been sent in that second are never measured. That is coordinated omission.",
      say: "A load test sends a request, waits for the reply, then sends the next. The system freezes for a second. What does it record? Tap the answer you think is right.",
      teaches: heading("Rules", "Where the clock starts"),
    }),
    questionSlide({
      id: "jl1-late-send",
      heading: "Tick 4",
      stem: "Tick 4 was due at 400 µs. It was sent at 1,320 µs, after a stall, and its reply came at 1,340 µs. What latency do you record?",
      options: ["1,340 µs", "20 µs", "1,320 µs", "940 µs"],
      answer: 3,
      why: "Measure from when the work was due: 1,340 minus 400 is 940 µs. The 20 µs is the time since it was sent, which hides the stall. The other two are not durations of this tick.",
      say: "Tick four was due at four hundred microseconds. It was sent at one thousand three hundred twenty microseconds, after a stall, and its reply came at one thousand three hundred forty. What latency do you record? Tap the answer you think is right.",
      teaches: heading("Rules", "Start at the due time"),
    }),
    questionSlide({
      id: "jl1-read-the-counts",
      heading: "Read the counts",
      stem: "A histogram holds 1,000 samples: 600 at 1 µs, 300 at 2, 90 at 5, 9 at 50 and one at 900. What is p99.9?",
      options: ["900 µs", "5 µs", "50 µs", "2 µs"],
      answer: 2,
      why: "p99.9 of 1,000 samples is rank 999. The running counts are 600, 900, 990 and 999, so the 999th sample is at 50 µs. The 900 µs is only the worst, and 5 µs is p99.",
      say: "A histogram holds 1,000 samples: 600 at one microsecond, 300 at two, 90 at five, 9 at fifty, and one at nine hundred. What is the ninety ninth point nine percentile? Tap the answer you think is right.",
      teaches: heading("Rules", "The histogram"),
    }),
  ],
};

export default deck;
