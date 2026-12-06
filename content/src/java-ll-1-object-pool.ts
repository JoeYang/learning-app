import {
  code,
  env,
  figure,
  hl,
  questionSlide,
  slide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { ENGINE, TRACK, VOICE, javaSnippet } from "./java-ll/common";

const POOL = "lowlatency/pool/ObjectPool.java";
const ORDER = "lowlatency/pool/PooledOrder.java";

/** The free stack: slots 0 to 2 hold objects, slots 3 and 4 have been handed out. */
const STACK = `<svg viewBox="0 0 400 78" width="400" role="img" aria-label="A row of five slots. The first three hold free objects, the last two are empty. An arrow marks the top of the stack above the fourth slot.">
<rect class="part on" x="2" y="30" width="72" height="30"/><text x="38" y="50" text-anchor="middle">free</text>
<rect class="part on" x="78" y="30" width="72" height="30"/><text x="114" y="50" text-anchor="middle">free</text>
<rect class="part on" x="154" y="30" width="72" height="30"/><text x="190" y="50" text-anchor="middle">free</text>
<rect class="part" x="230" y="30" width="72" height="30"/><text x="266" y="50" text-anchor="middle">out</text>
<rect class="part" x="306" y="30" width="72" height="30"/><text x="342" y="50" text-anchor="middle">out</text>
<text x="228" y="14" text-anchor="middle">top: 3</text><line class="heavy" x1="228" y1="20" x2="228" y2="64"/>
</svg>`;

const deck: DeckSource = {
  id: "java-ll-1-object-pool",
  version: 2,
  title: "Object pool: a zero-allocation hot path",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "A pool hands out objects that were made at start-up, so the hot path never allocates. When it pays, how to build one, and how it goes wrong.",
      "Welcome to session one of five on Java for low-latency trading. This one is about the object pool, a way to keep allocation off the hot path. We will look at why allocation still costs you, and when escape analysis makes a pool pointless. Then we build a pool that one thread owns, see why it resets on release, and meet the three ways a pool goes wrong. Five short questions along the way will check you.",
    ),
    slide(
      "What allocation still costs",
      table(
        1,
        "Where the cost of an allocation lands.",
        ["Cost", "Why a fast allocator does not remove it"],
        [
          ["Cache", "New memory pushes out the lines that hold your hot data"],
          [
            "Collections",
            "A higher allocation rate fills the young generation sooner",
          ],
          [
            "Barriers and stalls",
            "Low-pause collectors charge on reference access, and stall if allocation outruns them",
          ],
          ["Tail latency", "The rare pause lands on the order that mattered"],
        ],
      ),
      "Allocation in Java is cheap. In the thread-local allocation buffer it is a pointer bump and a few instructions. So why keep it off the hot path? First, cache. Every new object lands in memory you have not touched, and a stream of them pushes out the cache lines that hold your order book. Second, collections. The higher your allocation rate, the sooner the young generation fills and a collection runs. Third, low-pause collectors such as ZGC keep their pauses under a millisecond, but they pay in barriers on reference access, and in stalls if allocation outruns the collector. Fourth, tail latency. You do not care about the average pause. You care about the one that lands on the order that mattered.",
    ),
    slide(
      "Has the JIT already removed it?",
      env(
        "definition",
        `${hl("Scalar replacement")}: when C2 proves that an object never escapes the compiled code, it keeps the fields in registers, and the allocation vanishes.`,
        { number: 1, title: "Escape analysis" },
      ) +
        env(
          "warning",
          "A pool stores every object in a long-lived array, so every object escapes. Pooling what C2 could have removed makes the code slower.",
        ) +
        `<p>It gives up when the object reaches a call that is not inlined, is stored in the heap, or sits in code too big to inline. Arrays over 64 elements usually stay.</p>`,
      "Before you pool anything, ask whether the JIT has already removed the allocation. When C2 can prove that an object never escapes the compiled method, it uses scalar replacement. The fields live in registers, and the allocation vanishes. A small order object that is created, read and dropped inside one inlined method is exactly that case. Pooling it would make things worse, because storing it in a long-lived array makes it escape. Escape analysis is not magic, though. It gives up when the object reaches a call that is not inlined, when it is stored in the heap, or when the code around it is too big to inline. By default it also refuses arrays of more than 64 elements. So measure. Look at allocation with a profiler such as Java Flight Recorder before you add a pool.",
    ),
    questionSlide({
      id: "pool-1-escape",
      heading: "Pool it, or not?",
      stem: "A method makes a small order object, reads two of its fields, and drops it. C2 has inlined everything around it. What do you do about the allocation?",
      options: [
        "Pool it, so that the collector never sees it",
        "Leave it: C2 may already have removed it",
        "Mark the class final, which stops it being allocated",
      ],
      answer: 1,
      why: "If the object does not escape the compiled code, scalar replacement keeps its fields in registers and nothing is allocated. A pool would store it in a heap array and make it escape. Measure allocation with a profiler before you pool.",
      say: "A method makes a small order object, reads two of its fields, and drops it. C2 has inlined everything around it. What do you do about the allocation? Tap the answer you think is right.",
    }),
    slide(
      "The shape of a pool",
      figure(
        STACK,
        1,
        "The free stack: acquire pops from the top, and release pushes back.",
      ) +
        steps([
          "At start-up, make every object once.",
          "Acquire: pop the top object.",
          "Release: reset it, push it back.",
          "One thread owns it: no lock, no CAS.",
        ]),
      "The pool is a stack in an array. At start-up you make every object once and fill the array. Acquire pops the object at the top. Release resets the object and pushes it back. Because it is a stack, the object you released last is the one you get next, and it is the one most likely to still be in cache. And because one thread owns the pool, there is no lock and no compare and swap. It is just an integer index. If the pool is empty, it throws. It does not quietly allocate, because an empty pool means a leak, and you want to hear about that.",
    ),
    slide(
      "Acquire",
      code(javaSnippet(POOL, "acquire")) +
        `<p>No allocation, no lock. Empty means a leak, so it throws.</p>`,
      "Here is acquire. If the top index is zero, the pool is empty and it throws. Otherwise it decrements the index, takes the object at that slot, marks it as out of the pool, and returns it. That is all. There is no new, no lock and no loop. The cost is one array read and two small writes. The mark on the object is what lets release and the accessors catch mistakes, as we will see in a moment.",
    ),
    slide(
      "Reset on release",
      code(javaSnippet(ORDER, "reset")) +
        env(
          "note",
          "Reset when the object goes back, so that the pool holds only blank objects and an idle object keeps no message alive.",
        ),
      "Reset on release. This is the reset method of the pooled order. Every field goes back to its blank value, and the reference field goes back to null. Doing it at release time gives you an invariant: everything that sits in the pool is blank. It also means that an idle object cannot keep a large message alive. The danger is the field you forget. A forgotten field is stale data from the last user, and the compiler will not catch it. Add a field to the class, and you must add a line to reset. A test can check it: fill every field, release, and compare with a new object.",
    ),
    questionSlide({
      id: "pool-2-reset",
      heading: "A field that was not reset",
      stem: "A pooled order is released without clearing its attachment, a reference to a large message. What goes wrong?",
      options: [
        "The pool reports a double release on the next acquire",
        "The collector clears the fields of idle pooled objects",
        "The JIT throws away the compiled release method at once",
        "The next user sees stale data, the message stays alive",
      ],
      answer: 3,
      why: "Nothing clears a pooled object for you. The next user reads the previous user's data, and the idle object keeps the large message reachable, so it cannot be collected.",
      say: "A pooled order is released without clearing its attachment, a reference to a large message. What goes wrong? Tap the answer you think is right.",
    }),
    slide(
      "Risk one: the leak",
      code(javaSnippet(POOL, "leak")) +
        env(
          "warning",
          "A leak is an acquire with no release: an early return, an exception, a forgotten handoff.",
        ),
      "The first risk is the leak. Something acquires an object and never releases it. It might be an early return, an exception thrown between acquire and release, or a handoff to another component that forgets. A fixed size pool turns the leak into a visible failure, because sooner or later it is empty and acquire throws. Do not fix that by falling back to allocation. That hides the leak and brings the garbage collector back. Instead, count what is out, and check the count against what the owners legitimately hold, such as the resting orders in a book. Expect zero only for objects that live no longer than a batch, and at the end of every test. Where the lifetime is local, release in a finally block.",
    ),
    questionSlide({
      id: "pool-3-leak",
      heading: "The pool is empty",
      stem: 'At 10:41 a pool of 4,096 orders throws "pool exhausted". It has been fine all morning. What is the likeliest cause?',
      options: [
        "The pool is too small for the busy day, so double its size",
        "The collector is behind, so objects are slow to come back",
        "Some path acquires but never releases: check early returns",
      ],
      answer: 2,
      why: "A pool that drains slowly leaks. Doubling it only delays the failure. The collector plays no part in a pool: objects return only when your code releases them.",
      say: "At ten forty one, a pool of four thousand and ninety six orders throws pool exhausted. It has been fine all morning. What is the likeliest cause? Tap the answer you think is right.",
    }),
    slide(
      "Risk two: double release",
      code(javaSnippet(POOL, "release")) +
        `<p>A double release pushes one object twice, so two callers get the same object. The flag turns that into an exception.</p>`,
      "The second risk is the double release. If the same object is pushed twice, the next two callers both receive it, and they silently overwrite each other's orders. That is the worst kind of bug: no exception, wrong data. The cure is a flag on the object. Release checks it first. If the object is already in the pool, it throws. Otherwise it resets the object, sets the flag, and pushes. Acquire clears the flag. The check costs one field read, and it turns a silent corruption into a loud failure at the place of the mistake.",
    ),
    slide(
      "Risk three: use after release",
      code(javaSnippet("lowlatency/pool/Pooled.java", "guard")) +
        env(
          "note",
          "The flag cannot see a stale reference once the object is acquired again: it is live, and the old holder looks the same as the new one.",
        ),
      "The third risk is use after release. A caller releases an object, then keeps using its reference. Every accessor of the pooled object calls this guard. If the object is in the pool, it throws. So a read or a write between release and the next acquire fails at once. But be honest about the limit. Once someone else has acquired the same object, it is live again, and the flag cannot tell the old holder from the new one. Two parts of the code now share one order. Only discipline catches that: a single owner for each object, and release as the last use. Some teams switch these checks on in tests and keep them off in production.",
    ),
    questionSlide({
      id: "pool-4-stale",
      heading: "A stale reference",
      stem: "A caller releases an order. The pool hands the same object to a second caller. The first caller then writes to its old reference. What does the use-after-release flag do?",
      options: [
        "Nothing: the flag is clear, the object being live again",
        "Throws on the write, because the object was released by then",
        "Throws when the second caller next reads the object",
        "Resets the object, so the write is lost harmlessly",
      ],
      answer: 0,
      why: "The flag records only whether the object is in the pool. After the second acquire it is out, so every access passes. The two holders now share one object, and the flag cannot see it.",
      say: "A caller releases an order. The pool hands the same object to a second caller. The first caller then writes to its old reference. What does the use after release flag do? Tap the answer you think is right.",
    }),
    slide(
      "When not to pool",
      table(
        2,
        "Cases where a pool does not pay.",
        ["Case", "Why"],
        [
          [
            "Objects that stay inside one inlined method",
            "Escape analysis already removes them",
          ],
          [
            "Objects that many threads share",
            "The pool needs a lock or compare and swap, which can cost more than it saves",
          ],
          ["Objects of many sizes", "One pool for each size, or waste"],
          [
            "Short-lived garbage in a quiet young generation",
            "A young collection pays for survivors, not for garbage",
          ],
        ],
      ),
      "When not to pool. Do not pool objects that stay inside one inlined method, because escape analysis already removes them. Do not pool objects that many threads share. The pool then needs a lock or compare and swap, and that can cost more than the allocation it saves. Do not pool objects of many sizes; you end up with one pool for each size, or with waste. And remember how a copying young collector works: its cost follows the number of survivors, not the amount of garbage. Dead short-lived objects are nearly free to collect. A pool makes objects live for ever, so they get promoted to the old generation. Storing a young reference into an old object takes the slow path of the write barrier, and the card it dirties is scanned at every young collection, which lengthens the pauses. Pool where you have measured a problem, and not before.",
    ),
    questionSlide({
      id: "pool-5-when",
      heading: "Which one to pool?",
      stem: "Which of these is the best candidate for a pool?",
      options: [
        "A message object that is made and dropped inside one inlined method",
        "A buffer that three threads fill and drain between them",
        "Messages of every size, produced by a text parser",
        "Fixed-size order objects handed between calls, on one thread",
      ],
      answer: 3,
      why: "One thread, one fixed size, and objects that cross a call that is not inlined, so they escape. The first would be removed by escape analysis, the second needs synchronisation, and the third has no single size to pool.",
      say: "Which of these is the best candidate for a pool? Tap the answer you think is right.",
    }),
    slide(
      "What to take away",
      steps([
        "Measure allocation first. C2 may have removed it.",
        "Make every object at start-up. Never grow.",
        "Reset on release, every field, every reference.",
        "One thread owns the pool.",
        "Count what is out, and compare it with what is held.",
        "Guards in tests: double release, use after release.",
      ]),
      "To take away. Measure allocation first, because C2 may have removed it. Make every object at start-up, and never grow the pool. Reset on release, every field and every reference. Let one thread own the pool. Count what is out, and compare it with what is held. And keep the guards for double release and use after release, at least in your tests. In the next session we use the same idea of fixed offsets and no copying, to read messages straight from a buffer.",
    ),
  ],
};

export default deck;
