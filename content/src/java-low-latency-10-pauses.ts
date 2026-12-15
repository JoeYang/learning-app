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
 * Session 10 of the Java for low-latency trading course: pauses that are not the collector.
 * Principle: the JVM and the operating system have other pauses, and they show up only in the
 * tail. Rules: safepoints, class loading on first use, logging and disk on the hot thread, page
 * faults and touching memory first, and how to see each one in the logs. Cases: Evan Jones's four
 * month bug, what the JDK says about it today, and a log write on the hot thread. The idea is
 * charged to the budget row "Headroom for the tail". Every fact is in
 * `java-low-latency/sources-09-10.md`; the Java is in `java/lowlatency/pauses`.
 */

const STARTUP = "lowlatency/pauses/Startup.java";

const SRC_JONES = `<span class="small">Evan Jones, 2015</span>`;
const SRC_WAKART = `<span class="small">Nitsan Wakart, 2015</span>`;

const deck: DeckSource = {
  id: "java-low-latency-10-pauses",
  version: 1,
  title: "Pauses that are not the collector",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 10. The collector is the pause everyone knows. The JVM and the operating system have others, and they show up only in the tail: safepoints, class loading, disk and logging, page faults, and Evan Jones's four month bug. Facts are from the sources named.",
      "Welcome to session ten, on pauses that are not the collector. The collector is the pause everyone knows. The JVM and the operating system have others, and they show up only in the tail. This session covers safepoints, class loading, disk and logging, page faults, and how to see each one in the logs. Then three cases, among them Evan Jones's four month bug, and five questions to close the session.",
    ),

    principle(
      "The pause everyone knows",
      `<p>Session 3 showed why the collector pauses. It is not the only stop.</p>` +
        env(
          "note",
          `“Garbage collection is the most well known reason the JVM pauses an application, but there are many others”<br>${SRC_JONES}`,
        ) +
        `<p class="small">Charged to the row Headroom for the tail, 3 µs. The budget table is made up.</p>`,
      "Session three showed why the collector pauses, and what to do about it. But the collector is not the only thing that stops a Java program. Evan Jones, who helped maintain a service at Twitter, wrote in 2015: “Garbage collection is the most well known reason the JVM pauses an application, but there are many others”. This session charges its idea to the row Headroom for the tail, three microseconds, in our made-up budget table. A stop of just three milliseconds is a thousand times that row.",
    ),
    principle(
      "They live in the tail",
      `<p>${hl("The JVM and the OS have other pauses, and they show up only in the tail.")}</p>` +
        `<p>Jones's chart of collection pauses: “a few instances a day have pauses greater than 200 milliseconds, and sometimes as high as 500-700 ms.”</p>` +
        `<p>Our guidance: find each one in a log. Remove it, or move it off the hot thread.</p>`,
      "These other pauses are rare, so they live in the tail. Jones's chart of collection pauses on one service shows it: a few instances a day had pauses greater than two hundred milliseconds, and sometimes as high as five hundred to seven hundred. A stop that comes once an hour moves no average. It sets the worst orders of the day. So the principle: the JVM and the operating system have other pauses, and they show up only in the tail. Our guidance: find each one in a log, then remove it, or move it off the hot thread.",
    ),

    rule(
      "Safepoints: the slowest sets the pause",
      `<p>At a safepoint every thread running Java code stops, until the last has arrived and the work is done. A thread in native code runs on, and stops if it returns to Java.</p>` +
        env(
          "note",
          `“Java threads which take a long time to get to a safepoint can delay many other threads.”<br>${SRC_WAKART}`,
        ) +
        `<p>Suppose 8 threads. Seven arrive in 5 µs. One takes 2 ms. The seven wait about 2 ms, plus the work.</p>`,
      "At a safepoint, every thread that runs Java code stops, so that the JVM can do work that needs a still world. A thread in native code can run on, and stops only if it returns to Java. Nitsan Wakart's 2015 list of such work includes class redefinition, heap dumping and some collector phases. The stop lasts until the last thread has arrived and the work is done. In his words, “Java threads which take a long time to get to a safepoint can delay many other threads.” Suppose eight threads: seven arrive in five microseconds, one takes two milliseconds, and the seven wait about two milliseconds, plus the work. Since Java 10, JEP 312 can stop single threads for some work; global safepoints remain.",
    ),
    rule(
      "Class loading on first use",
      code(javaSnippet(STARTUP, "preload")) +
        `<p>A class is initialised at its first use, and loaded then or earlier. Our guidance: do it at start-up, for every class of the hot path.</p>`,
      "A class is initialised at its first use, and loaded then or earlier. The language specification says a class will be initialized “immediately before the first occurrence of any one of the following”: an instance is created, a static method is invoked, or a static field is used. JEP 483 calls the JVM's start-up work “on demand, lazily, just in time.” So the first cancel of the day may pay for a class, at the open. Our guidance: initialise every class of the hot path at start-up, by name. The class load log of a training run gives the list. Leave out the hidden classes of lambdas, whose names hold a forward slash: no name can load them.",
    ),
    rule(
      "Logging and disk on the hot thread",
      `<p>A write to disk can wait for the disk. So can the thread that writes.</p>` +
        env(
          "note",
          `“on rare occasions, writing to memory that is a memory mapped file on Linux will block, waiting for disk writes to complete”<br>${SRC_JONES}`,
        ) +
        `<p>JVM logging is synchronous by default; Java 25 has -Xlog:async.</p>` +
        `<p>Our guidance: the hot thread copies a record into memory. Another thread writes it.</p>`,
      "Disk is the next cause. Evan Jones found that, on rare occasions, writing to a memory mapped file on Linux will block, waiting for disk writes to complete. He also suspected plain log writes: if collector threads write to a log with the write system call, that could occasionally block for hundreds of milliseconds. The Java 25 manual says that logging is synchronous by default, so each message is written when the logging call is made. It also offers asynchronous logging. Our guidance for your own logs: the hot thread copies a record into memory, and another thread writes it.",
    ),
    rule(
      "Page faults: touch memory first",
      code(javaSnippet(STARTUP, "touch")) +
        `<p>The OS gives a page when it is first touched. Touch every page before the open; for the heap, -XX:+AlwaysPreTouch.</p><p>Put a mapped ring on tmpfs, not on disk: there a write can block, even with mlock (Jones).</p>`,
      "Memory has the same first-use cost. The operating system gives a process a page of memory when it first touches it, and that first touch is a page fault. The Java 25 manual says that by default all pages are committed as the application uses the heap space. The AlwaysPreTouch flag asks the VM to touch every page of the heap before handing memory out. For memory you map yourself, this code touches one byte of every page at start-up, and writes back what it read. But put a mapped ring on a memory file system, not on a disk. Evan Jones found that writes to a file on disk can block, even when the pages are locked in memory, and his only workaround was the memory file system, or no mapped file at all.",
    ),
    rule(
      "See each one in the logs",
      table(
        1,
        "Where each pause shows.",
        ["Pause", "Look at"],
        [
          ["Safepoint", "-Xlog:safepoint, Reaching safepoint"],
          ["Class loading", "-Xlog:class+load, the first load"],
          ["Collector off CPU", "-Xlog:gc+cpu, Real over User plus Sys"],
          ["Page fault", "the fault counts of the process"],
        ],
      ) +
        `<p>Since Java 9, JEP 158 and JEP 271 put JVM logging behind -Xlog.</p>`,
      "How do you see each one? For safepoints, use the safepoint log. On Java 25 each line splits the stop into reaching the safepoint, at the safepoint, and leaving it. Our reading: reaching is the wait for the slowest thread. For class loading, the class load log prints each class as it loads. For a collector that had to wait, add the CPU times of the collector log: when the real time is above user plus system, its threads were off the CPU, blocked, often on a disk, or not scheduled. For page faults, read the fault counts of the process. Since Java 9, JEP 158 and JEP 271 put JVM logging behind one option, Xlog.",
    ),

    example(
      "The four month bug",
      `<p>Twitter, 2014. One collection: real 0.77 s, user 0.36 s, system 0.01 s. Collector threads normally use more CPU time than that.</p>` +
        `<p>“This suggests the kernel has blocked the GC threads for some reason.”</p>` +
        `<p>The clue: “no pauses? SSD. Pauses? magnetic disk.” The cause: statistics that the JVM keeps in a memory mapped file.</p>` +
        SRC_JONES,
      "The first case is in Evan Jones's own words. At Twitter, in December 2014, a collection took seven hundred and seventy milliseconds of real time, but only three hundred and seventy of user and system time. A parallel collection should use more CPU time than that. He wrote: “This suggests the kernel has blocked the GC threads for some reason.” The clue came from hardware. In his words, “no pauses? SSD. Pauses? magnetic disk.” The cause: the JVM keeps statistics in a memory mapped file, and it modifies them during collections and safepoints. He spent four months on it.",
    ),
    example(
      "The fix, and the JDK today",
      `<p>His fix: “add the -XX:+PerfDisableSharedMem JVM flag”. The price: it “will break tools that read this file, like jstat”.</p>` +
        table(
          2,
          "Checked in December 2026; kernels with JDK 17.",
          ["Question", "Answer"],
          [
            ["The JDK bug", "Won't Fix, 2019"],
            ["Flag in Java 25", "still there"],
            ["Kernel 3.2", "stalls seen"],
            ["Kernel 4.14", "stalls seen"],
            ["Kernel 5.10", "none seen"],
          ],
        ) +
        `<p>Our guidance: test your own kernel.</p>`,
      "The second case asks whether the JDK has changed since. Jones's fix was the PerfDisableSharedMem flag, and its price: this will break tools that read the file, like jstat. The bug that was filed about it, JDK 8076103, was closed in 2019 as Won't Fix. The flag is still in Java 25, off by default. A later test in the repository of the user simonis found stalls on Linux kernels 3.2 and 4.14, even with JDK 17, and none on 5.10. It also found a fix that keeps the tools working: put the directory of the statistics file in memory. So whether you are hit depends on kernel and disk. Our guidance: test your own.",
    ),
    example(
      "A log write on the hot thread",
      `<p>Suppose the hot thread writes a log line for each order, straight to a file. Once, one write waits 20 ms.</p>` +
        `<p>That is 20,000 µs: about 6,700 times the 3 µs of headroom. Every order behind it waits too.</p>` +
        `<p>Our guidance: copy the line into memory. If that is full, drop a diagnostic line and count it. Records you must keep go to the journal: session 12.</p>`,
      "The third case is our own. Suppose the hot thread writes one log line for each order, straight to a file. Most writes are fast. Once, the disk stalls, and one write waits twenty milliseconds. That is twenty thousand microseconds, about six thousand seven hundred times the three microseconds of headroom, and every order behind it waits too. Our guidance: the hot thread copies the line into memory, and another thread writes it. If the memory is full, a diagnostic line is dropped and counted, as the asynchronous logging of Java does by default. Records that you must keep, such as an order audit trail, are not log lines. They go to the journal, in session twelve, sized for the worst burst.",
    ),

    questionSlide({
      id: "jl10-slowest-thread",
      heading: "Waiting for a thread",
      stem: "Seven threads reach a safepoint in 5 µs. The eighth takes 12 ms to arrive. How long are the seven stopped?",
      options: [
        "About 5 µs",
        "At least 12 ms",
        "About 6 ms, the average",
        "Only as long as the work",
      ],
      answer: 1,
      why: "The stop lasts until the last thread has arrived and the work is done, so the slowest thread sets the pause: at least 12 ms. An average has no meaning here, and the work comes after the wait.",
      say: "Seven threads reach a safepoint in five microseconds. The eighth takes twelve milliseconds to arrive. How long are the seven stopped? Tap the answer you think is right.",
      teaches: heading("Rules", "Safepoints: the slowest sets the pause"),
    }),
    questionSlide({
      id: "jl10-first-cancel",
      heading: "The first cancel",
      stem: "The first cancel of the day takes 4 ms. Later cancels take 4 µs. The class load log shows a class loading just then. What fixes it?",
      options: [
        "Pin the hot thread to a core",
        "Raise the heap size",
        "Log less often",
        "Load the class at start-up",
      ],
      answer: 3,
      why: "A class is initialised at its first use, so the first cancel paid for it. Initialising every class of the hot path at start-up moves that cost before the open. A core, a heap size or a log level does not change when a class loads.",
      say: "The first cancel of the day takes four milliseconds. Later cancels take four microseconds. The class load log shows a class loading just then. What fixes it? Tap the answer you think is right.",
      teaches: heading("Rules", "Class loading on first use"),
    }),
    questionSlide({
      id: "jl10-first-lap",
      heading: "The first lap",
      stem: "A warm engine maps a new 64 MB ring file in memory. Its first lap is slow, later laps fast. What is the likely cause?",
      options: [
        "The collector runs during lap one",
        "The loop is not compiled yet",
        "Each page faults on first touch",
        "The ring is too small",
      ],
      answer: 2,
      why: "The engine is warm, so the loop is compiled. The first touch of each page is a page fault, which the later laps do not pay. Touching every page at start-up moves it before the open.",
      say: "A warm engine maps a new sixty four megabyte ring file in memory. Its first lap is slow, later laps fast. What is the likely cause? Tap the answer you think is right.",
      teaches: heading("Rules", "Page faults: touch memory first"),
    }),
    questionSlide({
      id: "jl10-real-over-cpu",
      heading: "Real time over CPU time",
      stem: "A collection took 0.77 s of real time. Its threads used 0.36 s of user time and 0.01 s of system time. What does it point to?",
      options: [
        "The threads were blocked",
        "The collector needs more threads",
        "The heap is too small",
        "The clock is wrong",
      ],
      answer: 0,
      why: "Collector threads normally use more CPU time than the real time. Less means that they were off the CPU: Jones found the kernel blocking them. More threads or a bigger heap would not explain missing CPU time.",
      say: "A collection took point seven seven seconds of real time. Its threads used point three six seconds of user time and point zero one seconds of system time. What does it point to? Tap the answer you think is right.",
      teaches: heading("Cases", "The four month bug"),
    }),
    questionSlide({
      id: "jl10-hot-log",
      heading: "The log on the hot thread",
      stem: "The hot thread logs each order to a file. Once an hour a write waits 20 ms. Which change takes the disk off the hot thread?",
      options: [
        "Buy a faster disk for the logs",
        "Flush after every line",
        "Hand lines to a writer thread",
        "Write bigger blocks",
      ],
      answer: 2,
      why: "A faster disk or bigger blocks make a stall rarer or shorter, but the hot thread still waits for the disk. Only a hand-off through memory to another thread removes the disk from its path. Flushing every line adds waits.",
      say: "The hot thread logs each order to a file. Once an hour a write waits twenty milliseconds. Which change takes the disk off the hot thread? Tap the answer you think is right.",
      teaches: heading("Cases", "A log write on the hot thread"),
    }),
  ],
};

export default deck;
