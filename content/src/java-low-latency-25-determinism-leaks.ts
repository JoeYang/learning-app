import {
  env,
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
  principle,
  rule,
} from "./java-low-latency/common";

/**
 * Session 25 of the Java for low-latency trading course: the quiet ways in which a replay comes out
 * different. Principle: a decision may depend on the state and the event, and on nothing else.
 * Rules: the history of a map, hash codes that change, timers, ids and random numbers, doubles, and
 * what the host supplies. Cases: a standby that cancels the wrong order, and the nightly replay
 * that finds each leak. Session 12 gave the rule and the obvious breaks; this one is the list of the
 * ones that pass every test. Every fact is in `java-low-latency/sources-23-25.md`; the Java, a
 * model, is in `java/lowlatency/leaks`.
 */

const SRC_RUN = `<span class="small">Run on Java 25</span>`;
const SRC_JDK = `<span class="small">JDK source code</span>`;
const SRC_DOC = `<span class="small">Java 25 documentation</span>`;
const SRC_AERON = `<span class="small">Aeron Cluster, source code</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  history: "A hash map remembers its past",
  codes: "Some hash codes change",
  timer: "A timer is an event",
  ids: "Ids come from the state",
  doubles: "Doubles depend on the order",
  host: "The host has settings",
  standby: "The standby cancels the wrong order",
  prove: "Prove it every night",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-25-determinism-leaks",
  version: 1,
  title: "When a replay comes out different",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 25. The same log, the same code, and another answer. Java has quiet ways to let something else into a decision: a map's order, a hash code, a timer, a rounding, a setting of the host. How to find each one. Facts are from the sources named.",
      "Welcome to session twenty five: when a replay comes out different. Session twelve gave the rule. The same inputs, in the same order, must always give the same state. It also named the obvious breaks, such as reading the clock. This session is about the quiet ones, which pass every test, and show up on the day when the standby takes over. Six rules, then two cases, and five questions.",
    ),

    principle(
      "Nothing in the log was different",
      env(
        "example",
        "Suppose a leader and a standby run the same code and apply the same log. At two o'clock the leader dies. The standby carries on, and cancels an order that is already cancelled. Another one stays in the market.",
        { number: 1 },
      ) +
        `<p>The log was right, and so was the code. Something else had a say in the decision.</p>` +
        `<p>Such a leak makes no error and costs no time. You see it only when two copies are compared.</p>`,
      "Suppose a leader and a standby run the same code, and apply the same log. At two o'clock the leader dies. The standby carries on from the same place. And it cancels an order that is already cancelled, while another one stays in the market. Nothing in the log was different, and nothing in the code was different. So something else had a say in the decision. We call that a leak. A leak throws no error, and it costs no time, so no profile shows it. A test that runs the code once will never see it. You see it only when you compare two copies.",
    ),
    principle(
      "The state and the event",
      `<p>${hl("A decision may depend on the state and on the event. Anything else that reaches it is a leak.")}</p>` +
        `<p>So ask of every value in a decision: would a replay next month, on another machine, get the same one?</p>` +
        `<p>This session charges no row of the budget. A leak costs nothing on the path. It costs you the standby.</p>`,
      "So here is the principle. A decision may depend on the state, and on the event. Anything else that reaches it is a leak. Take any value in a decision, and ask one question. Would a replay next month, on another machine, get the same one? This session charges no row of our budget, because a leak costs nothing on the path. What it costs you is the standby, and every replay that you hoped to learn from.",
    ),

    rule(
      T.history,
      table(
        1,
        "Three open orders: 2, 17 and 33.",
        ["How it was built", "The order it gives"],
        [
          ["HashMap, grew to 200, then shrank", "2, 17, 33"],
          ["HashMap, filled from a snapshot", "17, 33, 2"],
          ["Array, in order of arrival", "2, 17, 33, both times"],
        ],
      ) +
        `<p>${SRC_RUN}. The two maps are equal: equals says true.</p>` +
        `<p>So if an order of items reaches an output, keep the items in an order that you define.</p>`,
      "Rule one: a hash map remembers its past. Session fourteen said that the order of a map changes with the size of its table. Here is how that bites. The leader's map held two hundred orders in the morning, and three are left. It gives them as two, seventeen, thirty three. The standby loaded the same three, at noon, from a snapshot into a new map. It gives them as seventeen, thirty three, two. The two maps are equal. But their tables have different sizes, so they walk in different orders. If that walk reaches an output, such as a burst of cancels, the two copies differ. So keep the items in an order that you define. Order of arrival is a good one, because the log decides it.",
    ),
    rule(
      T.codes,
      table(
        2,
        "The same in every run?",
        ["Hash code or order", "Same?"],
        [
          ["String, Long, or a record of them", "yes"],
          ["An enum value", "no"],
          ["A class that defines none", "no"],
          ["Set.of, Map.of", "shuffled"],
        ],
      ) +
        `<p>Set.of mixes in a random number at start-up, “so that iteration order will vary between JVM runs”. ${SRC_JDK} Six runs gave us four to six orders.</p>` +
        `<p>Use an EnumMap for enums. Never walk a Set.of in a decision.</p>`,
      "Rule two: some hash codes change. The hash code of a text or a number is computed from its value, so it is the same in every run. An enum value is different, as session fourteen showed: it uses a number that the JVM makes up while it runs. One more object hashed at start-up, and a map with enum keys walks in another order. So it can hide for months. The small fixed sets that Java makes with Set dot of go further. They are shuffled on purpose, with a random number at start-up, so that nobody relies on their order. Within one run the order stays the same, so a test passes. For enums, use an enum map, which keeps the order in which you declared them.",
    ),
    rule(
      T.timer,
      `<p>A timer that fires from its own thread lands between two messages. Which two depends on the machine and the moment.</p>` +
        steps([
          "The logic asks for a timer, with a deadline in the time of the log.",
          "The sequencer writes a timer event into the log when it is due.",
          "Every copy meets it at the same place.",
        ]) +
        `<p>Aeron Cluster has this pair: scheduleTimer to ask, and onTimerEvent with a timestamp. ${SRC_AERON}</p>`,
      "Rule three: a timer is an event. Session twelve said that the time comes from the log. A timer needs the same care. If it fires from a thread of its own, it lands between two messages, and which two depends on the machine and on the moment. On a replay it lands somewhere else, or it never fires, because a replay of a whole day takes minutes. So the logic only asks for a timer, with a deadline in the time of the log. The sequencer watches the time, and writes a timer event into the log when it is due. Then every copy, and every replay, meets it at the same place. Aeron Cluster has exactly this pair of calls.",
    ),
    rule(
      T.ids,
      `<p>An id from a random source, or from the clock, is another one on a replay. So is a tie that is broken by a random draw.</p>` +
        `<p>Draw ids from a counter that is part of the state, and save it in the snapshot.</p>` +
        `<p>If the logic needs random numbers, its generator is part of the state too. Java's Random has no method that gives you its state. Use one whose state is a long that you own.</p>`,
      "Rule four: ids come from the state. If an order id comes from a random source, or from the clock, a replay makes another one, and then nothing matches: not the fills, and not the exchange's own records. So draw ids from a counter that is part of the state, and save the counter in the snapshot. Forget it there, and the standby starts again at one. If the logic needs random numbers, for example to vary the size of child orders, the generator is part of the state as well. A fixed seed is not enough: after a snapshot, the generator must go on from the middle. Java's own class has no method that gives you its state: you would have to write out the whole object. So use a small generator whose whole state is one long that you own.",
    ),
    rule(
      T.doubles,
      table(
        3,
        "Two doubles that ought to be equal.",
        ["Sum", "Result"],
        [
          ["0.1 + 0.2 + 0.3", "0.6000000000000001"],
          ["0.3 + 0.2 + 0.1", "0.6"],
        ],
      ) +
        `<p>${SRC_RUN}. Every addition rounds, so the order counts.</p>` +
        `<p>Keep money and sizes as whole numbers: ticks and shares.</p>` +
        `<p>Sine, logarithm and power in Math “are not defined to return the bit-for-bit same results”. ${SRC_DOC} For the same bits everywhere, call StrictMath.</p>`,
      "Rule five: doubles depend on the order. Each addition rounds a little, so the same three numbers, added in another order, can give another sum. Put that together with rule one. If you add up the values of a hash map, two copies can disagree on the last digit of a total. Then a limit check passes on one, and fails on the other. Whole numbers have no such trouble, so keep prices in ticks, and sizes in shares. There is a second trap. Java lets its own math functions differ between processors and between versions. On our machine, the sine from the fast class differed from the strict one for three inputs in a hundred. The strict one is not more exact. It is the same everywhere. So if a decision needs a logarithm, call the class named Strict Math.",
    ),
    rule(
      T.host,
      table(
        4,
        "The same code, on hosts with other settings.",
        ["Code", "Result"],
        [
          ["limit in capitals, Turkish", "LİMİT"],
          ["45.67 through a format, German", "45,67"],
          ["1 January, 02:00 UTC, in New York", "31 December"],
        ],
      ) +
        `<p>${SRC_RUN}</p>` +
        `<p>Always pass the locale and the time zone. The character set is UTF-8 by default since Java 18 (JEP 400).</p>` +
        `<p>A limit in a file is an input too. Send a change as an event on the log.</p>`,
      "Rule six: the host has settings, and Java uses them without telling you. Turn the word limit into capitals on a Turkish host, and the letter i keeps its dot, so a comparison with the plain word fails. Format a price on a German host, and it has a comma. Turn two in the morning on the first of January into a date on a host in New York, and you get the thirty first of December, while a host in London says the first of January. So always pass these two: the locale, and the time zone. The character set no longer depends on the host, since Java eighteen. Configuration is the third. If the leader read a limit from a file at ten, and the file was changed at noon, a replay sees the new value from the start. Send a change of limits as an event on the log, as session twenty two said.",
    ),

    example(
      T.standby,
      `<p>Three orders are open: 2, 17 and 33. A cancel-all arrives. Both copies walk a hash map.</p>` +
        steps([
          "The leader walks 2, 17, 33. It sends two cancels, and dies.",
          "The standby knows that two went out, so it sends its third. It walks 17, 33, 2.",
          "It cancels 2 again. Order 33 stays in the market.",
        ]) +
        `<p>Both maps held the same orders. With the order of arrival, the third is 33 on both.</p>`,
      "First case: the standby cancels the wrong order. Three orders are open: two, seventeen and thirty three. A cancel all arrives. The leader walks its hash map, and sends the cancels for two and for seventeen. Then it dies. The standby has applied the same log, and it knows that two cancels went out. So it sends its third one. But it was built from a snapshot at noon, when only these three were left, and it walks its map as seventeen, thirty three, two. Its third order is two, which is cancelled already. Order thirty three stays in the market, and nobody is watching it. We ran this on our model. With a list in order of arrival, the third order is thirty three on both copies, and all three are cancelled.",
    ),
    example(
      T.prove,
      `<p>Keep a running hash of every output. Replay yesterday's log, and compare. Change what should not matter:</p>` +
        table(
          5,
          "What each change finds.",
          ["Change", "Finds"],
          [
            ["Start from a snapshot", "a map's history"],
            ["Another run", "Set.of"],
            ["More hash codes first", "enums as keys"],
            ["Full speed", "clocks, timers"],
            ["A Turkish host", "host settings"],
          ],
        ) +
        `<p>A replay that only repeats itself finds almost nothing.</p>`,
      "Second case: prove it every night. Keep a running hash of everything that the engine sends, and store it with the log. Every night, replay the day, and compare the two hashes. But a replay that only repeats itself finds almost nothing, because most leaks give the same answer twice in a row. So change what should not matter. Start once from the beginning, and once from a snapshot in the middle of the day: that finds a map with a history, and a counter that nobody saved. Start a new JVM: that finds Set dot of. Other flags often change nothing for an enum, so ask for one, two and three extra hash codes at start-up, in three runs. Replay at full speed: that finds clocks and timers. Set the host to Turkish, in Tokyo. On our model, the version with the hash map failed the snapshot test, and the one with the list passed it.",
    ),

    questionSlide({
      id: "jl25-one-left",
      heading: "One order left",
      stem: "After a failover during a cancel-all, one order was cancelled twice and one not at all. Both copies held the same orders. The likeliest cause?",
      options: [
        "The log lost a message",
        "Each copy walked a hash map",
        "The standby's clock was behind",
        "The exchange sent the fills in another order",
      ],
      answer: 1,
      why: "Equal maps can walk in different orders, because the order depends on how each table grew. The third order of one copy was not the third of the other. A list in order of arrival is the same on both.",
      say: "After a failover in the middle of a cancel all, one order was cancelled twice, and one not at all. Both copies held the same orders. What is the likeliest cause? Tap the answer you think is right.",
      teaches: heading("Cases", T.standby),
    }),
    questionSlide({
      id: "jl25-first-venue",
      heading: "Another venue each day",
      stem: "A router takes the first venue from Set.of(...). It is the same all day, and often another one after a restart. Why?",
      options: [
        "The venues connect in another order",
        "The compiler reorders the set while the program runs",
        "Java shuffles such a set in every run",
        "The set is sorted by time",
      ],
      answer: 2,
      why: "Set.of mixes in a random number at start-up, so that nobody relies on its order. Within one run it stays the same, so tests pass. Take the first from a list that you define.",
      say: "A router takes the first venue from a set made with Set dot of. It is the same all day, and often another one after a restart. Why? Tap the answer you think is right.",
      teaches: heading("Rules", T.codes),
    }),
    questionSlide({
      id: "jl25-expiry-thread",
      heading: "The expiry thread",
      stem: "A separate thread cancels orders that are 30 seconds old. A replay does not match. Which change fixes it?",
      options: [
        "A faster replay",
        "A lock around the order book",
        "A check of the machine's clock on each message",
        "A timer event on the log",
      ],
      answer: 3,
      why: "The thread's cancel lands between two messages that nobody recorded. As an event on the log, it has one place, the same in every copy. A lock keeps the book whole, but it does not fix the place, and the machine's clock differs on a replay.",
      say: "A separate thread cancels orders that are thirty seconds old. A replay does not match. Which change fixes it? Tap the answer you think is right.",
      teaches: heading("Rules", T.timer),
    }),
    questionSlide({
      id: "jl25-the-last-digit",
      heading: "The last digit",
      stem: "Two copies add up exposure in doubles, from the same positions. One passes the limit, and one does not. What is the best fix?",
      options: [
        "Count in whole ticks and shares",
        "Round both totals to two decimals",
        "Use StrictMath for the sum",
        "Raise the limit by one cent",
      ],
      answer: 0,
      why: "Each addition of doubles rounds, so another order gives another last digit. Whole numbers give one sum in any order. Rounding only moves the edge: two totals can still fall on either side of it. StrictMath changes nothing in an addition.",
      say: "Two copies add up exposure in doubles, from the same positions. One passes the limit, and one does not. What is the best fix? Tap the answer you think is right.",
      teaches: heading("Rules", T.doubles),
    }),
    questionSlide({
      id: "jl25-always-green",
      heading: "Always green",
      stem: "Each night the day is replayed from the start, and the hash matches. Yet the standby, restored at noon, went another way. What should the test add?",
      options: [
        "A second replay from the start",
        "A replay that starts from a snapshot",
        "A longer log",
        "A faster machine, so that the replay ends sooner",
      ],
      answer: 1,
      why: "The standby was built from a snapshot, and the test never was. A snapshot in the middle shows a map whose order depends on its past, and a counter that nobody saved. Repeating the same replay repeats the same answer.",
      say: "Each night the day is replayed from the start, and the hash always matches. Yet the standby, restored at noon, went another way. What should the test add? Tap the answer you think is right.",
      teaches: heading("Cases", T.prove),
    }),
  ],
};

export default deck;
