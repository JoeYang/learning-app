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
 * Session 8 of the Java for low-latency trading course: threads, cores and the machine.
 * Principle: a thread the operating system moves or pauses is a thread you do not control, so
 * give the hot thread a core of its own. Rules: pin and isolate, what each wait costs, the idle
 * strategy, the shape of the machine, sleep states, and no virtual threads on the hot path.
 * Cases: the scheduler moves the thread, and eight cores laid out. Budget row: headroom for the
 * tail, 3 microseconds. Every fact is in `java-low-latency/sources-06-08.md`.
 */

const IDLE = "lowlatency/waiting/Idle.java";

const SRC_SW = `<span class="small">Martin Thompson, Single Writer Principle (2011)</span>`;
const SRC_JTA = `<span class="small">OpenHFT Java-Thread-Affinity, README</span>`;
const SRC_KP = `<span class="small">Linux kernel documentation, kernel parameters</span>`;
const SRC_TS = `<span class="small">Linux man-pages, PR_SET_TIMERSLACK</span>`;
const SRC_JDK = `<span class="small">JDK 25, the java command</span>`;
const SRC_IDLE = `<span class="small">Linux kernel documentation, CPU idle time management</span>`;
const SRC_444 = `<span class="small">JEP 444, delivered in Java 21</span>`;

const T_PIN = "Pin the thread, isolate the core";
const T_WAIT = "What each wait costs";
const T_IDLE = "Step down, start again";
const T_SHAPE = "The shape of the machine";
const T_SLEEP = "Processor sleep states";
const T_VIRTUAL = "No virtual threads here";
const T_LAYOUT = "Eight cores, laid out";

