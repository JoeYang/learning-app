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
 * Session 27 of the Java for low-latency trading course: from an alert to its cause. Principle:
 * first ask what stopped the thread, and then what ran. Rules: switch the logs on before you need
 * them, match each late message with the stops of the JVM, then ask who allocates, what a profile
 * can and cannot explain, how a profiler blames the wrong method, and what a diagnostic command
 * costs the process. Cases: one alert, followed to a fix, and a recording on a ticket. Session 10
 * listed the pauses, and session 13 proved a change; this one is about the day when something is
 * slow and nobody knows why. Every fact is in `java-low-latency/sources-26-27.md`; the Java, a
 * model, is in `java/lowlatency/finding`.
 */

const STOPS = "lowlatency/finding/Stops.java";

const SRC_RUN = `<span class="small">Measured on Java 25</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  before: "On before you need it",
  match: "Match the slow with the stopped",
  who: "Then ask who allocates",
  median: "A profile explains the median",
  blame: "The wrong method gets the blame",
  price: "Looking has a price",
  alert: "One alert, to the end",
  ticket: "The recording on the ticket",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-27-finding-the-cause",
  version: 1,
  title: "From alert to cause",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 27. An order took three milliseconds, and nobody knows why. Which log to open first, how to match a slow message with a stop of the JVM, what a profile can and cannot tell, and what the tools themselves do to a live process. Facts are from the sources named.",
      "Welcome to session twenty seven, the last one: from alert to cause. The course has shown you many things that can make an order late. This session is for the day when an order is late, and you do not know which of them it was. We show which log to open first, what a profile can tell you and what it cannot, and what the tools do to the process that they look at. Two cases follow, then five questions.",
    ),

    principle(
      "The alert knows how much, not why",
      env(
        "example",
        "Suppose an alert says: the slowest order of the last minute took 3 ms. The median is fine. One person blames the network, one the collector, and one opens a profiler.",
        { number: 1 },
      ) +
        `<p>An order is late for one of two reasons. The thread ran, and there was too much to do. Or it did not run at all.</p>` +
        `<p>The two leave different traces. So find out which it was, before anybody changes anything.</p>`,
      "Suppose an alert comes in. The slowest order of the last minute took three milliseconds. The median is fine. One person blames the network. One blames the collector. A third opens a profiler, because that is the tool they know. Nobody knows anything yet. An order is late for one of two reasons. Either the thread ran, and there was too much to do, for this order or for the ones in front of it. Or the thread did not run at all: something had stopped it. Those two leave quite different traces, and they need different tools. So find out which of the two it was, before anybody changes anything.",
    ),
    principle(
      "What stopped, then what ran",
      `<p>${hl("First ask what stopped the thread. Then ask what ran.")}</p>` +
        `<p>A stop is written down, with its time and its name. So the first question can be answered in minutes, from a log.</p>` +
        `<p>This session charges no row of the budget. It is for the day when a row was broken.</p>`,
      "So here is the principle. First ask what stopped the thread. Then ask what ran. The order matters, because the first question is cheap. When the JVM stops all threads, it writes that down, with the time, the name and the length. So a log answers the question in minutes, as long as it was switched on. The second question needs samples, and judgement, and it is easy to get a convincing wrong answer. This session charges no row of our budget. It is for the day when a row was broken.",
    ),

    rule(
      T.before,
      `<p>The past cannot be recorded. Our guidance: start every process with both of these on.</p>` +
        table(
          1,
          "Two flags, from the first day.",
          ["Flag", "Gives you"],
          [
            ["Xlog: gc, safepoint", "each stop, timed"],
            ["StartFlightRecording", "who allocates, what runs"],
          ],
        ) +
        `<p>Flat out, a recording took 2 to 5% of the work of a handler that allocates, and raised its p99.9 by a third. Without garbage: no difference. ${SRC_RUN}</p>`,
      "Rule one: have it on before you need it. The alert is about two minutes ago, and you cannot record the past. So start every process with two things on, from the first day. The first is the log of the collector and of safepoints. It has a line for each time that the JVM stopped all threads: when, why, and for how long. The second is the flight recorder, which keeps samples of what allocates and what runs, in a file of limited size. It is not free. As long as our handler allocated, it lost a few percent of its work, flat out, and its slowest one in a thousand took a third longer. The handler that made no garbage lost nothing that we could see. So measure it on yours. And write the log to a fast place, since a blocked log can stop you as well: session ten.",
    ),
    rule(
      T.match,
      code(javaSnippet(STOPS, "cause")) +
        `<p>Keep two times: when the queue was last empty, and when the message was done. The log can carry nanoTime: flag <b>tn</b>.</p>` +
        `<p>Then compare the lengths. A stop of 1 ms does not explain a delay of 10.</p>`,
      "Rule two: match the slow with the stopped. For each message over your limit, keep two values of nanoTime. When it was done. And when the queue was last empty, because a message can arrive after a stop, and still be late because of it: it waits behind all the others. The log of the JVM can use the same clock. Add the letters t n to its flag, beside the time of day. Then this method can ask for every slow message: which was the longest stop in between? And compare the lengths: a stop of one millisecond does not explain a delay of ten. In three of our seven runs, every late message met a collection. In the worst run, a third did not. Then look at what the JVM does not see. In that run, our thread had waited fourteen milliseconds for a core, and in the others three to five. Linux counts that for each thread, in a file named schedstat.",
    ),
    rule(
      T.who,
      `<p>The stops were collections, so ask who makes the garbage. The recorder's view by method:</p>` +
        table(
          2,
          "Share of the bytes.",
          ["Allocated in", "Share"],
          [
            ["Formatter.parse", "24%"],
            ["FormatSpecifier.print", "16%"],
            ["Arrays.copyOfRange", "14%"],
          ],
        ) +
        `<p>${SRC_RUN}. None of it is your code. So read the stacks downwards, to the first line that is yours.</p>`,
      "Rule three: then ask who allocates. Our stops were collections, and a collection runs because somebody makes garbage. The flight recorder samples allocations. Every line at the top of its view belongs to Java itself: a formatter, a copy of an array. Nobody on your team wrote that, but somebody called it. So read each stack downwards, until you reach the first line that is yours. Nearly all of our bytes came from one line, the call that formats an audit text: its pieces, and the boxes for its arguments. Sessions fifteen and nineteen say what to do about it.",
    ),
    rule(
      T.median,
      `<p>A profiler of running code takes samples of a thread that runs. A thread that is stopped runs nothing, so it leaves no sample.</p>` +
        `<p>So a profile tells you why the usual message takes as long as it does. It says little about the slowest one.</p>` +
        `<p>For the slowest, you need times: when it was due, when it was done, and what else happened in between.</p>`,
      "Rule four: a profile explains the median, not the outlier. A profiler of running code asks, many times a second, what a running thread is doing. A thread that has been stopped is doing nothing, so it gives no sample. So a profile tells you where the usual message spends its time. But if you read it to explain the slowest message, you will fix something that is not broken. The profile of our handler spoke of formatting, and of a map. It did not say one word about collections. For the slowest message you need times. And take them from when the message was due, as in session one, and not from when the handler got to it.",
    ),
    rule(
      T.blame,
      table(
        3,
        "One loop calls one small method, mix, that does most of the work.",
        ["Sampler", "loop", "mix"],
        [
          ["Stack dumps", "100%", "0%"],
          ["Recorder", "100%", "0%"],
          ["Recorder, with a flag", "28%", "72%"],
        ],
      ) +
        `<p>${SRC_RUN}. The flag is named DebugNonSafepoints, and it needs UnlockDiagnosticVMOptions.</p>` +
        `<p>On our handler it moved half the blame: formatting fell from 66% to 32%, and the map lookup rose from 1% to 37%.</p>`,
      "Rule five: the wrong method can get the blame. Session thirteen said that a sampler may see a thread only where it can stop. The flight recorder corrects for that, and it can still go wrong. We wrote a loop that calls one small method, named mix, and most of the work is inside mix. Dumping the stack blamed the loop, and so did the recorder. Only with an extra flag did it find mix. The compiler had copied the small method into the loop. And by default, it notes which method a piece of code came from only at the places where a thread can stop. It happened to our handler too. Formatting fell from two thirds of the time to one third, and the map lookup took as much again. So if a small method is missing from a profile, doubt the profile first.",
    ),
    rule(
      T.price,
      table(
        4,
        "All threads stopped, beside 16 million live objects.",
        ["Command", "Stop, ms"],
        [
          ["GC.heap_info", "none"],
          ["JFR.start, JFR.dump", "&lt; 0.5"],
          ["Thread.print", "1 to 2"],
          ["GC.class_histogram", "66 to 73"],
          ["GC.heap_dump", "about 150"],
        ],
      ) +
        `<p>${SRC_RUN}, 2 GB heap, 20 cores. More objects or threads take longer.</p>` +
        `<p>Try a command on a test system of the same size first.</p>`,
      "Rule six: looking has a price. The JVM answers questions while it runs, with a command named j c m d. Some answers are free, and some stop every thread. We asked next to sixteen million live objects. A summary of the heap: no stop at all. Starting and saving a recording: a fraction of a millisecond. Printing all stacks: one or two milliseconds, and more with more threads. Counting the objects of each class: around seventy, because it runs a whole collection first, and then walks the heap. Writing the heap to a file: about a hundred and fifty. On a much larger heap, those last two can take seconds. So the person who looks into a slow order can easily make a slower one.",
    ),

    example(
      T.alert,
      table(
        5,
        "20 million fills in 10 seconds, timed from when each was due. Seven runs.",
        ["", "Before", "After"],
        [
          ["Garbage, bytes", "952 or 976", "0"],
          ["Collections", "30", "0"],
          ["Median, µs", "0.32 to 0.36", "0.21"],
          ["Over 1 ms", "95,000 to 250,000", "none"],
          ["Slowest, ms", "2.4 to 7.8", "0.5"],
        ],
      ) +
        `<p>${SRC_RUN}</p>` +
        `<p>One change: digits into a buffer that is used again (session 19). A faster map as well gained nothing.</p>`,
      "First case: one alert, followed to the end. Our handler gets two million fills a second. It finds the order in a map, changes it, and writes an audit line. In each run, around a hundred thousand fills or more were late by over a millisecond. Step one, the log of stops. Thirty collections, most of them between one and two milliseconds. One short stop makes thousands late: all that was due while the thread stood still. Step two, who allocates? Nearly a thousand bytes for each fill, from one line that formats the audit text. Step three, one change: write the digits into a buffer that is used again. Step four, the same test. No garbage, no collection, and not one fill over a millisecond. The profile had blamed the map as well, so we also tried a faster map. It gained nothing. So change one thing, and measure, before you change the next.",
    ),
    example(
      T.ticket,
      `<p>Suppose you attach the recording to a ticket, so that the vendor can look.</p>` +
        `<p>Ours, of one small test, held 106 environment variables with their values, and 642 entries of other processes with their command lines. ${SRC_RUN}</p>` +
        `<p>Remove four kinds of event first, with jfr scrub: the environment, the system properties, your own command line, and other processes.</p>` +
        `<p>From Java 27, it hides values whose name looks secret, in your own process (JEP 536). Check it anyway.</p>`,
      "Second case: the recording on the ticket. The vendor asks for your recording, so you attach it to the ticket. Ours, from a small test program, held a hundred and six environment variables, with their values, and over six hundred entries about other processes, each with its command line. Tokens and passwords often live in exactly those places. The tool that comes with Java, j f r, has a command named scrub, which writes a copy without the events that you name. Name four kinds. The environment. The system properties. The command line of your own JVM. And the other processes. If you forget one, its secrets stay in the file. From Java twenty seven, the recorder hides values whose name looks like a secret, in your own process. Even then, look at what is left.",
    ),

    questionSlide({
      id: "jl27-which-first",
      heading: "What do you open first?",
      stem: "The median is 0.3 µs, and a few messages a second take 3 ms. Everything was switched on. What do you open first?",
      options: [
        "A profile of what the thread ran",
        "The source of the handler, and its last change",
        "The log of the JVM's stops",
        "The heap, object by object",
      ],
      answer: 2,
      why: "A few slow messages beside a good median look like a thread that was stopped. The log has the time, the name and the length of every stop, so it says yes or no in minutes. A stopped thread leaves no sample in a profile.",
      say: "The median is point three microseconds, and a few messages a second take three milliseconds. Everything was switched on. What do you open first? Tap the answer you think is right.",
      teaches: heading("Rules", T.match),
    }),
    questionSlide({
      id: "jl27-only-java-methods",
      heading: "Only Java's own methods",
      stem: "The view of allocations lists Formatter, Arrays and StringBuilder at the top, and none of your classes. What is the next step?",
      options: [
        "Follow the stacks down to your first line",
        "Report it to the makers of Java",
        "Give the young generation more memory, and wait",
        "Conclude that your code is clean",
      ],
      answer: 0,
      why: "Java's methods allocate because somebody calls them. The first line of your own code on each stack names the caller. More memory makes the collections rarer, and not shorter or gone.",
      say: "The view of allocations lists Formatter, Arrays and StringBuilder at the top, and none of your classes. What is the next step? Tap the answer you think is right.",
      teaches: heading("Rules", T.who),
    }),
    questionSlide({
      id: "jl27-missing-method",
      heading: "The missing method",
      stem: "A profile gives a loop 100%, and the small method that it calls 0%. You expected the method to be expensive. What do you do?",
      options: [
        "Rewrite the loop",
        "Delete the small method, since it is free",
        "Take many more samples with the same settings",
        "Turn on DebugNonSafepoints, and look again",
      ],
      answer: 3,
      why: "The compiler put the method inside the loop, and by default it notes which method a place came from only where a thread can stop. More samples of that kind give the same answer. With the flag, the work shows where it is done.",
      say: "A profile gives a loop a hundred percent, and the small method that it calls zero. You expected the method to be expensive. What do you do? Tap the answer you think is right.",
      teaches: heading("Rules", T.blame),
    }),
    questionSlide({
      id: "jl27-during-trading",
      heading: "During trading",
      stem: "The market is open, and the engine's memory grows. Someone wants to run GC.class_histogram on it, to see which class it is. What do you say?",
      options: [
        "Fine: it only reads",
        "Not now: it stops every thread while it counts",
        "Fine, if the heap is nearly empty",
        "Not now: it would need a restart of the engine",
      ],
      answer: 1,
      why: "The command runs a collection and then walks the heap, with all threads stopped: about 70 ms beside 16 million objects, and longer on a larger heap. GC.heap_info stops nothing, and shows whether the heap really grows. Count the classes on the standby, or after the close.",
      say: "The market is open, and the engine's memory grows. Someone wants to run the class histogram on it, to see which class it is. What do you say? Tap the answer you think is right.",
      teaches: heading("Rules", T.price),
    }),
    questionSlide({
      id: "jl27-the-last-one",
      heading: "The last slow one",
      stem: "After the fix, one message in a run still takes 2 ms. The log shows no stop at that time. What does that tell you?",
      options: [
        "The log is broken",
        "The JVM itself did not stop the threads then",
        "The collector ran, and did not write it down",
        "The fix made it worse",
      ],
      answer: 1,
      why: "Every stop that the JVM makes has a line, unless an asynchronous log dropped it. So look next at what the JVM does not see: the core, the CPU limit of a container, a page that was not there, code that was thrown away and compiled again (session 9), or a wait of your own.",
      say: "After the fix, one message in a run still takes two milliseconds. The log shows no stop at that time. What does that tell you? Tap the answer you think is right.",
      teaches: heading("Rules", T.match),
    }),
  ],
};

export default deck;
