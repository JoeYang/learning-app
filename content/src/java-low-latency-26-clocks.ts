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
 * Session 26 of the Java for low-latency trading course: clocks. Principle: one clock says how
 * long, another says when, and two machines have two of each. Rules: which clock for which
 * question, subtract before you compare, what a stamp costs, one stamp for each pass of the loop,
 * two machines, and what the European rule asks since March 2026. Cases: a delay below zero, and a
 * wall clock that was set back. Session 12 kept the clock out of the logic, and session 1 measured
 * latency; this one is about the clocks themselves. Every fact is in
 * `java-low-latency/sources-26-27.md`; the Java, a model, is in `java/lowlatency/clocks`.
 */

const DEADLINE = "lowlatency/clocks/Deadline.java";
const STEADY = "lowlatency/clocks/SteadyWall.java";

const SRC_RUN = `<span class="small">Measured on Java 25, one machine</span>`;
const SRC_DOC = `<span class="small">Java 25 documentation</span>`;
const SRC_EU = `<span class="small">Delegated Regulation (EU) 2025/1155, Annex IV</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  which: "Which clock for which question",
  subtract: "Subtract, then compare",
  cost: "What a stamp costs",
  pass: "One stamp for each pass",
  two: "Two machines, two clocks",
  law: "What the rule asks",
  negative: "A delay below zero",
  back: "The clock was set back",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-26-clocks",
  version: 1,
  title: "Two clocks, two questions",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 26. One clock says how long, another says when. Mix them up, and a latency comes out negative, or a timeout waits for an hour. What a timestamp costs, what it means on another machine, and what the European rule asks. Facts are from the sources named.",
      "Welcome to session twenty six: two clocks, two questions. Every latency figure in this course was the difference of two timestamps. Java gives you two clocks, and they answer different questions. Mix them up, and a latency comes out below zero, or a timeout waits for an hour. We look at what a timestamp costs, what it means on another machine, and what the European rule on clocks has asked for since March. Two cases follow, then five questions.",
    ),

    principle(
      "How long, or when?",
      `<p>How long did the order take? And when was it sent? These are two questions, and one clock cannot answer both.</p>` +
        `<p>The clock on the wall must agree with the rest of the world. So it is corrected, and a correction can be a jump, forwards or back.</p>` +
        `<p>A clock for durations must never jump. So it cannot tell you the time of day.</p>`,
      "How long did the order take? And when was it sent? One clock cannot answer both. The clock on the wall must agree with the rest of the world. Computers keep poor time, so it is corrected all day long, usually by a little. But sometimes the correction is a jump, forwards or back. A clock for durations must never jump. It only counts on, from some starting point that means nothing to anybody else. So it can tell you how long, and never what time it is.",
    ),
    principle(
      "One for each question",
      `<p>${hl("Use one clock for how long, and the other for when. And never compare the clocks of two machines without saying how far apart they may be.")}</p>` +
        `<p>The second half is the harder one. A delay between you and the exchange has two machines in it, and four clocks.</p>` +
        `<p>This session charges no row of the budget. But a stamp on every step is not free either: rule three.</p>`,
      "So here is the principle. Use one clock for how long, and the other for when. And never compare the clocks of two machines without saying how far apart they may be. The first half is easy, once you know it. The second half is harder. A delay between you and the exchange has two machines in it, so it has the error of two clocks in it as well. This session charges no row of our budget. But a timestamp is not free, and a path with a stamp after every step pays for all of them. Rule three has the price.",
    ),

    rule(
      T.which,
      table(
        1,
        "Three calls, two clocks.",
        ["Call", "Answers", "Can jump"],
        [
          ["nanoTime", "how long", "no"],
          ["Instant.now", "when", "yes"],
          ["currentTimeMillis", "when", "yes"],
        ],
      ) +
        `<p>nanoTime “is not related to any other notion of system or wall-clock time”. ${SRC_DOC}</p>` +
        `<p>Use it for latency, timeouts and heartbeats, inside one JVM. Never log it as the only time, and never send it.</p>`,
      "Rule one: know which clock answers which question. The method nanoTime counts nanoseconds from some fixed point. On Linux that point is the moment when the machine started. It cannot be set, and it never goes back. So use it for everything that asks how long: latency, timeouts, limits on a rate, heartbeats. But the number means nothing outside this JVM. Two JVMs on one Linux machine happen to agree, but nobody promises it. So do not send it to anybody, and do not write it into a log as the only time. The method Instant dot now, and its old sister currentTimeMillis, read the clock on the wall. Use them when a person, a report or another system needs to know when. That clock can jump. So never subtract two of its values to find out how long something took.",
    ),
    rule(
      T.subtract,
      code(javaSnippet(DEADLINE, "passed")) +
        `<p>The value of nanoTime may be negative, and it may wrap round from the largest long to the smallest.</p>` +
        `<p>The difference of two values is right even then. A direct comparison with start plus limit is not.</p>`,
      "Rule two: subtract, then compare. The starting point of nanoTime may lie in the future, the documentation says, so its values may be negative. And since it is a counter in a long, it may wrap round, from the largest number to the smallest. A subtraction gives the right answer even then, because it wraps in the same way. So subtract the start, and compare the difference with the limit, as this code does. The other way looks just as good: ask whether now is at least start plus limit. It works on every machine you will test on. But if the start is close to the largest long, start plus limit is a large negative number, and the deadline has passed before it began.",
    ),
    rule(
      T.cost,
      table(
        2,
        "One call, in ns.",
        ["Call", "Time", "Garbage"],
        [
          ["nanoTime", "11 to 14", "0"],
          ["currentTimeMillis", "12 to 15", "0"],
          ["Instant.now, kept", "19 to 23", "24 bytes"],
        ],
      ) +
        `<p>${SRC_RUN}. Compact headers, the default from Java 27, leave it at 24.</p>` +
        `<p>At 100,000 orders a second, 100 orders share each value of currentTimeMillis. It cannot put them in order.</p>`,
      "Rule three: know what a stamp costs. On our machine, a call of nanoTime took eleven to fourteen nanoseconds, and the others not much more. No call into the kernel is needed, as long as Linux can use the counter inside the processor. Some machines fall back to a slower source, and then every timestamp gets slower at once, with no change in your code. Linux tells you the source in a small file, named current clocksource. Instant dot now also makes an object, if you keep it. For a log or a message, store one long: the nanoseconds since nineteen seventy fit until the year twenty two sixty two. And currentTimeMillis is too coarse for our trade. At a hundred thousand orders a second, a hundred of them share each value. To put events in order, use a sequence number, and not a time.",
    ),
    rule(
      T.pass,
      `<p>A path with a stamp at every step spends its time on stamps. Ten of them cost over 100 ns on our machine.</p>` +
        `<p>So let the event loop read the clock once, at the top of each pass, and give that time to every message of the pass.</p>` +
        `<p>The price: a time can be old by one pass. That is fine for a timeout. For the latency of one message, stamp it on the way in and on the way out.</p>`,
      "Rule four: one stamp for each pass. If every step on the path takes its own timestamp, the path spends its time on timestamps. Ten of them cost over a hundred nanoseconds on our machine. Most users of the time do not need it so exactly. A timeout of a second does not care about a microsecond. So let the event loop read the clock once, at the top of each pass, keep the value in a field, and give it to every message of that pass. The price is that a time may be old by the length of one pass, so keep the passes short. For the latency of a message, you still need two real stamps: one when it arrives, and one when the order leaves. And none of these times may reach a decision: session twelve.",
    ),
    rule(
      T.two,
      `<p>Take the exchange's stamp from your own, and you get the delay, plus however far your clock is ahead of theirs.</p>` +
        table(
          3,
          "What you may subtract.",
          ["Stamps from", "The difference is"],
          [
            ["nanoTime, one JVM", "a duration"],
            ["two machines", "a duration, and an error"],
          ],
        ) +
        `<p>So give the error with the number: 20 µs, give or take 5. Or send a message there and back, and time both ends on your own clock.</p>`,
      "Rule five: two machines have two clocks. A market data message carries the time of the exchange. You note the time when it arrives. Take one from the other, and you get the delay, plus however far your clock is ahead of theirs. You cannot tell the two apart from the number alone. So always give the error with it: twenty microseconds, give or take five. The five should be measured all day, since it moves. There is a way around it. Send a message there and back, and time both ends on your own clock. If the other side says how long it held the message, take that off. The sum of the two ways is then right, however wrong their clock is. How much of it was each way, you still do not know.",
    ),
    rule(
      T.law,
      `<p>For members of an EU venue who use a high-frequency technique, on the clocks that stamp reportable events, since 2 March 2026. ${SRC_EU}</p>` +
        table(
          4,
          "Other rules apply elsewhere. Look yours up.",
          ["The clock must", "Limit"],
          [
            ["stay near UTC", "within 100 µs"],
            ["write steps of", "0.1 µs, or finer"],
          ],
        ) +
        `<p>Until then, steps of 1 µs were enough.</p>` +
        `<p>Nine digits are not accuracy: how near the clock is to UTC is the work of the host.</p>`,
      "Rule six: know what the rule asks. If you are a member of a venue in the European Union, and you use what the law calls a high frequency trading technique, it sets limits for the clocks that stamp your reportable events. Ask your compliance team whether you are in that group. The clock must stay within a hundred microseconds of universal time. That did not change. And since the second of March twenty twenty six, the timestamp must have steps of a tenth of a microsecond, or finer. That is ten times finer than before, so look at old code and old log formats. The steps are yours: use Instant dot now, or a long of nanoseconds. The nearness is the host's. A clock can print nine digits, and still be a millisecond wrong.",
    ),

    example(
      T.negative,
      env(
        "example",
        "Suppose the true delay from the exchange is 20 µs, and your clock is 70 µs behind theirs. You measure minus 50 µs.",
        { number: 1 },
      ) +
        `<p>Nobody believes minus 50, so it gets fixed. But with a clock 70 µs ahead you would measure 90, and 90 looks real.</p>` +
        `<p>So a negative delay is good luck: it tells you that the clocks are apart. Watch the difference between them, and not only the delays.</p>`,
      "First case: a delay below zero. Suppose the true delay from the exchange to you is twenty microseconds, and your clock is seventy behind theirs. You subtract, and get minus fifty. Nobody believes that a message arrived before it was sent, so somebody looks into it, and fixes the clock. But now suppose that your clock is seventy microseconds ahead instead. You measure ninety. That number looks real, and a team spends a month on the network. So a negative delay is good luck. It is the one case where the error shows itself. Do not throw such values away. Count them. And watch the distance between the two clocks all day, next to the delays, so that a jump in one can be held against the other.",
    ),
    example(
      T.back,
      code(javaSnippet(STEADY, "now")) +
        `<p>Suppose the wall clock is an hour fast, and at 10:00 it is set back. A timeout of one second, built on it, now lasts an hour.</p>` +
        `<p>This clock reads the wall once, and then adds what nanoTime counts. It does not jump. But it stays an hour wrong until you read the wall again.</p>`,
      "Second case: the clock was set back. Suppose a host starts with its clock an hour fast. At ten, somebody notices, and sets it back. Every duration that was running on the wall clock is now wrong by an hour. A timeout of one second waits for an hour and a second, so a dead connection looks alive all that time. With nanoTime, nothing would have happened. Sometimes you want a time of day that does not jump with the host. This code reads the wall clock once, and after that it adds what nanoTime has counted. But now it is an hour wrong, and the system clock is right. Reading the wall again is a jump too. So take a small difference in small steps, let a person decide about a large one, and never take a duration from this clock.",
    ),

    questionSlide({
      id: "jl26-hung-session",
      heading: "A session that hangs",
      stem: "A heartbeat timeout of one second is built on currentTimeMillis. One morning a dead session stays open for an hour. The likeliest cause?",
      options: [
        "The thread was not scheduled for an hour",
        "The timeout was too short",
        "The wall clock was set back an hour",
        "nanoTime wrapped round",
      ],
      answer: 2,
      why: "The wall clock can be set, and then a duration taken from it is wrong by the size of the step. nanoTime cannot be set. It belongs to timeouts and heartbeats, and it is not used here at all.",
      say: "A heartbeat timeout of one second is built on currentTimeMillis. One morning a dead session stays open for an hour. What is the likeliest cause? Tap the answer you think is right.",
      teaches: heading("Cases", T.back),
    }),
    questionSlide({
      id: "jl26-ninety",
      heading: "Ninety microseconds",
      stem: "Your stamp minus the exchange's gives 90 µs. Your clock may be off by up to 70 µs. What do you know about the delay?",
      options: [
        "It is 90 µs",
        "It is between 20 and 160 µs",
        "It is at least 90 µs",
        "Nothing at all, not even its size",
      ],
      answer: 1,
      why: "The difference is the delay plus the distance between the clocks. That can be 70 either way, so the delay is 90, give or take 70. Give the error with the number, or time a message there and back on one clock.",
      say: "Your stamp minus the exchange's gives ninety microseconds. Your clock may be off by up to seventy. What do you know about the delay? Tap the answer you think is right.",
      teaches: heading("Rules", T.two),
    }),
    questionSlide({
      id: "jl26-same-millisecond",
      heading: "Which came first?",
      stem: "Two orders in the log have the same time from currentTimeMillis. You must show which one came first. What should the log have had?",
      options: [
        "A sequence number",
        "The value of nanoTime",
        "The thread",
        "A time with nine digits",
      ],
      answer: 0,
      why: "A hundred orders can share a millisecond. More digits make a tie rarer, and not impossible, and a clock on the wall can go back. Two threads can read the same nanoTime, and after a restart it may start from another point. A number given by the one writer of the log says which came first.",
      say: "Two orders in the log have the same time from currentTimeMillis. You must show which one came first. What should the log have had? Tap the answer you think is right.",
      teaches: heading("Rules", T.cost),
    }),
    questionSlide({
      id: "jl26-too-many-stamps",
      heading: "Too many stamps",
      stem: "A loop handles many messages a pass, and calls nanoTime for each, to check a one-second timeout. What is the cheapest change that is still right?",
      options: [
        "Use currentTimeMillis for the timeouts",
        "Check only every tenth message",
        "Move the timeouts to another thread",
        "Read the clock once for each pass",
      ],
      answer: 3,
      why: "One time for the whole pass is old by one pass at most, and a timeout of a second does not notice. The wall clock costs as much and can jump. Every tenth message checks nothing when messages stop, and that is when a timeout matters. Another thread would have to share state with this one.",
      say: "A loop handles many messages in each pass, and checks a one second timeout for each, with its own call of nanoTime. What is the cheapest change that is still right? Tap the answer you think is right.",
      teaches: heading("Rules", T.pass),
    }),
    questionSlide({
      id: "jl26-nine-digits",
      heading: "Nine digits",
      stem: "Your high-frequency orders carry stamps with nine digits. A check finds the clock 400 µs away from UTC. Do you meet the EU limits?",
      options: [
        "Yes: the steps are fine",
        "No: it must be within 100 µs",
        "Yes: the limit is one millisecond",
        "No: nine digits are more than the law allows",
      ],
      answer: 1,
      why: "The rule asks for two things: steps of 0.1 µs or finer, and a clock within 100 µs of UTC. The digits meet the first. The second is the work of the host that keeps the clock in step.",
      say: "Your high frequency orders carry stamps with nine digits. A check finds the clock four hundred microseconds away from universal time. Do you meet the European limits? Tap the answer you think is right.",
      teaches: heading("Rules", T.law),
    }),
  ],
};

export default deck;
