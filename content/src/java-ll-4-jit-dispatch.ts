import {
  code,
  env,
  hl,
  questionSlide,
  slide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { ENGINE, TRACK, VOICE, javaSnippet } from "./java-ll/common";

const FEES = "lowlatency/dispatch/FeeModel.java";
const STATE = "lowlatency/dispatch/OrderState.java";

const deck: DeckSource = {
  id: "java-ll-4-jit-dispatch",
  version: 2,
  title: "Strategy and State against the JIT",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Why one call can be free and another cannot. How C2 uses the receiver profile, class hierarchy analysis, and why an enum state machine suits the hot path.",
      "Welcome to session four of five. Design patterns are about indirection, and indirection is exactly what the JIT compiler has to see through. In this session we look at Strategy and State from the point of view of C2, the optimising compiler of HotSpot. We will see how a call site is profiled, what monomorphic, bimorphic and megamorphic mean, why loading one more class can slow a hot loop, how a shared helper pollutes a profile, and why an enum with a switch makes a good state machine. Five questions will check you.",
    ),
    slide(
      "A call is more than a jump",
      steps([
        "Scalar replacement of objects that pass through the call.",
        "Constant folding, using what the callee does.",
        "Hoisting work out of loops, and unrolling or vectorising them.",
        "A direct, predicted branch in place of an indirect jump.",
      ]) +
        env(
          "note",
          "The jump is cheap. What a call that is not inlined costs you is everything C2 can no longer see through.",
        ),
      "A strategy is an interface with several implementations, and the hot path calls it. The jump itself is cheap. What costs you is that the compiler can no longer see through the call. When C2 inlines a callee, it can remove allocations that pass through the call by scalar replacement. It can fold constants using what the callee does. It can hoist work out of loops, and unroll or vectorise them. And a direct call becomes a predicted branch in place of an indirect jump. A call that is not inlined loses all of that. So the question in this session is not how fast a virtual call is. It is whether the JIT will inline it.",
    ),
    slide(
      "How C2 learns the receiver",
      steps([
        "The interpreter, and C1's profiling tier, record the class of the receiver at each call site.",
        "By default a site keeps two receiver classes, and a count of all others.",
        "C2 compiles later, and reads that profile.",
      ]) +
        env(
          "note",
          "The profile is kept for the call site in the method, not for the caller. Every caller adds to it.",
        ),
      "How does C2 know which class a call will reach? It does not guess. While a method is still interpreted, and later while it runs in the profiling tier of C1, the call site records the class of the receiver each time. By default a site remembers two receiver classes, plus a count of calls with any other class. When C2 compiles the method, it reads that profile and decides. Notice two things. The profile belongs to the call site in the method, so every caller of that method adds to it. And it was gathered before C2 ran, so it reflects what the program did early on, not necessarily what it does now.",
    ),
    slide(
      "One, two, or many",
      table(
        1,
        "What C2 does with a call site, by the receivers it saw.",
        ["Receivers seen", "What C2 emits"],
        [
          [
            "One: monomorphic",
            "Inline it, behind a type check. A different class later means deoptimisation.",
          ],
          ["Two: bimorphic", "Inline both, each behind a type check."],
          [
            "More: megamorphic",
            "A real virtual or interface call. No inlining.",
          ],
        ],
      ),
      "Here are the three cases. If a call site has seen one receiver class, it is monomorphic. C2 inlines that class behind a cheap type check. If the profile saw only that class, a different class later takes an uncommon trap, and the method is deoptimised and recompiled. If a site has seen two classes, it is bimorphic, and C2 inlines both, each behind its own check. If it has seen more than two, it is megamorphic. C2 then emits a real call, through an inline cache that ends in the virtual table, or for an interface, the interface table, and nothing is inlined. Interface calls also need a lookup, so they tend to cost a little more than virtual calls.",
    ),
    questionSlide({
      id: "jit-1-bimorphic",
      heading: "Two receivers",
      stem: "A hot call site has seen two receiver classes, about half each, and no others. What does C2 emit?",
      options: [
        "Both targets inlined, each behind a type check",
        "A virtual call through the vtable, with no inlining",
        "Only the first class inlined, and a call for the other",
        "An interface call that searches the itable each time",
      ],
      answer: 0,
      why: "Two receivers is bimorphic, and C2 inlines both, each behind its own type check. It needs three or more classes, with none dominant, to leave a real virtual or interface call, or a target too big to inline.",
      say: "A hot call site has seen two receiver classes, about half each, and no others. What does C2 emit? Tap the answer you think is right.",
    }),
    slide(
      "A dominant receiver",
      env(
        "definition",
        `A call site that has seen many classes may still inline one. If a ${hl("dominant receiver")} takes most of the calls, C2 inlines it behind a type check, and keeps a real call for the rest.`,
        { number: 1 },
      ) +
        `<p>By default the line is about 90 per cent of the calls. A site that is 95 per cent one class is not slow; one that is a third each of three is.</p>`,
      "Megamorphic does not always mean slow. If one class takes most of the calls, C2 treats it as a dominant receiver. By default the line is about ninety per cent. It inlines that class behind a type check, and keeps a real virtual call for the rest. So a call site that is ninety five per cent one class, with a few rare others, still gets its fast path. The case that hurts is a site where the calls are spread across three or more classes, such as a third each. Then there is no dominant receiver, and nothing is inlined. That is why the shape of your traffic matters, as well as the number of classes you have written.",
    ),
    slide(
      "Class hierarchy analysis",
      env(
        "definition",
        `${hl("Class hierarchy analysis")}: while only one class implements an interface, or overrides a method, the JIT can call it directly: with no check for a class, and one cheap class check for an interface.`,
        { number: 2 },
      ) +
        env(
          "warning",
          "Load a second implementation later, and every compiled method that relied on there being one is thrown away and compiled again. That is a latency spike, in the middle of the day.",
        ),
      "Class hierarchy analysis is another way to devirtualise. The JIT knows which classes are loaded. If only one class implements an interface, or only one overrides a method, C2 can call it directly, with no check for a class, or one cheap class check for an interface, and record a dependency. Now the trap. If a second implementation is loaded later, that dependency breaks. Every compiled method that relied on it is deoptimised, and compiled again. In a trading system, that can be a rarely used strategy that loads for the first time at ten in the morning, and slows the hot loop for a moment. The usual cure is to load and initialise every implementation at start-up, so that nothing arrives later. Warm the hot path only with the classes it will really see.",
    ),
    questionSlide({
      id: "jit-2-deopt",
      heading: "The late class",
      stem: "A service warms up and runs well. At 10:01 a fee model that was never used is loaded for the first time, and a hot loop slows for a moment. What is the likeliest cause?",
      options: [
        "The new class pushed the older classes out of the CPU cache",
        "The collector now treats the interface as megamorphic, and slower",
        "Code compiled for one implementation was thrown away",
        "Class loading takes a global lock for the rest of the run, always",
      ],
      answer: 2,
      why: "Compiled code that assumed a single implementation is invalidated when another one is loaded. It is thrown away and compiled again, and in the meantime the code runs slower. Loading and initialising every implementation at start-up avoids it.",
      say: "A service warms up and runs well. At ten oh one, a fee model that was never used is loaded for the first time, and a hot loop slows for a moment. What is the likeliest cause? Tap the answer you think is right.",
    }),
    slide(
      "Profile pollution",
      code(javaSnippet(FEES, "total")) +
        `<p>One call site, used by every caller. Each caller adds its own classes to the one profile.</p>`,
      "Here is how a profile gets polluted. This helper sums fees for any model. It has one call site, inside the loop, and one profile. If the order path calls it with a flat fee, and the reporting code calls it with a tiered fee, and a test harness calls it with a rebate, the one call site has seen three classes. Even when C2 inlines the helper into the order path, it still uses the helper's own profile, which is polluted. So the hot path gets a megamorphic call, because of callers that are not hot at all. The same happens if the warm up code uses different classes from production.",
    ),
    slide(
      "Keeping a hot site monomorphic",
      steps([
        "Give each hot path its own call site: copy the helper, or the loop, for each class.",
        "Warm up with the classes you will really see, and no others.",
        "Where there are few choices, use an enum and a switch, in place of an interface.",
        "Beware lambdas: each one is its own class.",
        "Check with PrintInlining, and prove it with a benchmark.",
      ]),
      "So how do you keep a hot site monomorphic? Give each hot path its own call site. Copy the helper or the loop, once for each class that matters, so that each copy has a clean profile. Warm up with the classes you will really see, and no others. Where there are only a few choices, use an enum and a switch rather than an interface. Beware of lambdas: each lambda expression is its own class, so a call site that takes many kinds of lambda is megamorphic. And check. The diagnostic flag Print Inlining, with the unlock flag, shows which calls were inlined. Then prove the gain with a benchmark such as JMH, because intuition about the JIT is often wrong.",
    ),
    questionSlide({
      id: "jit-3-monomorphic",
      heading: "Which change helps?",
      stem: "A shared helper sums fees through an interface, and three callers pass three different classes. Which change is most likely to make the hot caller fast?",
      options: [
        "Call the helper from more places, so that the profile averages out",
        "Wrap each fee model in a lambda, so they look alike",
        "Give the hot caller its own copy of the loop and call site",
        "Make every fee model synchronized so that the JIT can lock it away",
      ],
      answer: 2,
      why: "The profile belongs to the call site. A copy of the loop for the hot caller has a call site that only the hot caller feeds, so it sees one class. More callers make the profile worse, and each lambda is a class of its own.",
      say: "A shared helper sums fees through an interface, and three callers pass three different classes. Which change is most likely to make the hot caller fast? Tap the answer you think is right.",
    }),
    slide(
      "State as an enum with a switch",
      code(javaSnippet(STATE, "transition")) +
        `<p>Four states, three events. No State objects, no virtual calls.</p>`,
      "Now State. The textbook version makes one object for each state, with a method for each event. The hot path calls the current state through one interface, so when three or more states take events at that call site, with none dominant, it is megamorphic, and nothing is inlined. The enum version is a switch. The order state is an enum, and the transition is a method with a switch inside a switch. It compiles to a few well predicted compares on the ordinal, within one method, so there is no call to inline or not. A move that is not allowed throws. That is the failure path. A correct run never reaches it. And because the switch has no default, adding a state or an event to the enum is a compile error until you handle it.",
    ),
    slide(
      "A hidden allocation",
      code(javaSnippet(STATE, "values")) +
        env(
          "warning",
          "values makes a new array on every call, because an array can be changed. On a hot path, take one copy at start-up.",
        ),
      "One small trap with enums. Calling the values method on an enum returns a fresh copy of its array every time, because arrays are mutable. Inside a hot method, that is an allocation per message. Escape analysis might remove it, but do not count on it. Take one copy at class initialisation, in a private static final field, and index into that. The method here, from code, does exactly that.",
    ),
    questionSlide({
      id: "jit-4-state",
      heading: "Enum or State objects?",
      stem: "Why does an enum with a switch usually suit the JIT better than one State object for each of four states?",
      options: [
        "Enum constants are placed on the stack, and not on the heap",
        "A switch is a jump inside one method, with no call site",
        "Virtual calls on an enum are forbidden by the language itself",
        "A switch is never profiled, so it can never be deoptimised",
      ],
      answer: 1,
      why: "Four State classes called through one interface make a megamorphic call site, and nothing is inlined. A switch on an enum is a jump within one method. Enums are ordinary heap objects, virtual calls on them are allowed, and a switch is profiled too.",
      say: "Why does an enum with a switch usually suit the JIT better than one State object for each of four states? Tap the answer you think is right.",
    }),
    questionSlide({
      id: "jit-5-values",
      heading: "The values call",
      stem: "A hot method calls the values method of an enum on every message, to look up a constant by its ordinal. What is the problem?",
      options: [
        "It returns a fresh copy of the array on every call",
        "It forces the enum class to be loaded again each time",
        "It is not allowed in code that the JIT compiles",
        "It makes every call site on the enum megamorphic",
      ],
      answer: 0,
      why: "An array can be changed by the caller, so javac returns a clone each time. That is an allocation per call. Keep a private static final copy, and index into it.",
      say: "A hot method calls the values method of an enum on every message, to look up a constant by its ordinal. What is the problem? Tap the answer you think is right.",
    }),
    slide(
      "Rules for dispatch",
      steps([
        "Count the classes at each hot call site: one or two, or one dominant.",
        "Load every implementation at start-up; warm only with real classes.",
        "Keep profiles clean: no shared helpers on the hot path.",
        "Few choices: enum and switch.",
        "Look at PrintInlining. Benchmark it.",
      ]),
      "The rules for dispatch, then. Count the classes at each hot call site: you want one, two, or one dominant. Load and initialise every implementation at start-up, so that nothing loads in the middle of the day, and warm the hot path only with the classes it will really see. Keep profiles clean, and do not run the hot path through shared helpers that other code also uses. Where there are few choices, use an enum and a switch. And look at what the JIT really did, with the inlining output, and with a benchmark. In the last session we put it all together: a deterministic matching engine, driven by a journal, that can be replayed from any point.",
    ),
  ],
};

export default deck;