const deck: DeckSource = {
  id: "java-low-latency-08-cores",
  version: 1,
  title: "Threads, cores and the machine",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 8. A thread the operating system moves or pauses is a thread you do not control: pinning and isolating cores, how a thread waits, the shape of the machine, sleep states, and why virtual threads stay off the hot path. Facts are from the sources named.",
      "Welcome to session eight, on threads, cores and the machine. In our made-up budget the headroom for the tail is three microseconds, and this session is about what eats it that is not your code: the scheduler, the interrupts, sleeping and waking. We give the hot thread a core of its own, look at how a waiting thread should wait, and ask why virtual threads stay off the hot path. Five questions close the session.",
    ),

    principle(
      "A thread you do not control",
      `<p>The operating system may pause a thread, or move it to another core.</p>` +
        `<p>A move costs more than the move: the thread is “re-scheduled on another core with a cold cache resulting in many cache misses”.</p>` +
        SRC_SW +
        env("note", "Budget, made up: headroom for the tail is 3 µs."),
      "Start with a thread you do not control. The operating system can pause a thread, and it can move the thread to another core. Martin Thompson describes what a move costs: the thread is “re-scheduled on another core with a cold cache resulting in many cache misses”. Everything the thread had warmed up, its data and its code, is left behind. In our made-up budget the headroom for the tail is three microseconds, so a cold cache is a real cost against it. The fix is to stop the system from moving the thread.",
    ),
    principle(
      "Give it a core of its own",
      `<p>${hl("A thread the operating system moves or pauses is a thread you do not control. Give the hot thread a core of its own.")}</p>` +
        `<p>Libraries bind a thread to a core. One “Lets you bind a thread to a given core, this can improve performance”.</p>` +
        SRC_JTA,
      "The principle is this. A thread the operating system moves or pauses is a thread you do not control, so give the hot thread a core of its own. You do that by binding the thread to a core, and then keeping everything else off that core. Libraries exist for the binding. The README of OpenHFT's Java-Thread-Affinity says it “Lets you bind a thread to a given core, this can improve performance”. The rest of the session is how to build that core of its own, and what the thread does while it waits.",
    ),

    rule(
      T_PIN,
      steps([
        "<b>Pin</b>: bind the thread to one core.",
        "<b>Isolate</b>: keep the scheduler's other tasks off it.",
        "<b>Clear</b>: steer interrupts and most of the tick away.",
      ]) +
        `<p>The Linux kernel can “Isolate a given set of CPUs from disturbance”.</p>` +
        SRC_KP +
        `<p>Our guidance: core 0 stays with the operating system.</p>`,
      "Rule one: pin the thread, isolate the core, and clear it. Pinning binds the thread to one core, so the scheduler cannot move it. Isolating keeps other tasks off it. The Linux kernel can “Isolate a given set of CPUs from disturbance”, and the affinity library “requires that you first isolate some CPU's”. Then clear the core: the kernel can “Set the default irq affinity mask” and “Disable the tick when a single task runs”, though a residual one hertz tick remains, and you move it to the housekeeping cores. Core zero stays with the operating system.",
    ),
    rule(
      T_WAIT,
      table(
        1,
        "How a thread waits for work.",
        ["Wait", "What it costs"],
        [
          ["Spin", "burns a core; reacts at once"],
          ["Yield", "burns a core; only a hint"],
          ["Park", "frees the core; wakes late"],
        ],
      ) +
        `<p>On Linux a timed wait may fire up to 50 µs late by design (the default timer slack), and waking adds more.</p>` +
        SRC_TS,
      "Rule two: how a waiting thread waits. It can spin, looping on the check. That burns a whole core, but it reacts at once. The Disruptor paper describes the choice as “trading CPU resource against latency”. It can yield, but the Java documentation says “The scheduler is free to ignore this hint”. Or it can park, which frees the core, but the wake-up goes through the kernel. Linux lets a timed wait fire late by the timer slack, and its man page gives the value that init has as 50 microseconds. Waking adds more, and real-time threads have no slack.",
    ),
    rule(
      T_IDLE,
      code(javaSnippet(IDLE, "pause")) +
        `<p>Empty passes are counted; past each limit it steps down. A pass with work starts at the top.</p>`,
      "Rule three: an idle strategy puts the three waits in order. This pause method counts the passes with no work. For the first few it spins, with the spin-wait hint, which JEP 285, delivered in Java 9, calls “a pure hint”, so the call may do nothing. Then it yields. Then it parks for a short time. A pass that finds work calls reset and starts again at the top. The two limits are yours to tune against your budget and your cores. The model only shows the steps, and its check tests the steps, not the speed.",
    ),
    rule(
      T_SHAPE,
      `<p>With hyper-threading, one core shows two CPUs that share it.</p>` +
        `<p>“If you have hyper-threading enabled, this will use one CPU and leave it's twin CPU unused.”</p>` +
        SRC_JTA +
        `<p>On two sockets, each has its own memory; the other's is slower. The JDK's NUMA option works “by increasing the application's use of lower latency memory”.</p>` +
        SRC_JDK,
      "Rule four: know the shape of the machine. With hyper-threading, one physical core shows up as two CPUs, and the two share that core. The affinity library has a call to reserve a whole core, and its README says this “will use one CPU and leave it's twin CPU unused”. So do not put a second hot thread on the twin. Memory has a shape too. On a box with two sockets, each socket has memory of its own, and a thread should use the memory near its core. The Java documentation says the NUMA option works “by increasing the application's use of lower latency memory”.",
    ),
    rule(
      T_SLEEP,
      `<p>An idle core drops into a sleep state to save power. Waking takes time.</p>` +
        `<p>The kernel lists each state's exit latency: the time “to start executing the first instruction after a wakeup from that state”.</p>` +
        SRC_IDLE +
        `<p>A spinning core never sleeps. Our guidance: cap the deepest state on the hot cores.</p>`,
      "Rule five: processor sleep states. An idle core drops into a sleep state to save power. Deeper states save more power and, as a rule, take longer to leave. The Linux kernel documents each state's exit latency, the time “to start executing the first instruction after a wakeup from that state”. A core that spins never sleeps, but a core whose thread parks may. The kernel has settings that make its idle drivers “discard all of the idle states deeper than idle state” a limit you choose. Our guidance: cap the deepest state on the hot cores, and measure the wake-up before you trust it.",
    ),
    rule(
      T_VIRTUAL,
      `<p>Virtual threads, final in Java 21, come with a warning:</p>` +
        env(
          "note",
          "“Virtual threads are not faster threads — they do not run code any faster than platform threads. They exist to provide scale (higher throughput), not speed (lower latency).”",
        ) +
        `<p>The scheduler also “does not maintain affinity between a virtual thread and any particular platform thread”.</p>` +
        SRC_444,
      "Rule six: no virtual threads on the hot path. JEP 444 delivered virtual threads in Java 21: “Virtual threads are not faster threads — they do not run code any faster than platform threads. They exist to provide scale (higher throughput), not speed (lower latency).” The scheduler also “does not maintain affinity between a virtual thread and any particular platform thread”, so on our reading you cannot give one a core. JEP 491, delivered in Java 24, set out to “eliminate nearly all cases of virtual threads being pinned to platform threads”. That is a different pinning, a virtual thread stuck to its carrier, and it does not change the advice.",
    ),

    example(
      "The scheduler moves the thread",
      `<p>Suppose an unpinned engine thread handles 1,000 orders a second. Twice a second the scheduler moves it, and each move costs 40 µs.</p>` +
        `<p>So 2 orders in 1,000 pay 40 µs: 13 times the 3 µs headroom. The 99.9th percentile is now over 40 µs, the line our budget is set on.</p>` +
        `<p>Pinned and isolated, it is never moved.</p>`,
      "Our first case is a latency spike every time the scheduler moves the thread. Suppose an unpinned engine thread handles 1,000 orders a second. Twice a second the scheduler moves it, and each move costs 40 microseconds of cold cache and rescheduling. These numbers are made up. So two orders in a thousand pay 40 microseconds, which is thirteen times the three microsecond headroom. Two in a thousand is more than the 99.9th percentile leaves out, so that percentile is now over 40 microseconds, the line our budget is set on, and the average hides it. Pinned and isolated, the thread is never moved.",
    ),
    example(
      T_LAYOUT,
      `<p>Suppose 8 cores, hyper-threading off, all spinning: the operating system's work has nowhere to run but on a spinner.</p>` +
        table(
          2,
          "Our layout for 8 cores.",
          ["Core", "Runs"],
          [
            ["0", "OS, interrupts, logging"],
            ["1", "engine thread, spinning"],
            ["2", "gateway thread, spinning"],
            ["3", "network poller, spinning"],
            ["4–7", "JVM helpers, other work"],
          ],
        ) +
        `<p>Our guidance: keep each hot core to one thread; housekeeping shares the rest.</p>`,
      "Our second case is a box with every core spinning. Suppose eight cores with hyper-threading off, and a thread spinning on each. The operating system still has interrupts, timers, logging, and the JVM's helper threads for compiling and collecting. With every core taken, that work runs on a spinner, and the spinner stalls. So lay the box out on purpose. Core zero keeps the operating system, interrupts and logging. Cores one, two and three run the engine, the gateway and the network poller, each spinning. Cores four to seven take the JVM's helper threads and other work. Keep each hot core to one thread.",
    ),

    questionSlide({
      id: "jl8-pinned-not-alone",
      heading: "Pinned, still disturbed",
      stem: "A hot thread is pinned to core 3, but the scheduler still runs other tasks on core 3. What is missing?",
      options: [
        "A higher thread priority",
        "Isolating core 3",
        "A second pinned thread",
        "A deeper sleep state",
      ],
      answer: 1,
      why: "Pinning keeps the thread on its core. It does not keep other tasks off that core. Isolating the core from the scheduler does. A higher priority only changes who wins on a shared core.",
      say: "A hot thread is pinned to core 3, but the scheduler still runs other tasks on core 3. What is missing? Tap the answer you think is right.",
      teaches: heading("Rules", T_PIN),
    }),
    questionSlide({
      id: "jl8-how-to-wait",
      heading: "How to wait",
      stem: "The gateway must answer within the 3 microsecond headroom, and a core is free to burn. How should it wait for work?",
      options: [
        "Park for a microsecond",
        "Sleep for a millisecond",
        "Block on a lock",
        "Spin on the ring",
      ],
      answer: 3,
      why: "Spinning reacts at once and costs a whole core, which the question says is free. Parking, sleeping and blocking free the core, but the wake-up goes through the kernel, and a timed sleep can end 50 µs late or more, far over 3 µs.",
      say: "The gateway must answer within the 3 microsecond headroom, and a core is free to burn. How should it wait for work? Tap the answer you think is right.",
      teaches: heading("Rules", T_WAIT),
    }),
    questionSlide({
      id: "jl8-hyperthread-twin",
      heading: "The twin CPU",
      stem: "CPUs 2 and 3 share one hyper-threaded core; the engine thread spins on CPU 2. Where does the busy gateway thread go?",
      options: [
        "On CPU 3, to share the cache",
        "On CPU 2 as well",
        "On a different core",
        "Wherever the OS puts it",
      ],
      answer: 2,
      why: "Two busy threads on one core slow each other, and sharing the cache does not pay for that. Give the gateway a different core.",
      say: "CPUs 2 and 3 share one hyper-threaded core; the engine thread spins on CPU 2. Where does the busy gateway thread go? Tap the answer you think is right.",
      teaches: heading("Rules", T_SHAPE),
    }),
    questionSlide({
      id: "jl8-virtual-loop",
      heading: "A virtual loop",
      stem: "A team moves the engine's decision loop onto a virtual thread, hoping to cut latency. What is wrong with that?",
      options: [
        "They give scale, not speed",
        "They need a special collector",
        "They always pin the core",
        "Nothing: they are faster",
      ],
      answer: 0,
      why: "JEP 444 says virtual threads are not faster threads: they exist to provide scale, not speed. And the scheduler may run one on a different platform thread each time, so it cannot be given a core of its own.",
      say: "A team moves the engine's decision loop onto a virtual thread, hoping to cut latency. What is wrong with that? Tap the answer you think is right.",
      teaches: heading("Rules", T_VIRTUAL),
    }),
    questionSlide({
      id: "jl8-eight-cores",
      heading: "Logging on eight cores",
      stem: "Which core on our 8-core layout runs logging, away from the hot threads?",
      options: [
        "Core 1, with the engine",
        "Core 2, with the gateway",
        "Core 3, with the poller",
        "Core 0, with the OS",
      ],
      answer: 3,
      why: "Core 0 is left to the operating system, its interrupts and logging. A log write on a hot core could stall the thread that spins there. The JVM's helper threads share cores 4 to 7.",
      say: "Which core on our 8-core layout runs logging, away from the hot threads? Tap the answer you think is right.",
      teaches: heading("Cases", T_LAYOUT),
    }),
  ],
};

export default deck;
