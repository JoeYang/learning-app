import {
  code,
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
  javaSnippet,
  principle,
  rule,
} from "./java-low-latency/common";

/**
 * Session 9 of the Java for low-latency trading course: the JIT, warm-up and dispatch. Principle:
 * Java gets fast by watching itself run, so it is slow until it is compiled and slow again when
 * the compiler's guess turns out wrong. Rules: the tiers, inlining and the call site, one, two or
 * three classes, escape analysis, deoptimisation, and warm-up on the real paths. Cases: the first
 * order of the day, warm-up that trained the wrong profile, and what the number of classes cost
 * in Shipilev's measurement. The idea is charged to the budget row "Strategy decides". Every
 * fact is in `java-low-latency/sources-09-10.md`; the Java is in `java/lowlatency/jit`.
 */

const SITE = "lowlatency/jit/Site.java";
const DESK = "lowlatency/jit/Desk.java";

const SRC_JEP515 = `<span class="small">JEP 515, Closed / Delivered, release 25</span>`;
const SRC_SHIP = `<span class="small">Aleksey Shipilev, Black Magic of Method Dispatch, 2015</span>`;
const SRC_RUN = `<span class="small">Java 25 on this code, PrintCompilation and PrintInlining</span>`;

const deck: DeckSource = {
  id: "java-low-latency-09-jit",
  version: 1,
  title: "The JIT: warm-up and dispatch",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 9. Java gets fast by watching itself run, so it is slow at first and slow again when the compiler's guess is wrong: tiers, inlining by receiver classes, deoptimisation and warm-up. Facts are from the sources named.",
      "Welcome to session nine, on the JIT: warm-up and dispatch. Java gets fast by watching itself run, so it is slow at first, and slow again when the compiler's guess turns out wrong. First the principle, then the rules: the tiers, inlining, escape analysis, deoptimisation and warm-up. Then three cases, and five questions to close the session.",
    ),

    principle(
      "Slow until compiled",
      `<p>Every method starts in an interpreter. The JVM watches what runs, and compiles the hot methods.</p>` +
        env(
          "note",
          `“During this warmup period the application runs more slowly, until the JIT can compile the hot methods to native code.”<br>${SRC_JEP515}`,
        ) +
        `<p class="small">Charged to the row Strategy decides, 5 µs. The budget table is made up.</p>`,
      "Here is the idea of this session. A Java method starts in the interpreter, which is slow. While it runs, the JVM watches it, and when a method is hot, the JIT compiler turns it into machine code. The JEP for ahead-of-time profiles says it plainly: “During this warmup period the application runs more slowly, until the JIT can compile the hot methods to native code.” This session charges its idea to the row Strategy decides, five microseconds, in our made-up budget table. Code that is not compiled yet cannot meet that row.",
    ),
    principle(
      "Slow again when the guess fails",
      `<p>${hl("Java gets fast by watching itself run.")} The compiler bets that the future looks like the past.</p>` +
        env(
          "note",
          `“runtime can detect when the conditions under which the code was compiled are invalidated, and discard the compiled code”<br>${SRC_SHIP}`,
        ) +
        `<p>Principle: slow until compiled, and slow again when the guess is wrong.</p>`,
      "Compiled code is a bet. The compiler looks at what the code has done so far, and assumes it will keep doing the same. When the bet is lost, the compiled code is thrown away. In Aleksey Shipilev's article on method dispatch, the runtime can, in his words, “detect when the conditions under which the code was compiled are invalidated, and discard the compiled code”. Then the method is profiled and compiled again. So the principle: Java is slow until it is compiled, and slow again whenever the guess turns out wrong.",
    ),

    rule(
      "Interpreter, then tiers",
      table(
        1,
        "Three of the five levels of execution, from the HotSpot source for Java 25.",
        ["Level", "Runs as"],
        [
          ["0", "the interpreter"],
          ["3", "C1, with full profiling"],
          ["4", "C2, guided by the profile"],
        ],
      ) +
        `<p>A method climbs as its call and loop counters grow. A path that runs only a few times never reaches level 4.</p>`,
      "The rules start with how the JVM runs your code. The HotSpot source for Java 25 lists five levels of execution. Level zero is the interpreter. Level three is the C1 compiler, which also records a full profile of what the code does. Level four is C2, the optimizing compiler, which uses that profile. A method climbs by counting calls and loop turns. So a path that runs only a few times never reaches level four, and the first order of the day is exactly such a path.",
    ),
    rule(
      "Inlining needs the receiver",
      code(javaSnippet(SITE, "site")) +
        `<p>Inlining is the big win. Whether the compiler can inline this call depends on the classes that reach it.</p>`,
      "Inlining is the big win. When the compiler copies a small callee into its caller, it can see through the call, and then it can optimise across it. Shipilev says that inlining broadens the scope of other optimizations. Look at this loop. It has one call site, the decide call. Whether the compiler can inline it depends on the classes that have reached that site. The JVM keeps that profile for the method, as JEP 515 says: it tallies, among other things, which object types are encountered. So every caller of this helper adds to the same profile.",
    ),
    rule(
      "One, two or three classes",
      table(
        2,
        "What C2 does with one call site.",
        ["Classes seen", "C2 does"],
        [
          ["One", "inlines it, behind a type check"],
          ["Two", "inlines both, each behind a check"],
          ["Three or more", "a real call, nothing inlined"],
        ],
      ) +
        `<p>Unless one class takes over 90 percent: that one is inlined. Defaults of the Java 25 source.</p>` +
        SRC_SHIP,
      "Now the rule that matters most for a strategy interface. Count the classes that reach one call site. With one class, C2 checks the type and inlines the target. With two, it inlines both, each behind a check. With three or more, it makes a real call, unless one class takes more than ninety percent of the calls: then that one is inlined. Those are the defaults in the Java 25 source. On our own code, Java 25 inlined for one class and for two, printed “failed to inline: virtual call” for three even ones, and inlined the class that took ninety five percent.",
    ),
    rule(
      "Escape analysis: not a promise",
      `<p>If the compiler proves an object never leaves the method, it can remove the allocation.</p>` +
        `<p>The proof stops at a call it did not inline: “Calling non-inlined — and thus opaque for current analysis — instance method bails.” <span class="small">Shipilev, 2019</span></p>` +
        `<p>In our run on Java 25, one machine, default flags, his branch test no longer allocated. Our guidance: still do not count on it.</p>`,
      "Escape analysis removes some allocations: if the compiler can prove that an object never leaves the method, it can remove the allocation. But the proof is fragile. Shipilev writes that “Calling non-inlined — and thus opaque for current analysis — instance method bails.” So it depends on inlining, and inlining depends on the profile. His 2019 post names a branch as the most trivial breakage. Java 25 has a flag, ReduceAllocationMerges, on by default, and in our re-run his branch test no longer allocated. Our guidance stays: do not count on it. Session four showed how to allocate nothing.",
    ),
    rule(
      "Deoptimisation",
      steps([
        "Compiled on the profile: one class, so inline it. A branch never seen gets an uncommon trap.",
        "A second class arrives, or that branch runs. The trap fires.",
        "The code is discarded, profiled and compiled again.",
      ]) +
        env(
          "note",
          `Java 25 printed: “made not entrant: uncommon trap”<br>${SRC_RUN}`,
        ) +
        `<p>Our guidance: load every class before the open.</p>`,
      "Deoptimisation is the price of the bet. Shipilev explains that when the compiler knows a branch or a case is unlikely, it emits a simple call back to the VM, an uncommon trap, in place of code that will probably never run. A branch that warm-up never took is such a branch. If the trap fires, the profile may be outdated, and the code must be profiled and compiled again. A late class can do the same, by making class hierarchy analysis fail. With the PrintCompilation flag, the log says made not entrant. Our guidance: load every class before the open.",
    ),
    rule(
      "Warm up on real paths",
      code(javaSnippet(DESK, "warm")) +
        `<p>Replay recorded real ticks through the live entry point. A dry-run flag is a branch that warm-up never takes: keep it in the last stage, and run its live side once first.</p><p>Java 25 can carry profiles over (JEP 515), not with ZGC until Java 26.</p>`,
      "So warm up with the real paths. Our guidance is to replay recorded real ticks through the entry point that live traffic uses. Every order still goes to the last stage, and that stage throws it away. A dry run flag is a branch that warm-up never takes. We tried it on Java 25, in the strategy step and then in the last stage, and each time the first live order threw compiled code away. So keep it in the last stage, and run its live side once before the replay: then nothing was thrown away. The finally block makes sure that a failed warm-up never leaves the desk muted. Java 25 can also carry the profiles of a training run over, with JEP 515, but not with the Z collector until Java 26. The JVM keeps profiling in production, so a training run on the wrong mix still costs a recompilation after the open.",
    ),

    example(
      "The first order of the day",
      `<p>Suppose a day of 1,000,000 orders. The strategy step is not yet compiled by C2 for the first 2,000.</p>` +
        `<p>2,000 is 0.2 percent. The 99.9th percentile reads the slowest 0.1 percent: 1,000 orders. All come from the open.</p>` +
        `<p>Our guidance: the first order of the day belongs to warm-up, not to a customer.</p>`,
      "The first case is the first order of the day. Suppose the engine handles one million orders in a day, and the strategy step is not yet compiled by C2 for the first two thousand of them. Two thousand is point two percent of the day. The ninety nine point nine percentile reads the slowest point one percent, which is one thousand orders, and all of them come from the open. So the tail of the whole day is the open. Our guidance is that the first order of the day belongs to warm-up, never to a customer.",
    ),
    example(
      "Warm-up that trained the wrong profile",
      steps([
        "Suppose warm-up replays one class. The call is compiled for it.",
        "At the open, three classes arrive. The code is thrown away: “made not entrant: uncommon trap”.",
        "It is compiled again on the old counts: the warm-up class is over 99 percent of them, so only it is inlined.",
      ]) +
        `<p>${SRC_RUN}</p>` +
        `<p>Our guidance: warm up with the live mix. It avoids the trap; it cannot make three classes inline.</p>`,
      "The second case. Suppose the warm-up replays a test file in which every symbol uses one strategy class. The call site is compiled for that one class. At the open, orders for three classes arrive, a third each. The assumption fails, and the code is thrown away. We ran this story on Java 25, on one machine, and the log printed made not entrant, uncommon trap. Then C2 compiled the method again, on the old counts. The warm-up class was still over ninety nine percent of them, so it stayed inlined, and the live classes took a real call. The wrong profile outlived the open. Our guidance: warm up with the live mix. It avoids the trap in mid session. It cannot make three classes inline.",
    ),
    example(
      "What the classes cost: a measurement",
      table(
        3,
        "Time for 10,000 calls, C2.",
        ["Classes at the site", "Time"],
        [
          ["One", "52 µs"],
          ["Two, even", "96 µs"],
          ["Three, even", "139 µs"],
          ["Three, even, by a switch", "99 µs"],
          ["Three, 95 percent one", "58 µs"],
        ],
      ) +
        `<p>Shipilev, JMH, an i7-4790K and JDK 8. The mix alone takes it from 52 to 99 µs: a hand-written switch pays that too. The real call takes it from 99 to 139.</p>`,
      "The third case is a measurement. In 2015 Aleksey Shipilev measured one loop with one, two and three classes at the call site, with C2, using JMH on an i7-4790K and JDK 8. One class took 52 microseconds for ten thousand calls. Two even classes took 96. Three even classes took 139. But not all of that is the call. A hand-written switch over the same even mix took 99, because the processor cannot predict which way it goes. So the mix takes you from 52 to 99, and the real call from 99 to 139. With three classes, but one of them taking ninety five percent of the calls, it took 58. Read the ratios, not the numbers.",
    ),

    questionSlide({
      id: "jl9-first-orders",
      heading: "The first orders",
      stem: "The strategy step meets its 5 µs budget all day, except for the first orders after the open. The code is correct. What fits?",
      options: [
        "A collection paused all threads",
        "C2 had not compiled it yet",
        "Escape analysis gave up",
        "The profile had three classes",
      ],
      answer: 1,
      why: "A method starts in the interpreter and reaches C2 only after its counters grow, so the first orders of the day run slower. The fix is warm-up before the open. Nothing else in the stem points to a collection, a failed analysis or a mixed profile.",
      say: "The strategy step meets its five microsecond budget all day, except for the first orders after the open. The code is correct. What fits? Tap the answer you think is right.",
      teaches: heading("Cases", "The first order of the day"),
    }),
    questionSlide({
      id: "jl9-ninety-five",
      heading: "One class takes most",
      stem: "At one call site, 95 percent of calls reach Momentum. Two other classes share the rest. What does C2 do?",
      options: [
        "Inlines all three classes",
        "Makes a real call for every class",
        "Keeps the method interpreted",
        "Inlines the 95 percent class",
      ],
      answer: 3,
      why: "With three classes a call site is not inlined, except when one class takes more than 90 percent: C2 inlines that one behind a type check and keeps a real call for the rest.",
      say: "At one call site, ninety five percent of calls reach Momentum. Two other classes share the rest. What does C2 do? Tap the answer you think is right.",
      teaches: heading("Rules", "One, two or three classes"),
    }),
    questionSlide({
      id: "jl9-not-inlined",
      heading: "An allocation that stays",
      stem: "A hot method makes a small object and passes it to a call that the compiler did not inline. What happens to the allocation?",
      options: [
        "It is removed by the analysis",
        "It moves to the stack",
        "It stays: the call is opaque",
        "It moves into a pool",
      ],
      answer: 2,
      why: "The proof that an object never escapes stops at a call that was not inlined, so the allocation stays. HotSpot does not move objects to the stack, and no pool appears by itself.",
      say: "A hot method makes a small object and passes it to a call that the compiler did not inline. What happens to the allocation? Tap the answer you think is right.",
      teaches: heading("Rules", "Escape analysis: not a promise"),
    }),
    questionSlide({
      id: "jl9-market-order",
      heading: "The first market order",
      stem: "Warm-up sent only limit orders; every class was loaded at start-up. The first market order takes 2 ms, the next 4 µs. Why?",
      options: [
        "An uncommon trap fired",
        "The branch predictor was still cold",
        "A collection moved the method",
        "The class loader read a file",
      ],
      answer: 0,
      why: "Compiled code ends a branch that it knows is unlikely in an uncommon trap. The first market order springs the trap, and the code is thrown away. The classes were loaded already, and a cold predictor costs far less than 2 ms.",
      say: "Warm-up sent only limit orders, and every class was loaded at start-up. The first market order takes two milliseconds, the next four microseconds. Why? Tap the answer you think is right.",
      teaches: heading("Rules", "Deoptimisation"),
    }),
    questionSlide({
      id: "jl9-wrong-mix",
      heading: "Warm-up with one class",
      stem: "Warm-up replays one strategy class. At the open three arrive, and the compiled code is thrown away. Which change helps?",
      options: [
        "Replay the same class for longer",
        "Replay fewer ticks, but faster",
        "Replay the live mix of classes",
        "Turn the dry run off",
      ],
      answer: 2,
      why: "The profile is filled by what the warm-up replays. Replaying the same class for longer only strengthens a wrong guess. The live mix shows the compiler all three before the open, so the code is not thrown away and rebuilt on old counts while orders arrive.",
      say: "Warm-up replays one strategy class. At the open three arrive, and the compiled code is thrown away. Which change helps? Tap the answer you think is right.",
      teaches: heading("Cases", "Warm-up that trained the wrong profile"),
    }),
  ],
};

export default deck;
