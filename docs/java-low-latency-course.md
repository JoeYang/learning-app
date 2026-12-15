# Java for low-latency trading

*Course outline · 25 sessions in 5 parts*

For a Java developer who builds applications on a trading platform, knows C++ low-latency work, and wants the Java version of that discipline: the concepts, where each is used, and what goes wrong.

## How each session works

- Three bursts of 5 to 10 minutes, made for a phone.
- Each burst opens with a quiz, so you read looking for answers.
- Each burst ends with one thing to explain out loud, with a model answer.
- Each session ends with a recall quiz for the next day.
- Numbers are measured, and each session says what was not checked.

## The order

Memory first, because most Java latency problems start as allocation. Then the JVM that runs your code, then threads, then messages and I/O, then how to measure and diagnose. Each part can be read without the later ones.

| Part | Sessions |
| --- | --- |
| 1. Data structures and memory | 1 to 8 |
| 2. The JVM under you | 9 to 13 |
| 3. Concurrency | 14 to 18 |
| 4. Messages and I/O | 19 to 22 |
| 5. Time, measurement and production | 23 to 25 |

All 25 sessions are written, one file each. Every session ends with a page that says how its claims were checked and what was not checked.

## Part 1 · Data structures and memory

### 1. HashMap on the hot path

**Concepts.** Buckets, nodes, boxing, load factor, resize, tree bins.

**Use case.** Order id to order lookup.

**Gotchas.** Capacity is not entries. Resize spikes. Iteration order.

### 2. Object layout and cache lines

**Concepts.** Object headers, compressed pointers, field alignment, arrays of references against C++ arrays of structs.

**Use case.** Sizing an order or a price level.

**Gotchas.** A list of orders is a list of pointers. Pointer chasing.

### 3. Allocation and the cost of garbage

**Concepts.** Thread-local allocation buffers, allocation rate, young and old generations, promotion.

**Use case.** A byte budget per message.

**Gotchas.** Allocation is cheap, garbage is not. Medium-lived objects such as orders are the worst case.

### 4. Hidden allocations

**Concepts.** Autoboxing, varargs, capturing lambdas, iterators, string concatenation, enum values(), streams, exceptions.

**Use case.** Reviewing a message handler for garbage.

**Gotchas.** Escape analysis is not a guarantee. Log statements allocate.

### 5. Primitive collections and open addressing

**Concepts.** Linear probing, load factor, sentinels; Agrona, fastutil, Eclipse Collections; primitive lists, sets and queues.

**Use case.** Order maps, instrument maps, id sets.

**Gotchas.** Boxing through interfaces. Cached iterators. Clustering.

### 6. Arrays, ring buffers and data locality

**Concepts.** Array-indexed lookup, struct of arrays, power-of-two ring buffers, price ladders, and where value types stand.

**Use case.** Order book levels. Per-instrument state by index.

**Gotchas.** Bounds checks. Lists of boxed numbers. An array of objects is still an array of pointers.

### 7. Object pools, flyweights and reuse

**Concepts.** Pooling, flyweights over buffers, reset discipline, ownership and lifetime.

**Use case.** Reusing order and event objects.

**Gotchas.** Use after release. A reference kept to a reused object. Pools that hurt under modern collectors.

### 8. Strings, symbols and ids without garbage

**Concepts.** String internals, CharSequence, ASCII in buffers, mapping symbols to int ids, parsing and formatting numbers in place.

**Use case.** Symbols, client order ids, FIX tag values.

**Gotchas.** substring, split and format. Builders that grow.

## Part 2 · The JVM under you

### 9. JIT compilation

**Concepts.** Interpreter, C1 and C2 tiers, profiling, inlining, megamorphic calls, deoptimisation.

**Use case.** Why the first orders are slow. Designing interfaces for the hot path.

**Gotchas.** A rare path that first runs mid-session triggers a deoptimisation. Methods too big to inline.

### 10. Warm-up

**Concepts.** Warm-up strategies, synthetic traffic, saved compiler profiles, keeping rare paths hot.

**Use case.** Being fast on the opening auction.

**Gotchas.** Warm-up that trains the wrong profile. Side effects of fake orders.

### 11. Garbage collectors

**Concepts.** Generational copying, stop-the-world against concurrent, G1, ZGC, Shenandoah, Azul C4, no-GC designs, barriers.

**Use case.** Choosing heap and collector for a gateway against an engine.

**Gotchas.** Allocation stalls. Promotion. Very large objects. Pauseless is not free.

### 12. Safepoints and JVM stalls

**Concepts.** Safepoints, time to safepoint, what triggers a global pause, page faults, huge pages, blocking log writes.

**Use case.** Explaining a 5 ms outlier when no GC ran.

**Gotchas.** Diagnostics that cause pauses, such as thread dumps and heap histograms.

### 13. Off-heap memory

**Concepts.** Direct buffers, Unsafe, Agrona buffers, the Foreign Memory API, layout by offset.

**Use case.** Message buffers, shared-memory IPC, big reference tables outside the heap.

**Gotchas.** Bounds checks, byte order, lifetime, first-touch page faults.

## Part 3 · Concurrency

### 14. The Java Memory Model

**Concepts.** Happens-before, volatile, final fields, safe publication, mapped to C++ memory orders.

**Use case.** Publishing a reference-data snapshot to the trading thread.

**Gotchas.** A data race that works until the compiler hoists a read. Double-checked locking.

### 15. Atomics, CAS and VarHandles

**Concepts.** Atomic classes, compare-and-set, ordered and lazy writes, VarHandle access modes, adders.

**Use case.** Sequence counters and lock-free state flags.

**Gotchas.** ABA. Contended CAS loops. The cost of volatile writes.

### 16. False sharing and padding

**Concepts.** Cache coherence, false sharing, @Contended, manual padding, how to detect it.

**Use case.** Producer and consumer counters in a queue.

**Gotchas.** The JVM reorders fields and defeats naive padding. Neighbouring objects.

### 17. Single writer and lock-free queues

**Concepts.** Single-writer principle, SPSC and MPSC ring buffers, Disruptor, JCTools, Agrona queues, batching, back-pressure.

**Use case.** Hand-off from a gateway thread to a strategy thread.

**Gotchas.** Wake-up latency of locks and blocking queues. Unbounded queues. Slow consumers.

### 18. Threads, cores and waiting

**Concepts.** Busy-spin, yield and park, onSpinWait, core pinning, isolated cores, NUMA, virtual threads.

**Use case.** The thread layout of a trading process.

**Gotchas.** More spinning threads than cores. JVM background threads on a pinned core. Hyperthreads.

## Part 4 · Messages and I/O

### 19. Binary codecs: SBE and FIX

**Concepts.** Flyweight codecs over buffers, SBE layouts, groups and variable data, FIX parsing without garbage.

**Use case.** Decoding market data. Encoding orders.

**Gotchas.** SBE field access order. Schema versions. Converting to String.

### 20. Networking

**Concepts.** NIO channels and selectors, direct buffers, TCP_NODELAY, busy polling, UDP multicast, Aeron, kernel bypass from Java.

**Use case.** An exchange gateway. A market-data feed handler.

**Gotchas.** Garbage from the selector. Partial reads and writes. Blocking in the hot thread.

### 21. Journals and memory-mapped files

**Concepts.** Append-only logs, mapped buffers, page cache, fsync, Chronicle Queue, Aeron Archive, replay.

**Use case.** Recording every inbound message for recovery and audit.

**Gotchas.** Page-fault stalls. Mapping cost. A full disk.

### 22. Deterministic logic on a sequencer

**Concepts.** Replicated state machines, total order, replay, snapshots, and where Java lets non-determinism in.

**Use case.** Application logic that replays identically.

**Gotchas.** Wall-clock time in business logic. Hash iteration order. Timers. Config read mid-stream.

## Part 5 · Time, measurement and production

### 23. Time and clocks

**Concepts.** nanoTime against currentTimeMillis and Instant, clock sources, monotonic against real time, exchange against local timestamps.

**Use case.** Latency timestamps. Order timestamps for reporting.

**Gotchas.** nanoTime is not wall time. Clock steps. Timestamp granularity.

### 24. Measuring latency properly

**Concepts.** Percentiles and max rather than means, HdrHistogram, coordinated omission, JMH and its traps.

**Use case.** Proving a change made the order path faster.

**Gotchas.** Benchmark loops with a warm cache. Averaging percentiles.

### 25. Finding the problem in production

**Concepts.** Flight Recorder, async-profiler, allocation profiling, GC and safepoint logs, garbage-free logging, reading a flame graph.

**Use case.** An outlier investigation from alert to cause.

**Gotchas.** Profilers with safepoint bias. Logging on the hot path. The observer effect.

---

# Session 1: HashMap on the hot path

*Java for low-latency trading · trial session · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last page is a recall quiz for the next day.

## What you will be able to explain

- What a `HashMap` is in memory and what one entry costs.
- Where it allocates and where it stalls on an order path.
- What to use instead, and the traps in those too.

All numbers are measured on OpenJDK 21. See the last page for how, and for what was not checked.

## Burst 1 · What a HashMap really is

About 7 minutes

> **Quiz first**
>
> 1. You create `new HashMap<>(1000)` and add 1,000 orders. Does it resize?
> 2. How many bytes does one `HashMap<Long, Order>` entry cost, not counting the Order?
> 3. Which C++ container is it closest to: `std::unordered_map` or `absl::flat_hash_map`?
> 4. What happens when 20 keys land in the same bucket?

### 1. Structure

A `HashMap` is an array of buckets. Each entry is its own `Node` object on the heap. Colliding entries chain as a linked list.

```text
table[i] -> Node { hash, key, value, next }
                          |     |
                          v     v
                        Long  Order
```

It has the same shape as `std::unordered_map`: node based, separate chaining. One thing is worse than C++. The node does not hold the key. It points to a separate boxed `Long`, so there is one more pointer to follow.

### 2. Sizing

- Capacity is always a power of two. The default is 16.
- The table is allocated on the first `put`, not in the constructor.
- It doubles when size goes above capacity × 0.75.

The constructor argument is **capacity, not expected entries**.

```text
new HashMap<>(1000)      // table 1024
                         // resizes at entry 769
HashMap.newHashMap(1000) // table 2048, JDK 19+
                         // no resize
// before JDK 19:
new HashMap<>((int) (n / 0.75f) + 1)
```

### 3. Memory per entry

| Piece | Bytes |
| --- | ---: |
| `Node` (header, hash, 3 references) | 32 |
| Boxed `Long` key (`Integer` is 16) | 24 |
| Table slots, 4 bytes each | 5 to 11 |
| **Total before the value** | **61 to 67** |

Measured with 1 million entries: 64 MB for `HashMap<Long, Object>`, against 25 MB for a primitive open-addressing map of the same data.

### 4. The lookup path

```text
h     = key.hashCode()
hash  = h ^ (h >>> 16)
index = hash & (capacity - 1)
```

Then it reads the table slot, then the Node, then the key object for `equals`, then your value. That is up to four dependent memory reads, and in a large map each can be a cache miss.

### 5. Collisions and trees

When a bucket gets its 9th entry, and the table has at least 64 slots, the bucket becomes a red-black tree. Lookups in it are O(log n), not O(n). Tree nodes are 56 bytes.

> **Gotcha**
>
> `Long.hashCode()` is `(int)(v ^ (v >>> 32))`. An id built as `(x << 32) | x` hashes to 0 for every x.
>
> Measured with 200,000 such ids: one bucket used, `get` took 212 ns against 6 ns for sequential ids. The tree is a safety net, not a design.

> **Say it out loud**
>
> *Why does `new HashMap<>(1000)` still resize when I add 1,000 entries?*
>
> Model answer: The argument is the table capacity, rounded up to a power of two, so 1024. The map grows when it passes 75 percent of that, which is entry 769. To hold n entries without a resize I size it for n divided by 0.75, or use `HashMap.newHashMap(n)`.

> **Answers**
>
> 1. Yes, at entry 769.
> 2. About 64 bytes: Node 32, boxed Long 24, plus the table slot.
> 3. `std::unordered_map`. Both are node based with chaining.
> 4. The bucket turns into a red-black tree once it passes 8 entries and the table has 64 or more slots.

## Burst 2 · What it costs on the hot path

About 9 minutes

> **Quiz first**
>
> 1. Which of these can allocate: `put` of a new key, `put` that overwrites, `get`, `remove`?
> 2. A map passes 1.5 million entries mid-session. Roughly how long does that one `put` take?
> 3. You size a map for 4 million orders and hold 100. What gets slow?
> 4. How could a `HashMap` keyed by an enum break replay on a sequencer?

### 6. Allocation per call

Measured bytes per call, `HashMap<Long, V>` with `long` keys:

| Call | Bytes |
| --- | ---: |
| `put`, new key | 56 |
| `put`, overwrite | 24 |
| `get` with a `long` | 24 or 0 |
| `get` with a stored `Long` | 0 |
| `remove` then `put` (order churn) | 80 |
| `m.put(k, m.get(k) + 1)` on `Map<Long, Long>` | about 66 |
| `get(new String(bytes))` from the wire | about 56 |

**Why 24 or 0.** The boxing is in the bytecode. In a simple hot loop the C2 compiler removed it. Where the compiler could not inline the call, or before warm-up, it allocated 24 bytes every time. Treat it as allocating until you have measured it.

Keys from -128 to 127 come from the `Long` cache and cost nothing. Do not let a test with small ids fool you.

> **Use case**
>
> 100,000 new orders a second × 56 bytes is 5.6 MB of garbage a second from the map alone.
>
> Nodes live as long as orders do, so the collector copies them and later promotes them. In my test, building maps of 3 million entries under default G1, each young collection paused the JVM for 70 to 110 ms.

### 7. Resize is a latency spike

One unlucky `put` pays to move every entry. Measured with no GC running:

| Entries when it resizes | That put took |
| --- | ---: |
| 49,000 | 0.3 ms |
| 197,000 | 1.1 ms |
| 786,000 | 5.6 ms |
| 1,570,000 | 13 ms |

The median put was 28 ns. A second run under G1 gave 22 ms for the last row. In the pre-sized map the worst put was 0.09 ms.

So size every hot-path map before the open, for the day's projected volume.

### 8. It never shrinks

`clear()` and `remove()` keep the table. Iteration time follows capacity plus size, not size alone.

- Iterating 100 entries in a 4 million slot table: 4.5 ms.
- The same 100 entries in a 256 slot table: 8 microseconds.
- `clear()` on the 4 million slot table: 0.9 ms.

Over-sizing is safe for `get` and `put`. It hurts if you iterate or clear on the hot path.

### 9. Iteration order is not a contract

Order follows hash codes and capacity. `Enum.hashCode()` and the default `Object.hashCode()` are identity hashes. They do not come from the value.

Measured: one extra identity-hash call at start-up changed the order of a `HashMap<Side, V>`. `String` and `Long` keys kept the same order on every run.

> **Gotcha on a sequencer**
>
> If your output order follows map iteration, for example cancelling every order in a map, a replay or a replica can emit a different order.
>
> Use `EnumMap`, an array, `LinkedHashMap`, or sort the ids before you act.

### 10. Iterators and lambdas

- A for-each over `entrySet()` creates a 32 byte iterator. C2 removed it in my hot loop. With the interpreter, or escape analysis off, it stayed.
- `computeIfAbsent` with a lambda that captures a variable: 16 bytes a call, even on a hit. Non-capturing: 0.

### 11. Key mistakes

- **Mutable keys.** Store a reusable key object, change it, and the entry is lost. `get` returned null with size still 1. Never store a flyweight as a key.
- **String keys from the wire.** Building the String to look it up allocates. Map symbol to an int id once at reference-data load, then use ids.
- **Changing the map while iterating** throws `ConcurrentModificationException`, on a best-effort basis.
- **Threads.** It is not thread safe. With a single writer you do not need `ConcurrentHashMap`. If you share a map, do it on purpose.

> **Say it out loud**
>
> *Why is `HashMap<Long, Order>` a problem on an order path?*
>
> Model answer: Three reasons. Every new order allocates a node and a boxed key, about 56 bytes, which becomes medium-lived garbage. A lookup chases up to four pointers. And if the map grows past its threshold, one put stalls for milliseconds while it moves every entry. So I pre-size it, or use a primitive open-addressing map.

> **Answers**
>
> 1. A new-key `put` always allocates. Overwrite and `get` can allocate the boxed key. `remove` has the same boxing risk and turns the node into garbage.
> 2. 13 to 22 ms in my runs, against 28 ns normally.
> 3. Iteration and `clear()`, which follow capacity.
> 4. Enum hash codes are identity hashes, so iteration order can differ between two JVMs.

## Burst 3 · What to use instead

About 7 minutes

> **Quiz first**
>
> 1. What does open addressing change about the memory layout?
> 2. A `long` to `long` map cannot return null. What does `get` return for a missing key?
> 3. You write `Map<Long, Order> m = new Long2ObjectHashMap<>()`. What did you lose?
> 4. When does a plain array beat every map?

### 12. The decision ladder

1. **Dense small ids** (instrument index, enum): an array or `EnumMap`. No hashing at all.
2. **long or int keys**: a primitive open-addressing map. Agrona `Long2ObjectHashMap` or fastutil `Long2ObjectOpenHashMap`.
3. **Cold path** (config, start-up, admin): `HashMap` is fine. Readability wins there.

### 13. Open addressing

Entries live in the arrays themselves. On a collision it probes the next slot.

```text
long[]   keys   = { 0, 1007, 0, 1003, ... }
Object[] values = { -, ord7, -, ord3, ... }
```

There is no Node and no boxed key. In C++ terms it is `absl::flat_hash_map` against `std::unordered_map`.

| Measured | HashMap | Agrona, fastutil |
| --- | --- | --- |
| Bytes per `put`, new key | 56 | 0 |
| Bytes per `get` | 24 or 0 | 0 |
| Bytes per entry at 1M | 64 | 25 |
| Random `get` at 1M entries | 34 to 42 ns | 16 to 19 ns |

The timings are rough: one noisy machine, simple loops, not a proper benchmark. The direction is reliable. The exact ratio is not.

### 14. Traps in primitive maps

- **They still resize**, and a resize rehashes everything. Pre-size them too. Agrona starts at capacity 8 with load factor 0.65.
- **Missing value.** A primitive-to-primitive map needs a sentinel, for example Agrona's `missingValue`. Pick a value that can never be real.
- **Use the concrete type.** Through a `Map<Long, V>` reference the calls take boxed keys again. Measured: 24 bytes a call before warm-up.
- **Cached iterators.** Agrona reuses one iterator per map to avoid garbage. No nested loops over the same map, and do not keep the iterator.
- **No null values** in Agrona's `Long2ObjectHashMap`. It throws.

### 15. Find it in your own code

1. Search for `new HashMap<>(` with a number. Is the number entries or capacity?
2. Find one map keyed by `Long`, `Integer` or `String` on a message-handling path.
3. Find one loop over a `HashMap` whose order reaches an outbound message.

> **Say it out loud**
>
> *Walk me through what happens in `map.get(orderId)`.*
>
> Model answer: The long is boxed to a Long. Its hash is the high and low halves XORed, then spread. The low bits pick a bucket. The map reads the node, compares hash and key, follows the chain or tree if needed, and returns the value reference. The cost is the possible allocation and the chain of cache misses, not the arithmetic.
>
> *When would you still use `java.util.HashMap` in a trading system?*
>
> Model answer: Anywhere off the hot path, such as configuration, start-up and admin tools, and anywhere the map is built before the open and only read afterwards with keys that are already objects.

> **Answers**
>
> 1. Keys and values sit in flat arrays. There are no node objects and no boxed keys.
> 2. A sentinel you chose, such as Agrona's `missingValue`.
> 3. The primitive methods. Calls through `Map` box the key.
> 4. When keys are dense small integers, such as an instrument index.

## Tomorrow: 2 minute recall

*Do this before you start session 2. Answers are on the next page.*

1. Table size of `new HashMap<>(1000)`, and when does it resize?
2. Bytes allocated by a `put` of a new `long` key?
3. What does `clear()` cost on a huge, nearly empty map?
4. Why can an enum-keyed map iterate in a different order on another JVM?
5. What replaces the node and the boxed key in open addressing?
6. Name two ways boxing comes back when you use a primitive map.

## Recall answers

1. 1024, at entry 769.
2. 56: a 32 byte node and a 24 byte Long.
3. Time in proportion to the table, about 0.9 ms for 4 million slots.
4. Enum hash codes are identity hashes.
5. Flat key and value arrays with probing.
6. Using it through the `Map` interface, and declaring keys or values as `Long` instead of `long`.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores, compressed pointers on.

- Table sizes, resize points, tree conversion, `clear()` behaviour: read from the live map by reflection.
- Object sizes and bytes per entry: OpenJDK's JOL tool.
- Bytes per call: the JVM's per-thread allocation counter.
- Agrona 1.23.1 and fastutil 8.5.15: same tests.

**Read in source**: OpenJDK 21 `HashMap`, `Long` and `Enum`; Agrona's map and hashing classes.

**Rough, not exact**: every timing. They are single runs on a shared cloud machine with simple loops. Sizes and allocation counts are exact for this JVM.

> **Not checked**
>
> - **Zing.** I could not run Azul's JVM. Its collector and compiler differ, so pauses, object sizes and the cases where boxing is removed can differ. The map's structure and resize behaviour are library code and should match.
> - The thread-safety point comes from the `HashMap` documentation. I did not reproduce a corruption.
> - The C++ comparison is from general knowledge, not a test.

---

# Session 2: Object layout and cache lines

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What a Java object costs in bytes, field by field.
- Why a reference is 4 bytes, and when it becomes 8.
- Why an array of orders is slower to scan than an array of numbers.

All numbers are measured on OpenJDK 21. See the last page for how, and for what was not checked.

## Burst 1 · What an object is in memory

About 8 minutes

> **Quiz first**
>
> 1. How many bytes is `new Object()`?
> 2. A class has one `long` field. How big is an instance?
> 3. You add a `boolean` field to a class. How many bytes does it cost?
> 4. Does the JVM keep your fields in the order you declared them?

### 1. Every object starts with a header

In C++ a struct of two longs is 16 bytes. In Java it is 32, because every object carries a header.

| Header part | Bytes |
| --- | ---: |
| Mark word: identity hash (31 bits), GC age (4 bits), lock state (2 bits) | 8 |
| Class pointer, compressed | 4 |
| **Header** | **12** |

The identity hash from session 1 lives in the mark word. I printed an object before and after calling `hashCode()` and the hash appeared in the header.

### 2. Sizes round up to 8 bytes

Every object starts on an 8 byte boundary, so every size is a multiple of 8. A `long` must also sit on an 8 byte offset inside the object.

| Fields | Bytes |
| --- | ---: |
| none | 16 |
| one `boolean` | 16 |
| one `long` | 24 |
| `long` + `int` | 24 |
| `long` + `int` + `int` | 32 |
| `long` + `int` + `int` + `boolean` | 32 |

So one more field costs either nothing or 8 bytes. The first `int` fits in the 4 spare bytes after the header. The second one does not.

### 3. The JVM reorders your fields

I declared an order class with the fields in a careless order: `byte`, `long`, `boolean`, `long`, `int`, a `String`, `long`, a reference to the next order. The JVM laid it out like this:

```text
off size  field
  0   12  header
 12    4  int     qty
 16    8  long    orderId
 24    8  long    price
 32    8  long    timestamp
 40    1  byte    side
 41    1  boolean live
 42    2  (gap)
 44    4  ref     symbol
 48    4  ref     next
 52    4  (padding)
total 56 bytes
```

It packs the `int` into the header gap, then the longs, then the small fields, then the references. You do not control this as you do in a C++ struct. You cannot overlay a Java object on a wire format.

### 4. Inheritance

Superclass fields come first. In my test a subclass `byte` field was placed into a gap left inside the superclass part. Do not rely on the exact layout. Print it.

### 5. Arrays

An array header is 16 bytes: the 12 byte object header plus a 4 byte length.

| Array | Bytes |
| --- | ---: |
| `new long[10]` | 96 |
| `new byte[3]` | 24 |
| `new Order[10]`, references only | 56 |

> **Gotcha**
>
> `new Order[10]` holds 10 references of 4 bytes each. It holds no orders. Each order is a separate 56 byte object somewhere else on the heap.

> **Say it out loud**
>
> *How big is an object with a long id, a long price and an int quantity, and why?*
>
> Model answer: 32 bytes. The header is 12 bytes. The int goes into the 4 bytes after the header, which brings us to 16. The two longs take 16 more. 32 is a multiple of 8, so there is no padding.

> **Answers**
>
> 1. 16 bytes: the 12 byte header, rounded up.
> 2. 24 bytes. The long must start at offset 16.
> 3. Nothing or 8 bytes, depending on whether there is a gap to fill.
> 4. No. It reorders them to pack the object.

## Burst 2 · References and compressed pointers

About 7 minutes

> **Quiz first**
>
> 1. How many bytes is a reference in a 4 GB heap? In a 40 GB heap?
> 2. What happens to an `Order[]` when the heap setting goes from 31 GB to 32 GB?
> 3. In C++ terms, is `Order[]` closer to `std::vector<Order>` or `std::vector<Order*>`?
> 4. A million boxed longs in an `ArrayList`. How much more memory than a `long[]`?

### 6. Compressed pointers

Under G1, Parallel, Serial and Shenandoah a reference is 4 bytes, not 8, while the heap is under about 32 GB. Objects sit on 8 byte boundaries, so the JVM can store the address divided by 8. 32 bits times 8 reaches 32 GB.

I checked the JVM's own flag at different settings:

| Setting | Compressed references |
| --- | --- |
| `-Xmx32736m` | on |
| `-Xmx32737m` | off |
| `-Xmx48g` with 16 byte alignment | on |
| ZGC, 900 MB heap | off |

### 7. What it costs to lose them

Bytes with compressed references on and off:

| Object | On | Off |
| --- | ---: | ---: |
| Order from card 3 | 56 | 64 |
| Price level (2 longs, int, 2 refs) | 40 | 48 |
| `new Order[10]` | 56 | 96 |

> **Gotcha**
>
> Crossing 32 GB doubles every reference. Reference arrays nearly double. A heap a little over 32 GB can hold less than one a little under.
>
> ZGC on JDK 21 does not compress references, even on a 900 MB heap. Under it the Off column applies.
>
> 16 byte alignment keeps 4 byte references on a larger heap, but then every size rounds up to 16. A boxed `Long` went from 24 to 32 bytes in my test.

The class pointer in the header is compressed separately. With that off too, the header was 16 bytes.

### 8. An array of objects is an array of pointers

`std::vector<Order>` in C++ is one block of structs. `Order[]` in Java is a block of references to objects that live elsewhere. It is `std::vector<Order*>`.

Measured with 1 million entries:

| Structure | MB |
| --- | ---: |
| `Order[]` of 32 byte objects | 36 |
| The same fields as 3 primitive arrays | 20 |
| `long[]` | 8 |
| `ArrayList<Long>` | 28 |
| `LinkedList<Long>` | 48 |

An `ArrayList<Order>` is the same thing as `Order[]` underneath: an `Object[]` of references.

### 9. What Java gives you instead of struct arrays

- **Parallel primitive arrays**, one per field, indexed by the same id. Session 6.
- **A flyweight over a buffer**: one object that reads fields at offsets. Sessions 7 and 13.
- **Plain objects**, when the count is small or the path is cold.

> **Use case: sizing a price level**
>
> A level object with price, total quantity, order count, head and tail is 40 bytes. The order is 56. A book with 2,000 levels and 50,000 resting orders is 80 KB of levels and 2.8 MB of orders, before any map or list that indexes them.
>
> Do this sum before you choose a structure. Then print the real layout, because one extra field can add 8 bytes to every order.

> **Say it out loud**
>
> *Why is the usual advice to keep a JVM heap under 32 GB?*
>
> Model answer: Below about 32 GB the JVM stores references in 4 bytes, as the address divided by 8. Just under 32 GB that trick runs out and every reference becomes 8 bytes. Reference arrays nearly double, so the extra heap is partly eaten by bigger pointers and less data fits in each cache line. ZGC on JDK 21 always uses 8 bytes, so the advice does not apply to it.

> **Answers**
>
> 1. 4 bytes, then 8, under G1. Under ZGC on JDK 21, 8 in both.
> 2. Each slot goes from 4 to 8 bytes. In my test a 10 slot array went from 56 to 96 bytes.
> 3. `std::vector<Order*>`. The array holds pointers.
> 4. 28 MB against 8 MB in my test, three and a half times.

## Burst 3 · Cache lines and pointer chasing

About 7 minutes

> **Quiz first**
>
> 1. How big is a cache line on the x86 servers you run on?
> 2. How many 32 byte objects fit in one cache line? How many longs?
> 3. You sum one field over 4 million orders. How much slower is `Order[]` than `long[]`?
> 4. The same orders, visited in random order. Faster, slower or the same?

### 10. The unit that matters is the cache line

The CPU loads memory 64 bytes at a time. I read that size from the test machine. Density is how many useful values arrive per line.

- `long[]`: 8 values per line.
- 32 byte objects: 2 objects per line, and you wanted one field of each.
- A 56 byte order fits in one line, but objects start on any 8 byte boundary. In 6 of the 8 possible starting positions it straddles two lines.

### 11. Measured: scanning 4 million prices

| Layout | Per element |
| --- | ---: |
| `long[]` | 0.7 ns |
| `Order[]`, objects in the order they were allocated | 2.1 to 2.3 ns |
| `Order[]`, same objects, shuffled | 8.5 to 9 ns |
| `ArrayList<Long>` | 1.9 to 2.3 ns |

Rough timings on a busy shared machine. The order is the point, not the exact ratio: about 3 times slower for objects in order here, about 12 for shuffled. Session 6 sees bigger ratios with a bigger object.

### 12. Why the three results differ

- **Primitive array.** The addresses are predictable, so the hardware prefetcher runs ahead, and every byte loaded is data you want.
- **Objects in allocation order.** New objects are handed out one after another, so neighbours in the array were neighbours in memory. The prefetcher still helps, but headers and unused fields dilute each line.
- **Shuffled.** Every object is at an unrelated address, so almost every read is a cache miss. The pointers still come from the array, so the CPU can overlap several misses.

A true chain is worse. When each pointer comes out of the previous object, the next load cannot start until the last one returns. I linked 4 million shuffled objects into a chain: about 160 to 180 ns per hop, against about 11 ns in the shuffled array.

One cold lookup by order id is such a chain. That is the pointer chasing from session 1: table, node, key, value.

### 13. Design rules that follow

- Count the pointer hops on the hot path. Each hop can be a cache miss.
- Keep hot fields primitive and together. Move rarely read fields to a separate cold object.
- Prefer an index into arrays over a reference to an object, when ids are dense.
- Allocate together what you read together, and do it before the open.

> **Gotcha**
>
> A list of orders is a list of pointers, and so is a list of prices if the prices are boxed. `List<Long>` stores `Long` objects, not longs.
>
> The collector moves objects, so today's neat layout in memory is not a promise. I did not test how each collector reorders them.

### 14. Find it in your own code

1. Pick your hottest domain object. Write down its fields and predict its size. Then print it with JOL.
2. Find one collection of boxed numbers on a message path.
3. Follow one lookup from id to the field you need and count the hops.

> **Say it out loud**
>
> *Why is a Java array of objects slower to walk than a C++ vector of structs?*
>
> Model answer: The C++ vector is one contiguous block of structs. The Java array holds 4 byte references, and each object is a separate allocation with a 12 byte header. So every element costs a second memory read, fewer useful bytes arrive per cache line, and if the objects are scattered the prefetcher cannot help. To get the C++ behaviour in Java I use primitive arrays, one per field.

> **Answers**
>
> 1. 64 bytes.
> 2. Two objects, or eight longs.
> 3. About 3 times in my test, when the objects were allocated in order.
> 4. Slower. About 12 times slower than the primitive array.

## Tomorrow: 2 minute recall

*Do this before you start session 3. Answers are on the next page.*

1. How big is the header of an ordinary object, and what is in it?
2. Why is an object with one `long` 24 bytes and not 20?
3. What does `new Order[10]` contain?
4. At what heap size do references grow from 4 to 8 bytes?
5. Name two ways to get struct-like density in Java.
6. Why is a scan over shuffled objects so much slower than over a primitive array?

## Recall answers

1. 12 bytes: an 8 byte mark word and a 4 byte compressed class pointer.
2. The long must start on an 8 byte offset, and sizes round up to 8.
3. A 16 byte array header and ten 4 byte references. No orders.
4. Just under 32 GB (32,736 MB here). Under ZGC on JDK 21 they are always 8 bytes.
5. Parallel primitive arrays, and a flyweight over a buffer.
6. Each object is a cache miss at an unpredictable address, and each cache line carries little useful data. A linked chain is worse again, because the misses cannot overlap.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores.

- Headers, field offsets, object and array sizes, the 1 million entry totals, and the hash in the mark word: OpenJDK's JOL tool.
- Compressed pointer on and off points: the JVM's own flag report at each heap setting and for each collector. No heap that large was actually filled.
- Cache line size: read from the operating system on the test machine.
- Scan timings: simple loops, best of 15 passes.
- The linked chain: a separate program, 40 byte objects, run three times.

**Read in source**: the bit layout of the mark word, in the JDK 21 file markWord.hpp.

**Rough, not exact**: the scan timings. Sizes and offsets are exact for this JVM and these flags.

> **Not checked**
>
> - **Zing.** I could not run Azul's JVM. Its layout may differ, so print your own there.
> - **Newer JDKs.** JEP 450 and JEP 519 describe an 8 byte header, a product option in JDK 25 and off by default. Read, not run.
> - **How collectors reorder objects** when they move them. Not tested.
> - The explanations in card 12, and the C++ comparisons, are general knowledge, not tests. I measured the timings, not the cache misses.
> - That a heap just over 32 GB can hold less than one just under follows from the sizes. I did not fill such a heap.

---

# Session 3: Allocation and the cost of garbage

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- Why `new` is fast in Java, and what it really costs.
- What decides how often the collector runs and how long it pauses.
- Why orders are the worst kind of object for a generational collector.

All numbers are measured on OpenJDK 21 with its default collector, G1. See the last page for how, and for what was not checked.

## Burst 1 · Allocation is a pointer bump

About 8 minutes

> **Quiz first**
>
> 1. Roughly how long does `new Order()` take when the object dies at once?
> 2. Why can many threads allocate at once without a lock?
> 3. What is the allocation rate, and in what unit?
> 4. A handler allocates 160 bytes per message at 100,000 messages a second. How often does a 256 MB eden fill?

### 1. The thread-local allocation buffer

New objects go into a part of the heap called eden. Each thread owns a private chunk of eden, its TLAB. Inside it, allocation is one compare and one add. This is the JDK 21 code, simplified:

```text
obj = top
if (end - obj >= size) {
    top = obj + size
    return obj
}
return null    // slow path: get a new buffer
```

No lock, no free list, no search. In C++ terms it is an arena allocator, not `malloc`. The price is paid later, when eden is full.

### 2. Measured cost

One thread allocating 32 byte objects that die at once:

| Case | Per object |
| --- | ---: |
| `new`, default | about 2.5 ns |
| `new`, buffers switched off | about 29 ns |
| Reuse one object, write a field | about 0.3 ns |

The 2.5 ns includes collecting the garbage. The thread fetched a new buffer 510 times per 256 MB, so about one allocation in 16,000 left the fast path.

### 3. Allocation rate

The allocation rate is bytes allocated per second. When eden is full, a young collection runs. So:

```text
time between young collections
    = eden size / allocation rate
```

Check: my test allocated 6,100 MB into a 256 MB eden. The sum says 23.8 collections. The JVM ran 23.

### 4. Measure bytes per message

The JVM keeps a counter of bytes allocated by each thread. Read it before and after a batch of messages:

```java
var mx = (com.sun.management.ThreadMXBean)
    ManagementFactory.getThreadMXBean();
long id = Thread.currentThread().threadId();
long before = mx.getThreadAllocatedBytes(id);
for (int i = 0; i < n; i++) handle(msg[i]);
long after = mx.getThreadAllocatedBytes(id);
long perMsg = (after - before) / n;
```

I wrote a naive new-order handler and measured it:

| What it allocates | Bytes |
| --- | ---: |
| The order object | 32 |
| A boxed `Long` key for the map | 24 |
| A `HashMap` node | 32 |
| A log string built with `+` | 72 |
| **Per message, measured** | **160** |
| Careful version: reused order, array index, no string | 0 |

> **Use case: a byte budget per message**
>
> 160 bytes at 100,000 messages a second is 16 MB a second. A 256 MB eden fills every 16 seconds. A 4 GB eden fills about every 4 minutes. Zero bytes never fills it.
>
> Give each message type a budget in bytes. On the hot path it is zero. Test it in the build.

> **Say it out loud**
>
> *Why is allocation cheap in Java?*
>
> Model answer: Each thread has its own buffer inside eden. Allocating is a bounds check and a pointer bump, with no lock and no search. The cost comes later: the allocation rate decides how often eden fills and a collection runs.

> **Answers**
>
> 1. A few nanoseconds. About 2.5 ns in my test.
> 2. Each thread bumps a pointer in its own buffer.
> 3. Bytes allocated per second. Usually quoted in MB per second.
> 4. Every 16 seconds. 16 MB a second into 256 MB.

## Burst 2 · What a collection costs

About 7 minutes

> **Quiz first**
>
> 1. A young collection finds 256 MB of garbage and nothing alive. Roughly how long is the pause?
> 2. The same eden, but 32 MB of it is still alive. Longer or the same?
> 3. Does 320 MB of long-lived data slow the young collection down?
> 4. What decides the cost: the garbage or the survivors?

### 5. Young and old

The heap has a young generation and an old one. Young is eden plus a survivor space. A young collection copies whatever is still alive out of eden, then reuses all of eden. Dead objects are never visited.

Under G1 and Parallel the application stops while this runs. The log calls it `Pause Young`. Session 12 covers how the JVM stops threads. Session 11 covers collectors that do this work alongside the application.

### 6. Measured: the pause follows what is alive

200 million objects of 32 bytes, 256 MB young generation. Each run keeps a different amount alive.

| Kept alive | Pauses | Average |
| --- | ---: | ---: |
| Nothing. Every object dies at once | 23 | 1.0 ms |
| The newest 100,000 objects, 3 MB | 24 | 1.9 ms |
| The newest 1 million, 32 MB | 27 | 13 ms |
| The newest 4 million, 128 MB | 27 | 31 ms |
| Nothing new, plus 320 MB allocated before the run | 23 | 1.2 ms |

### 7. How to read that table

- 256 MB of pure garbage costs 1 ms. Dead objects are free.
- Each MB still alive when the collector arrives adds pause time, because it has to be copied.
- Old data that just sits there did not slow the young collection in this test. It held no references to young objects.

Old data that points at young objects does cost, because the collector must scan those parts of the old generation. In a separate check the same 20 MB of live young objects cost about 6 ms per pause when held from one compact array, and 40 to 55 ms when held from slots spread over a 300 MB old array.

> **Gotcha: allocation is cheap, garbage is not**
>
> The 2.5 ns for `new` is real, and it is not the bill. The bill is the pause when eden fills, and its size depends on what your code still holds at that moment.
>
> You do not choose when that moment comes. It can be in the middle of the busiest second of the day, because that is when you allocate fastest.

> **Say it out loud**
>
> *What makes a young collection slow?*
>
> Model answer: The number of live objects it has to copy, not the amount of garbage. In my test a collection of 256 megabytes of dead objects paused for 1 millisecond, and the same eden with 128 megabytes alive paused for about 30. So short-lived garbage is cheap, and objects that are still referenced when eden fills are expensive.

> **Answers**
>
> 1. About 1 ms in my test.
> 2. Longer. About 13 ms.
> 3. Not when it holds no references to new objects: 1.2 ms against 1.0 ms. Old data that points at young objects does cost.
> 4. The survivors.

## Burst 3 · Medium-lived objects and promotion

About 7 minutes

> **Quiz first**
>
> 1. What is the age of an object?
> 2. What is the highest age an object can have?
> 3. An order rests for 30 seconds. Young collections come every 5 seconds. Where does the order end up?
> 4. Which is worst for the collector: objects that die at once, objects that live for ever, or objects that live for a few collections?

### 8. Age and tenuring

Each young collection an object survives adds 1 to its age. The age sits in 4 bits of the mark word from session 2, so it stops at 15. That is also the default `MaxTenuringThreshold`.

Survivors are copied to the survivor space. When an object passes the threshold, or the survivor space is too small, it is copied into the old generation. That is promotion.

The JVM moves the threshold by itself. From my logs:

| Alive at each collection | Threshold chosen |
| --- | ---: |
| 3 MB, survivor space 32 MB | 15 |
| 32 MB, survivor space 32 MB | 1 |

### 9. Measured: premature promotion

With 128 MB alive and a 32 MB survivor space, most survivors had nowhere to go but old. The old generation, in MB, after each young collection:

```text
95 -> 187 -> 278 -> 369 -> 460 -> 552
```

About 91 MB promoted per collection. Almost all of it was dead a moment later. The old generation filled with dead orders, and old collections had to start:

| Run | Old collections |
| --- | --- |
| Nothing, 3 MB or 32 MB kept alive | none |
| 128 MB kept alive, G1 | 5 concurrent marking cycles in 3 seconds, and 8 of the 27 young pauses became mixed collections |
| 128 MB kept alive, Parallel collector | 3 full pauses of about 300 ms |

### 10. Three lifetimes

- **Dies at once.** Never copied. Nearly free.
- **Lives for ever.** Allocated at startup, promoted once, then left alone.
- **Lives for a few collections.** Copied again and again, promoted, then dies in the old generation, where cleaning up is the expensive kind.

> **Gotcha: orders are medium-lived**
>
> A resting order lives for seconds or hours. So do quotes, pending requests and timers. If each one is a new object, your book is a machine for filling the old generation.

### 11. What to do about it

- Allocate long-lived state once, at startup. Size it for the busiest day.
- Reuse order objects from a pool, or keep order state in primitive arrays. Sessions 6 and 7.
- If something must be garbage, let it die young. Do not park it in a long-lived map or queue.
- With no allocation in the trading loop, eden never fills and nothing is promoted.

Epsilon, JDK 21's experimental collector that never collects, ran a shorter version of this test with zero pauses. On a smaller heap it ran until the heap was full and then died.

### 12. Find it in your own code

1. Run a replay with `-Xlog:gc`. For each young collection, take the heap size before it minus the heap size after the previous one. Add these up and divide by the run time in seconds. That is your allocation rate.
2. Wrap one handler with the thread counter from card 4. Write down bytes per message.
3. List your medium-lived objects: orders, quotes, requests, timers. Which are allocated per event?

> **Say it out loud**
>
> *Why are orders the worst case for a generational collector?*
>
> Model answer: The collector is built on the bet that objects die young or live for ever. An order does neither. It survives several young collections, so it gets copied each time, and it is often promoted. Then it is cancelled or filled and becomes garbage in the old generation, which only an old collection can reclaim. So I pool orders or keep them in arrays that are allocated once.

> **Answers**
>
> 1. The number of young collections it has survived.
> 2. 15. It is a 4 bit field in the mark word.
> 3. It is copied about 6 times. If the survivor space has room, it then dies there. If survivors overflow or the threshold drops, as in card 8, it is promoted and dies in old. Either way it is the expensive kind.
> 4. Objects that live for a few collections.

## Tomorrow: 2 minute recall

*Do this before you start session 4. Answers are on the next page.*

1. What does the fast path of `new` do?
2. What is the formula for the time between young collections?
3. How do you measure bytes allocated per message?
4. What does the pause of a young collection depend on?
5. What is promotion, and when is it premature?
6. Name two ways to keep orders out of the collector's way.

## Recall answers

1. Checks the space left in the thread's buffer and bumps a pointer.
2. Eden size divided by allocation rate.
3. Read the per-thread allocated bytes counter before and after a batch and divide by the count.
4. On how much is still alive, not on how much garbage there is.
5. Copying a survivor into the old generation. It is premature when the object dies soon after.
6. Pool and reuse order objects, or keep order state in primitive arrays allocated once.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores, 1 GB heap, 256 MB young generation, G1 unless stated.

- Cost of `new`: a loop that stores each new object in a static field, best of 9 passes.
- Bytes per message: the per-thread allocated bytes counter.
- Pause counts and times, old generation sizes, thresholds and buffer refills: the JVM's own GC log and flag report.
- Epsilon: a shorter run of 50 million objects, 1.6 GB. With a 2 GB heap it finished with no collections. With a 1 GB heap it ended in OutOfMemoryError.
- Old data pointing at young objects: a separate program, G1, 256 MB young generation, about 325 MB of old data in both cases.

**Read in source**: the allocation fast path, in the JDK 21 file threadLocalAllocBuffer.inline.hpp. The 4 age bits, in markWord.hpp.

**Rough, not exact**: every time. The test is one thread making 32 byte objects, not a trading system. Expect the shape to carry over, not the numbers.

> **Not checked**
>
> - **Zing.** Not run. Its collector is concurrent, so these pause numbers do not apply. Allocation rate still matters there. General knowledge.
> - **Other collectors** such as ZGC and Shenandoah. Session 11.
> - **Many threads.** I timed one thread only.
> - How a young collection works inside, and that it stops the application, are general knowledge. I measured the pauses.

---

# Session 4: Hidden allocations

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- Which ordinary lines of Java allocate with no `new` in sight.
- Why the same line allocates in one place and not in another.
- How to review a message handler and prove it allocates nothing.

All byte counts are measured on OpenJDK 21. See the last page for how, and for what was not checked.

## Burst 1 · Boxes, varargs and lambdas

About 8 minutes

> **Quiz first**
>
> 1. `Long v = 1000L;` How many bytes? And for the value 100?
> 2. Debug is off. `log.debug(fmt, px, qty)` with two longs. How many bytes can that line allocate?
> 3. Which lambda allocates: one that uses only its arguments, or one that also uses a local variable?
> 4. Does `this::onFill` allocate?

### 1. Cold and hot

The same line can give two answers. Code starts in the interpreter, then C1 compiles it, then C2. Only C2 can remove an allocation. Sessions 9 and 10 cover this.

So every table here has two columns:

- **Cold**: the interpreter. C1 gave the same bytes in every test.
- **Hot**: after C2 compiled the loop.

### 2. Autoboxing

A primitive used where an object is expected is wrapped in a box.

| Bytes per operation | Cold | Hot |
| --- | ---: | ---: |
| `Long` stored in a field, value 1000 and up | 24 | 24 |
| Same, value 0 to 127 | 0 | 0 |
| `Integer` stored in a field, 1000 and up | 16 | 16 |
| `add(int)` on an `ArrayList<Integer>` | 16 | 16 |
| Box a long, unbox it at once | 24 | 0 |
| `get(long)` on a `HashMap<Long, V>` | 24 | 0 or 24 |

The map lookup gave 0 hot in one of my tests and 24 in another that looked the same. Small differences decide it.

> **Gotcha**
>
> `Long.valueOf` keeps a cache for -128 to 127. That is in the JDK source. A test with ids 1, 2, 3 shows zero bytes. Production ids allocate 24 each.

### 3. Varargs and log statements

The arguments of a call are built before the call. With `Object...` that means an array, plus a box for each primitive. The level check inside the logger comes too late.

Logger switched off. The last column is hot, but the logger method is not inlined:

| Bytes per call | Cold | Hot | Not inl. |
| --- | ---: | ---: | ---: |
| `debug(fmt, px, qty)` | 72 | 0 | 72 |
| `debug(fmt)`, no arguments | 16 | 0 | 16 |
| Two `Object` parameters | 48 | 0 | 48 |
| A lambda that builds the text | 24 | 0 | 24 |
| Guarded by a level check | 0 | 0 | 0 |

72 bytes is a 2 slot array at 24 and two `Long` boxes at 24 each. Building the text with `+` cost 56 bytes cold and 32 hot, with nothing logged.

> **Gotcha: log statements allocate**
>
> A debug line that is off can still cost 72 bytes per message. It is free only when C2 inlines the logger, and real loggers are bigger than mine.
>
> Guard it with the level check, or keep it off the hot path.

### 4. Lambdas and method references

A lambda that uses only its own arguments is one shared object. A lambda that captures a value is a new object each time the line runs.

| Bytes per evaluation | Cold | Hot | Not inl. |
| --- | ---: | ---: | ---: |
| Captures nothing | 0 | 0 | 0 |
| Captures one `long` | 24 | 0 | 24 |
| `this::method` | 16 | 0 | 16 |
| Capturing lambda stored in a field | 24 | 24 | 24 |

The fix is to create it once and keep it in a `final` field.

> **Say it out loud**
>
> *A colleague says the debug line is free because debug is off. What do you answer?*
>
> Model answer: The arguments are evaluated before the logger can check the level. With varargs that is an Object array and a box for each primitive, 72 bytes for two longs in my test. C2 can remove it if it inlines the logger, but that is not guaranteed and it is not true while the code is cold. So I guard the call with the level check.

> **Answers**
>
> 1. 24 bytes. None for 100, which comes from the cache.
> 2. Up to 72: an array and two boxes.
> 3. The one that uses a local variable. It captures it.
> 4. Yes, 16 bytes per evaluation, unless C2 removes it.

## Burst 2 · Loops, strings, enums and exceptions

About 8 minutes

> **Quiz first**
>
> 1. Does `for (Order o : list)` allocate?
> 2. What does `Side.values()` do on every call?
> 3. Roughly how many bytes does `String.format("id %d", id)` allocate?
> 4. What is the expensive part of creating an exception?

### 5. Iterators

A for-each loop over a collection asks it for an iterator object.

| Bytes per loop | Cold | Hot |
| --- | ---: | ---: |
| For-each over an array | 0 | 0 |
| Indexed loop with `get(i)` | 0 | 0 |
| For-each over an `ArrayList` | 32 | 0 |
| For-each over `map.values()` | 32 | 0 |
| For-each over a `List`, loop has seen one list class | 32 | 0 |
| Same loop after it has seen two or three list classes | 32 | 32 |

The last row is the trap. C2 removed the iterator only while the loop had seen one list class. A second class brought it back. With a third, C2 stops inlining `iterator()` at all.

### 6. Strings

Hot numbers. Session 8 goes deeper.

| Per call | Bytes | Time |
| --- | ---: | ---: |
| `"id " + id` | 56 | 8 ns |
| `Long.toString(id)` | 48 | 7 ns |
| `String.format("id %d", id)` | 400+ | 75 ns |
| `msg.split(",")`, 4 fields | 280+ | 57 ns |
| Append to a reused `StringBuilder` | 0 | 9 ns |

### 7. Enum values()

`values()` returns a fresh copy of the array on every call. The compiled method is a `clone()`. A decoder that does this allocates per message:

```java
Side side = Side.values()[sideByte];
```

| Bytes per call | Cold | Hot |
| --- | ---: | ---: |
| `values()`, 2 constants | 24 | 24 |
| `values()`, 8 constants | 48 | 48 |
| A `static final` copy made once | 0 | 0 |

### 8. Streams

`list.stream().mapToLong(..).sum()` over 16 orders allocated 200 bytes per call hot and 232 cold. The plain loop allocated nothing. Keep streams for startup and reports.

### 9. Exceptions

The `Throwable` constructor records the stack trace.

| Per exception | Bytes | Time |
| --- | ---: | ---: |
| `new RuntimeException(msg)` | 728 | 300 ns |
| Same, 50 frames deeper | 1,416 | 1,300 ns |
| `Long.parseLong("12a")` | 904 | 450 ns |
| Built with the stack trace off | 40 | 10 ns |
| Made at startup, caught at once | 0 | < 1 ns |
| Same, caught 4 calls up | 0 | 170 ns |

> **Gotcha**
>
> Exceptions used for normal outcomes, such as a reject or a bad field, cost the most exactly when a burst of bad messages arrives. One made at startup saves the bytes, not the unwinding. A return code took about 4 ns.

> **Say it out loud**
>
> *Why is values() a problem in a decoder, and what is the fix?*
>
> Model answer: values() clones the constants array on every call, because the caller could modify it. That was 24 bytes for a two value enum in my test, and C2 did not remove it. I copy the array once into a static final field and index into that.

> **Answers**
>
> 1. Yes when cold. Hot, after a second list class.
> 2. It clones the array of constants.
> 3. More than 400.
> 4. Recording the stack trace. It grows with stack depth.

## Burst 3 · Escape analysis is not a guarantee

About 8 minutes

> **Quiz first**
>
> 1. What does escape analysis do?
> 2. Name two things that stop it working.
> 3. A method allocates nothing in your benchmark. Is that true in production?
> 4. How do you prove a handler allocates nothing?

### 10. What it is

If C2 can see that an object never leaves the compiled code, it keeps the fields in registers and skips the allocation. That is why the Hot column is so often zero.

| Bytes per operation | Cold | Hot |
| --- | ---: | ---: |
| Temporary object, straight line code | 32 | 0 |
| Same, created in two branches of an `if` | 32 | 32 |
| Same, passed to a method that is not inlined | 32 | 32 |
| `Optional.of(order).get()` | 16 | 0 |
| Scratch `long[4]` | 48 | 0 |
| Scratch `long[100]` | 816 | 816 |

### 11. Five ways it fails

1. **The code is cold.** Startup, error paths, the first messages after the open.
2. **A call is not inlined.** Too big, too deep, or too many classes seen at that call.
3. **Two branches.** `c ? new P(a) : new P(b)` was not removed on JDK 21.
4. **Big arrays.** The limit on this JVM is 64 elements.
5. **It really escapes.** Stored in a field, an array or a collection.

> **Gotcha**
>
> Escape analysis is an optimisation, not a contract. A longer method or one more implementation of an interface can turn 0 bytes into 32, and the line that allocates has not changed.

### 12. Use case: reviewing a handler

An ordinary looking handler:

```java
void onOrder(byte sideByte, long id,
             long px, long qty) {
  Side side = Side.values()[sideByte];
  log.debug("order {} px {}", id, px);
  Order o = orders.get(id);
  o.update(side, px, qty);
  for (Listener l : listeners)
    l.onOrder(o);
  timer = () -> expire(id);
}
```

| Line | Cold | Fix |
| --- | ---: | --- |
| `values()` | 24 | Cached array |
| Log arguments | 72 | Level guard |
| Boxed map key | 24 | Array index |
| Iterator | 32 | Indexed loop |
| Capturing lambda | 24 | One reused object |

Measured bytes per message:

| Run | Before | After |
| --- | ---: | ---: |
| Cold | 176 | 0 |
| Hot | 80 | 0 |
| Hot, logger not inlined | 152 | 0 |

Hot, C2 removed the log arguments and the boxed key. It could not remove the other three. The iterator stayed because the listener loop had seen more than one list class.

### 13. The zero allocation test

Use the thread counter from session 3 as a unit test. A sketch, where `allocatedBytes()` wraps that counter:

```java
warmUp(handler);       // let C2 compile it
long before = allocatedBytes();
for (int i = 0; i < 100_000; i++)
    handler.onOrder(side, id[i], px[i], qty);
long bytes = allocatedBytes() - before;
assertEquals(0, bytes);
```

- Use ids above 127, or the box cache hides the problem.
- Use the logger level and the listener classes you run in production.
- Look at the cold number too. That is what you pay just after start.

### 14. Find it in your own code

Search your handlers for `.values()`, `String.format`, `.stream()`, `new ...Exception` and `+` inside log calls. Then run the test on one handler.

> **Say it out loud**
>
> *Why is "the JIT will remove it" not good enough for the hot path?*
>
> Model answer: Escape analysis only runs in C2, so cold code always allocates. And it only works when everything is inlined and the object is created on one path. A call that is not inlined, a second list class at a for-each loop or an object built in two branches brings the allocation back. So I write code that does not allocate in the first place and keep a test that proves it.

> **Answers**
>
> 1. C2 removes the allocation of an object that never leaves the compiled code.
> 2. Any two of: cold code, a call that is not inlined, two branches, a big array, a real escape.
> 3. Not necessarily. Inlining depends on what else the code has seen.
> 4. Measure bytes allocated by the thread around a batch of messages and assert zero.

## Tomorrow: 2 minute recall

*Do this before you start session 5. Answers are on the next page.*

1. Which `Long` values do not allocate when boxed?
2. What does a varargs log call allocate before the logger runs?
3. When does a lambda allocate?
4. Why does `Side.values()` allocate, and what is the fix?
5. What makes an exception expensive?
6. Give two reasons escape analysis can fail.

## Recall answers

1. -128 to 127. They come from a cache.
2. An `Object[]`, and a box for each primitive argument.
3. When it captures a value, each time the line runs, unless C2 removes it.
4. It clones the constants array. Copy it once into a static final field.
5. Recording the stack trace in the constructor.
6. Cold code, a call not inlined, two branches, a big array, or a real escape.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores.

- Bytes: the per-thread allocated bytes counter around a loop, in three runs: interpreter only, C1 only, and the default with C2.
- The boxed map key: 0 bytes hot with a 16 entry map in a loop, 24 with a 1,024 entry map in a small method, 0 again inside the full handler.
- Not inlined: the same code with inlining of one method forbidden by a JVM option.
- The logger is my own small class with the usual method shapes, switched off. In the handler test the listener loop had seen three list classes.
- Two list classes, and the exception caught 4 calls up: separate programs. The list came from a static array, so C2 could not learn its class from the caller. Inlining of the 4 calls was forbidden, for the exception and for the return code.
- The 64 element limit and the two classes per call site: the JVM's flag report.

**Read in source**: the `Long` cache in Long.java and the constructors in Throwable.java, both JDK 21. The `clone()` in `values()`: the bytecode of my test enum.

**Rough, not exact**: the times. Byte counts repeated exactly for almost every row. `String.format` and `split` moved by about 24 bytes.

> **Not checked**
>
> - **Zing.** Not run. Its JIT compiler is a different one, so the Hot column may differ there. Measure it.
> - **Real logging libraries.** Not tested. Check yours with the test in card 13.
> - **Later JDKs.** The two branch case may be handled better after 21. Not checked.
> - Why `values()` must copy its array, and too big or too deep as reasons a call is not inlined, are general knowledge. Session 9 covers inlining.

---

# Session 5: Primitive collections and open addressing

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- How a linear-probing table finds, removes and grows, and what load factor costs.
- How Agrona, fastutil and Eclipse Collections differ where it matters on an order path.
- The ways boxing, shared iterators and clustering come back to bite.

Session 1 showed that a primitive map beats `HashMap`. This session opens the box. Numbers are measured on OpenJDK 21 with Agrona 1.23.1, fastutil 8.5.15 and Eclipse Collections 12.0.0. See the last page.

## Burst 1 · Inside a linear-probing table

About 9 minutes

> **Quiz first**
>
> 1. A linear-probing table is 90 percent full. Roughly how many slots does a lookup for a missing key read?
> 2. Every `long` is a legal key. How can the table mark a slot as empty?
> 3. Why can a remove not simply blank the slot?
> 4. You add 1,000 entries to Agrona `new Long2ObjectHashMap<>(1000, 0.65f)` and to fastutil `new Long2ObjectOpenHashMap<>(1000)`. Which one resizes?

### 1. Linear probing

Hash the key, mask to a slot, then walk forward one slot at a time until you find the key or an empty slot.

```java
int i = hash(key) & mask;
while (values[i] != null) {
    if (keys[i] == key) return values[i];
    i = (i + 1) & mask;       // next slot
}
return null;                  // hit a gap
```

That is the shape of Agrona's `Long2ObjectHashMap.get`, read in its source. The probe walks one array in order. A chained map jumps to a new heap object at every step. It is simpler than `absl::flat_hash_map`: no control bytes.

### 2. Load factor is the price

Entries that collide form runs, and runs merge into longer runs. This is primary clustering. Measured on my own table of 1,048,576 slots with random keys and a good hash:

| Load | Slots read, hit | Slots read, miss | Worst miss |
| --- | ---: | ---: | ---: |
| 0.50 | 1.5 | 2.5 | 41 |
| 0.65 | 1.9 | 4.6 | 132 |
| 0.75 | 2.5 | 8.4 | 197 |
| 0.90 | 5.6 | 52 | 1,175 |

A miss is far worse than a hit, because it walks to the end of the run. Rough timing with Agrona and 900,000 entries: at load 0.43 a hit took 14 to 19 ns and a miss 18 to 22. At load 0.86, 29 to 39 and 63 to 89.

Agrona defaults to 0.65 and rejects anything outside 0.1 to 0.9. fastutil defaults to 0.75. Eclipse is fixed at 0.5.

### 3. Sentinels: how a slot says empty

There is no node to be null, so each library reserves something. Read in each library's source and confirmed by test:

| Library | Empty slot is | Cost of that choice |
| --- | --- | --- |
| Agrona | a null value | Null values are rejected with an exception. |
| fastutil | key 0 | A real key 0 lives in one extra slot past the end. |
| Eclipse | key 0, and key 1 means removed | Real keys 0 and 1 live in a small side object. |

A primitive value cannot be null either, so a `long` to `long` map returns a value that means missing. Agrona makes you pick it in the constructor and throws if you store it. fastutil and Eclipse return 0 unless you ask otherwise: `defaultReturnValue(-1)`, `getIfAbsent(k, -1)`.

> **Gotcha**
>
> A missing key that reads as quantity 0 is a silent bug. Use a sentinel that can never be real, such as `Long.MIN_VALUE`.

### 4. Removing: shift back or leave a tombstone

If remove just blanked the slot, a later lookup would stop at the gap and miss keys stored after it. Two fixes exist.

- **Backward shift.** Move later entries of the run back to fill the gap. Agrona (`compactChain`) and fastutil (`shiftKeys`) do this. The table stays clean.
- **Tombstone.** Mark the slot removed and probe past it. Eclipse does this. Tombstones count toward the fill limit, so churn alone forces a rebuild.

Measured with 100,000 live orders and 2 million remove-then-add steps using fresh ids:

| Library | Bytes per step | Table rebuilt |
| --- | ---: | ---: |
| Agrona | 0 | never |
| fastutil | 0 | never |
| Eclipse | 119 | 20 times |

The 119 is an average. Each rebuild rehashes every entry inside one unlucky `put`.

### 5. Sizing: the argument means different things

| Built with 1000 | Slots | Adding 1,000 |
| --- | ---: | --- |
| Agrona, load 0.65 | 1,024 | resizes at entry 666 |
| fastutil, default 0.75 | 2,048 | no resize |
| Eclipse, fixed 0.5 | 2,048 | no resize |

Agrona takes **slots**, like `new HashMap<>(n)` in session 1. The others take **expected entries**. For n entries in Agrona pass `(int) (n / 0.65f) + 1`.

A resize reinserts everything. Rough: the `put` that grew an Agrona map to 2 million slots took 8 to 26 ms across runs, and to 8 million slots 34 to 110 ms. With a 1 GB heap that last one took 250 ms, and G1 logged a pause for the big new array.

> **Gotcha: fastutil shrinks**
>
> fastutil halves the table on a remove once it is under a quarter of its fill limit. A default map filled to 100,000 and emptied shrank 13 times. It never shrinks below its constructed size, so pre-sizing stops both. Agrona and Eclipse shrink only when asked.

> **Say it out loud**
>
> *Why does load factor matter more for linear probing than for `HashMap`?*
>
> Model answer: In a chained map a collision only lengthens one bucket. In linear probing, entries spill into neighbouring slots and runs merge, so cost grows sharply as the table fills. At 90 percent a miss reads about 50 slots. So I keep the load near a half and pay in memory.

> **Answers**
>
> 1. About 50. The worst I saw was 1,175.
> 2. A sentinel: a null value or a reserved key.
> 3. Lookups stop at an empty slot, so later keys would vanish.
> 4. Agrona, at entry 666. Its argument is slots.

## Burst 2 · Libraries, lists and queues

About 8 minutes

> **Quiz first**
>
> 1. Which of the three libraries' primitive maps is not a `java.util.Map` at all?
> 2. How many bytes per element does `ArrayList<Long>` cost? And a primitive list?
> 3. On Agrona's `LongArrayList`, does `list.remove(1)` remove index 1 or the value 1?
> 4. What is the cheapest way to count events per order id?

### 6. The libraries side by side

|  | Agrona | fastutil | Eclipse |
| --- | --- | --- | --- |
| Is a `Map` | yes | yes | no |
| Remove | shift | shift | tombstone |
| Default load | 0.65 | 0.75 | 0.5 fixed |
| Shrinks alone | no | yes | no |
| Iterator | cached | new | new |
| Jar, MB | 0.5 | 23.7 | 10.5 + 1.9 |

Agrona's primitive types are `int` and `long` only. fastutil covers nearly every primitive pair. Eclipse maps are not `java.util` types, so there is no boxed overload to call by accident.

### 7. Footprint beyond maps

Measured with JOL, 1 million `long` elements, tables sized for load 0.48:

| Collection | java.util | Primitive |
| --- | ---: | ---: |
| List | 28.0 | 8.0 |
| Set | 64.4 | 16.8 |
| Map `long` to `long` | 88.4 | 33.6 |
| Queue holding 1,000 | 28.1 | 8.2 |

Bytes per element. Libraries matched to within 0.1. A primitive list is a `long[]` with a size. A boxed list is an array of pointers to 24 byte `Long` objects.

### 8. Lists and queues: two methods for everything

Agrona's list and queue also implement `List<Long>` and `Queue<Long>`. So each operation exists twice: the boxed one from the interface and a primitive one beside it.

| Agrona | Boxed | Primitive |
| --- | --- | --- |
| List add | `add(x)` | `addLong(x)` |
| List read | `get(i)` | `getLong(i)` |
| List remove at index | `remove(i)` | `removeAt(i)` |
| Queue | `offer, poll` | `offerLong, pollLong` |

- `remove(1)` on `[10, 20, 30]` removed index 1 and returned a boxed `Long`.
- `fastUnorderedRemove(i)` removes in O(1) by moving the last element into the gap.

### 9. Counters

`merge(k, 1L, Long::sum)` on a `HashMap<Long, Long>` allocated 48 bytes a call in a hot loop. Each library has a one-probe form that allocated nothing: Agrona `Long2LongCounterMap`, fastutil `addTo(k, 1)`, Eclipse `addToValue(k, 1)`.

> **Use case: an order gateway's state**
>
> - **Order id to order**: `Long2ObjectHashMap`, pre-sized for peak live orders. Backward shift suits the churn.
> - **Seen client order ids**: `LongHashSet`. 17 bytes an id, not 64.
> - **Order id to filled quantity**: `Long2LongHashMap` with a missing value that cannot be a quantity.
> - **Instrument id to state**: dense ids want an array, which is session 6. Sparse ids want `Int2ObjectHashMap`.

> **Say it out loud**
>
> *You need a map from order id to order on the hot path. Which library, and what do you check first?*
>
> Model answer: Any of the three removes the node and the boxed key. I check what the constructor argument means so I can pre-size, how it removes, whether it shrinks by itself, and how I will iterate. For order churn I take a backward-shift map such as Agrona's or fastutil's, because tombstones force rebuilds.

> **Answers**
>
> 1. Eclipse Collections.
> 2. 28 bytes against 8.
> 3. Index 1, and it returns a boxed `Long`. Use `removeAt(1)`.
> 4. The library's add-to-value call: one probe, no allocation.

## Burst 3 · Boxing, iterators, clustering

About 9 minutes

> **Quiz first**
>
> 1. A field is declared `Map<Long, Order>` and holds an Agrona map. Does `get(orderId)` allocate?
> 2. Two nested for-each loops over one Agrona map's `keySet()`, 4 keys. How many pairs are visited?
> 3. Order ids are multiples of 4096. What happens in a table that uses the low bits unmixed?
> 4. You call `get` with a `long` on an `Int2ObjectHashMap`. What happens?

### 10. Boxing through interfaces

The primitive method only exists on the concrete class. Through `Map<Long, V>` the compiler picks `get(Object)` and boxes the key. Whether the box is really allocated depends on the JIT. Measured, bytes per `get`:

| How it is called | Bytes |
| --- | ---: |
| Concrete type, `get(long)` | 0 |
| `Map` reference, hot loop, call site sees one map class | 0 |
| `Map` reference, call site sees three map classes | 24 |
| `Map` reference, interpreter | 24 |

Row 3 is the realistic one. When a helper takes a `Map` and sees several map classes, the get call inside it cannot be inlined, so the box survives. Session 9 explains why. Lists are the same: in the interpreter Agrona's boxed `add(x)` and `get(i)` cost 24 bytes each, the primitive-named forms 0.

> **Rule**
>
> Declare the concrete type and call the primitive-named method. Then you do not depend on the JIT.

### 11. The wrong key width

A `long` does not narrow to `int`, so the compiler boxes it and calls `get(Object)`. Measured: an Agrona or fastutil `int`-keyed map throws `ClassCastException`. `HashMap<Integer, V>` returns null although the key is present.

### 12. Shared iterators and shared entries

Agrona keeps one iterator per map so that for-each makes no garbage. Two loops over the same map share it. Measured:

```java
for (long a : map.keySet())
    for (long b : map.keySet())
        pairs++;
// 4 keys: pairs == 4, not 16
```

- Entries kept from an `entrySet()` loop were all one object. All four printed the same key.
- fastutil reuses only where you ask: `fastForEach` hands every call the same entry.

Bytes per element when iterating a 32 entry map:

| Loop | Hot | Interpreter |
| --- | ---: | ---: |
| Agrona for-each over `keySet()` | 0 | 24 |
| Agrona `nextLong()` | 0 | 0 |
| fastutil for-each over the entry set | 24 | 26 |
| fastutil `fastForEach` | 0 | under 1 |
| Eclipse `forEachKeyValue` | 0 | 0 |

The 24 in row 1 is the boxed `Long`. The fastutil entry loop made a 24 byte entry per element even when hot. A capturing lambda cost 16 bytes a pass in the interpreter.

### 13. Clustering from patterned keys

Card 2 assumed a good hash. Ids are rarely random. Mean slots read per hit on my own table, 65,536 slots, 40,000 keys:

| Keys | No mixing | Mixed |
| --- | ---: | ---: |
| Sequential ids | 1.00 | 1.78 |
| Multiples of 4096 | 1,250 | 1.80 |
| Random | 1.77 | 1.78 |

Without mixing, constant low bits are a disaster: every key starts at one of 16 slots. Rough ns per `put` in the libraries, 200,000 keys, pre-sized:

| Key pattern | Agrona | fastutil | Eclipse |
| --- | ---: | ---: | ---: |
| Sequential | 30 | 44 | 19 |
| `i << 16` | 31 | 53 | 58 |
| `i << 32` | 33 | 51 | 65 |

- Agrona and fastutil mix every key before masking.
- Eclipse 12 probes first at the unmixed low bits, then falls back to mixed hashes. Fast for dense ids, 3 times slower when the low bits are constant. Test your real id format.

### 14. Iteration order

The same six keys came out in a different order from tables of 8 and 64 slots. The sequencer rule from session 1 holds: do not let map order reach an outbound message.

### 15. Find it in your own code

1. Find a primitive map held in a field typed `Map` or `Collection`.
2. Find its constructor. Is the number slots or entries, and does it cover the peak?
3. Find a for-each over a primitive collection on a message path. Does it box, or nest?

> **Say it out loud**
>
> *You swapped `HashMap` for a primitive map and the allocation profiler still shows `Long` objects. Where do you look?*
>
> Model answer: At the declared types first. A field or parameter typed as Map or List sends calls to the boxed overloads. Then at loops: a for-each over a primitive key set boxes each key. The JIT often removes these boxes in a hot loop, but not at a call site that sees several classes, and never before warm-up.

> **Answers**
>
> 1. 0 when inlined. 24 bytes when the call site sees several map classes, or in the interpreter.
> 2. 4. Both loops share one cached iterator.
> 3. Every key starts at the same few slots: 1,250 slots read per hit, not 1.8.
> 4. It is boxed to a `Long` and the map throws `ClassCastException`.

## Tomorrow: 2 minute recall

*Do this before you start session 6. Answers are on the next page.*

1. Slots read by a miss at load 0.5, and at load 0.9?
2. What does the number in `new Map(1000)` mean for Agrona, and for fastutil?
3. Name the two ways an open-addressing table handles a remove.
4. What does a `long` to `long` map return for a missing key?
5. Why are nested loops over one Agrona map wrong?
6. Which key patterns break a table that does not mix its hash?

## Recall answers

1. About 2.5, and about 50.
2. Agrona: slots, so it resizes at 65 percent of that. fastutil: expected entries.
3. Backward shift (Agrona, fastutil) or a tombstone (Eclipse). Tombstones force rebuilds under churn.
4. A sentinel: Agrona's `missingValue`, fastutil's default return value, 0 in Eclipse unless you use `getIfAbsent`.
5. The map caches one iterator, so the inner loop resets the outer one.
6. Keys whose low bits are constant, such as multiples of a power of two.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores, with Agrona 1.23.1, fastutil 8.5.15 and Eclipse Collections 12.0.0.

- Probe counts: my own linear-probing table that counts slots read.
- Slots, resize points, shrinking, rebuilds: read from the live objects.
- Sentinels, exceptions, nested loops, kept entries, list removal, iteration order: small tests.
- Bytes per call: the JVM's per-thread allocation counter, hot and again with `-Xint`. Bytes per element: JOL.
- Agrona was loaded from its own 1.23.1 jar, named on the class path.

**Read in source**: Agrona `Long2ObjectHashMap`, `Long2LongHashMap` and `Hashing`; fastutil `Long2ObjectOpenHashMap` and `HashCommon`; Eclipse `LongObjectHashMap`. List and queue method names are from the class files.

**Rough, not exact**: every timing. A few runs each on a shared cloud machine. Runs of one test differed by up to a factor of two, so I give ranges. Counts and sizes are exact for these versions.

> **Not checked**
>
> - **Zing.** Not run. Probing, resizing and sentinels are library code and should match. Which boxes the compiler removes can differ.
> - **Other versions.** Sizing rules, Eclipse's probe order and tombstones are as read in the versions above. Check yours.
> - The `absl::flat_hash_map` comparison and the textbook probe estimates are general knowledge.
> - Eclipse's rebuild pause was not timed. I counted rebuilds and bytes only.

---

# Session 6: Arrays, ring buffers and data locality

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What a Java array of objects really holds, and how struct of arrays gets C++ style layout back.
- When an array index replaces a map, and how an array price ladder compares with a sorted map.
- How a power-of-two ring buffer works, what bounds checks cost, and where value types stand.

In C++ you choose the layout. In Java the JVM does, unless you use primitive arrays. Numbers are measured on OpenJDK 21. Timings are rough. See the last page.

## Burst 1 · Arrays and where objects sit

About 8 minutes

> **Quiz first**
>
> 1. `new Order[1_000_000]` has just run. How many bytes is that array, and how many orders exist?
> 2. Which C++ type is a Java `Order[]` closest to?
> 3. You create a million orders in a loop. Do they sit next to each other in memory? Do they stay there?
> 4. Summing one `long` field over 2 million orders: how much slower is `Order[]` than a plain `long[]`?

### 1. An array of objects is an array of pointers

`new Order[1_000_000]` creates one array of a million references and no orders. Measured with JOL: the array is 4,000,016 bytes, 4 bytes per compressed reference. Each order is a separate heap object.

My `Order` has three `long` fields, an `int` and a `byte`: 29 bytes of data. JOL shows 48 bytes: a 12 byte header, the fields, 7 bytes of padding. With its array slot, 52 bytes per order.

In C++ terms this is `std::vector<Order*>`, never `std::vector<Order>`. Reading a field is two loads: the slot, then the object.

### 2. Where the objects sit is not yours to decide

The JVM places objects, and the collector moves them. I read real addresses with JOL for 200,000 neighbouring array slots and counted how many point at objects that touch in memory.

| Situation | Neighbours that touch |
| --- | --- |
| Allocated in one loop, no collection yet | all but 3 |
| After one G1 young collection | 99.9 percent, in reverse order |
| Random slots replaced 3 million times, then a full G1 collection | 0.2 to 9 percent |
| Same churn, Parallel collector | 90 percent |

So a fresh array of objects looks contiguous. A book that has churned all day may not. The collector copies objects in the order it reaches them, and that depends on the collector and the kind of collection. A benchmark that builds its objects in one loop only sees the first row. Test the shuffled case too.

### 3. Struct of arrays

Keep one primitive array per field and let the index be the order.

```java
long[] price = new long[MAX_ORDERS];
long[] qty   = new long[MAX_ORDERS];
byte[] side  = new byte[MAX_ORDERS];
// order 17 is price[17], qty[17], side[17]
```

A primitive array is one block. Nothing can scatter it. For the five fields above it takes 29 bytes per order against 52. Summing the quantity of 2 million orders:

| Layout | ns per order |
| --- | ---: |
| `long[] qty` | 0.3 |
| `Order[]`, objects in allocation order | 2.2 |
| `Order[]`, references shuffled | 4.7 |

A second run on a busier machine gave 0.4, 4.0 and 7.7. The order held. The cost of struct of arrays: there is no object to pass around, only an index, and reading every field of one order touches five arrays.

### 4. A two-dimensional array is an array of arrays

`new long[1000][1000]` is 1,001 objects. Rows can sit anywhere. One flat `long[]` indexed `row * cols + col` is a single block. On 2000 by 2000, row by row the two cost the same: 0.6 to 0.9 ns per element. Column by column both are slow: about 3 ns flat and 8 ns for the array of arrays.

> **Gotcha: lists of boxed numbers**
>
> `ArrayList<Long>` is the same trap. Measured: 28 bytes per element against 8 for `long[]`. Summing 2 million: 2.0 ns per element in allocation order, 5.4 shuffled, 0.3 for `long[]`. Use the primitive lists from session 5.

> **Say it out loud**
>
> *Why is summing a field over `Order[]` slower than over `long[]`?*
>
> Each element points to a separate 48 byte object, so the loop loads a reference and chases it. The primitive array is one block the CPU can stream.

> **Answers**
>
> 1. 4,000,016 bytes. No orders yet, only null references.
> 2. `std::vector<Order*>`. Java has no array of inline objects.
> 3. At first yes. After churn it depends on the collector: under 1 to 90 percent here.
> 4. About 7 times when the objects touch, 16 times when shuffled.

## Burst 2 · Index lookups and price ladders

About 8 minutes

> **Quiz first**
>
> 1. Your instrument ids are small dense integers. What beats every hash map?
> 2. `HashMap<Integer, Instrument>.get(3000)`: what gets allocated?
> 3. One side of a book is a `TreeMap<Long, Level>`. How many bytes does a new price level cost?
> 4. Name two weak spots of an array price ladder.

### 5. Index instead of hash

If the key is a small dense `int`, the array is the map. `state[id]` is one check and one load. No hash, no probe, no miss path. Measured over 4,096 instruments with random ids:

| Lookup | ns | Bytes |
| --- | ---: | ---: |
| `long[]` field by index | 0.5 | 0 |
| `Instrument[]` by index | 0.8 | 0 |
| `HashMap<Integer, Instrument>` | 6.5 | 15.5 |
| Agrona `Int2ObjectHashMap` | 7.3 | 0 |

The 15.5 bytes are boxed keys: a 16 byte `Integer` for every id above 127. The JIT did not remove the box in this loop.

### 6. Getting a dense index

Exchange ids and symbols are not dense. Map each one to a small index once, at startup or on first sight, with a primitive map from session 5. Carry the index in every internal message. The hot path then only indexes arrays.

> **Use case: per-instrument state**
>
> Position, last price, risk limits and the book itself: one array per field, or one array of state objects, all indexed by instrument index. Size them at startup from the instrument list on your platform. This is the same design as a C++ `std::vector` indexed by instrument id.

### 7. A price ladder is an array indexed by price

Prices move in ticks, so a price is an index too.

```java
int i = (int) ((price - basePrice) / tick);
bidQty[i] += qty;      // one level, one slot
```

Against `TreeMap<Long, Level>`, 200 live levels:

| Operation | Array | TreeMap |
| --- | ---: | ---: |
| Add at a live level | 0.5 ns | 40 ns |
| Add and remove a level | 0.2 ns, 0 B | 95 ns, 120 B |
| Memory per level | 24 B | 96 B |

The 120 bytes: a 32 byte `Level`, a 40 byte tree entry and two boxed `Long` keys of 24 bytes, one for `put` and one for `remove`. The entry holds key, value, left, right, parent and a colour flag, read in the JDK source. The array figure is three `long[]` fields per level.

The 0.5 ns is with the index already known. The division as printed more than doubled it in a separate check.

### 8. What the ladder costs you

Three things, and you must design for each.

- **Finding the next best price.** When the best level empties you scan for the next one: 11 ns at 10 ticks away, 50 ns at 100, 400 ns at 1,000, 3.9 microseconds at 10,000.
- **A fixed window.** The array covers a price range. When the market leaves it you must shift the window or fall back to something slower.
- **Memory for empty levels.** You pay for every tick in the range, live or not.

A common answer is a hybrid: an array around the touch and a sorted map for the far levels.

> **Gotcha: asking a treemap for its best entry**
>
> `firstEntry()` and `lastEntry()` return a fresh snapshot entry, read in the JDK source. Measured: 24 bytes per call in the interpreter, 0 once compiled. `firstKey()` and `lastKey()`: 0.

> **Say it out loud**
>
> *When is an array price ladder the wrong choice?*
>
> When the book is sparse or the price range is huge against the tick. Scans for the next level get long and most of the memory is empty slots. Then use a sorted map or a hybrid.

> **Answers**
>
> 1. An array indexed by the id. 0.5 to 0.8 ns against about 7 ns for a map.
> 2. A 16 byte `Integer`. 3000 is not in the cache.
> 3. Entry 40, boxed key 24, plus your level.
> 4. Scanning for the next live level in a sparse book, and prices that leave the window.

## Burst 3 · Ring buffers and bounds checks

About 9 minutes

> **Quiz first**
>
> 1. Why is the capacity of a ring buffer a power of two? Give two reasons.
> 2. A ring indexes with `seq % capacity` and `seq` is an `int`. What happens after 2 billion messages?
> 3. Does `a[i]` in a Java loop pay a bounds check on every pass?
> 4. Can you use value classes on Java 21?

### 9. A ring buffer

A fixed array and two counters that only go up. The slot is the counter masked to the array size. Nothing is allocated and nothing moves.

```java
final class LongRing {
  private final long[] buf;
  private long head;   // next to read
  private long tail;   // next to write

  LongRing(int powerOfTwo) {
    buf = new long[powerOfTwo];
  }
  boolean offer(long v) {
    if (tail - head == buf.length)
      return false;             // full
    buf[idx(tail++)] = v;
    return true;
  }
  long poll(long ifEmpty) {
    if (head == tail) return ifEmpty;
    return buf[idx(head++)];
  }
  private int idx(long seq) {
    return (int) seq & (buf.length - 1);
  }
}
```

This is single threaded. Offer plus poll, measured here: this ring 0.8 ns and 0 bytes, Agrona `LongArrayQueue` 1.5 ns and 0 bytes, `ArrayDeque<Long>` 3.4 ns and 24 bytes. In the interpreter: 84, 65 and 230 ns.

### 10. Why a power of two

**Speed.** Writing through a sequence, measured: `& mask` 0.5 ns, wrap with a compare 0.9 ns, `% 1024` 2.6 ns, `% 1000` 3.0 ns. The capacity was not a compile-time constant, so `%` was a real division.

**Overflow.** With an `int` sequence, `%` goes negative after the counter wraps. Measured: sequence -2147483647 with capacity 1024 threw `Index -1023 out of bounds for length 1024`. The mask gave slot 1, and `tail - head` was still right across the wrap. At a million messages a second an `int` wraps in 36 minutes. A `long` at a billion a second lasts 292 years. Use `long` sequences.

Libraries agree, tested: Agrona and JCTools queues asked for 1,000 slots gave 1,024. The Disruptor refused 1,000 with `bufferSize must be a power of 2`. The JDK `ArrayDeque` is the odd one: asked for 1,024 it allocates 1,025 slots, and it grows when full instead of refusing.

> **Gotcha: a full ring needs a decision**
>
> Refuse, overwrite the oldest, or wait. Pick one on purpose. A queue that grows instead hides a slow consumer until memory runs out.
>
> A ring of object references also keeps every consumed object reachable until its slot is overwritten. Null the slot on read, or reuse the objects as session 7 shows.

### 11. Bounds checks

Every array access checks the index and throws if it is outside. C++ `operator[]` does not. The JIT removes the check from a counted loop when the index is a simple function of the loop counter. I read that in the HotSpot source, in its range check elimination code.

Measured, summing an `int[]` of 65,536, ns per element:

| Loop body | ns |
| --- | ---: |
| `a[i]` with `i < a.length` | 0.06 |
| The same, vectorizing switched off | 0.26 |
| `a[idx[i]]`, checked | 0.37 |
| The same read through `Unsafe`, no check | 0.36 |
| `a[x & mask]`, mask in a field | 0.36 |
| `a[x & (a.length - 1)]` | 0.27 |
| Masked read through `Unsafe`, no check | 0.28 |

A check that stays cost 0.1 ns or less. The real prize is the first row: a plain loop with no checks inside gets vectorized. HotSpot also has a rule, read in its source, that turns the check for `x & (m - 1)` against length `m` into a test that `m` is not zero. That is why the ring above masks with `buf.length - 1`.

So write plain loops and do not reach for `Unsafe` to dodge checks. Agrona buffers add their own checks. Its source shows a switch to drop them: the system property `agrona.disable.bounds.checks`.

### 12. Where value types stand

On Java 21 every class has identity, so `Order[]` is always pointers. JEP 401, Value Classes and Objects, changes that. Its text says a value class gives up identity and has only final fields, and that the JVM may then flatten its objects into fields and arrays. May, not must: flattening is at the JVM's discretion.

A note from Oracle's Java team dated 27 October 2026 says JEP 401 introduces value classes as a preview feature in JDK 28. Preview means off by default and free to change. I could not test it on Java 21. Until it is final on the JVM you run, struct of arrays and the flyweights of session 7 are the tools.

> **Say it out loud**
>
> *Why does `seq & mask` beat `seq % capacity` twice over?*
>
> It is one cheap instruction instead of a division, and it stays in range when the sequence wraps negative. The price is a power-of-two capacity.

> **Answers**
>
> 1. The mask is about 5 times faster than a division, and it survives counter overflow.
> 2. The remainder goes negative and the access throws. With a mask it keeps working.
> 3. Not in a plain counted loop. The JIT removes it. With a computed index it stays, at 0.1 ns or less.
> 4. No. They are a preview feature planned for JDK 28, per Oracle's Java team.

## Tomorrow: 2 minute recall

*Do this before you start session 7. Answers are on the next page.*

1. What does `new Order[n]` allocate, and what is each order's real size?
2. Why can a churned array of objects be slower to scan than a fresh one?
3. What is struct of arrays and what do you give up?
4. When is an array price ladder better than a sorted map, and when worse?
5. Why a power-of-two ring with a long sequence?
6. When does the JIT drop a bounds check?

## Recall answers

1. One array of 4 byte references. Each order is its own object: 48 bytes here for 29 bytes of data.
2. The collector may leave the objects scattered. I measured from under 1 to 90 percent of neighbours touching after churn.
3. One primitive array per field, indexed by entity. No object to pass around, and one entity spans several arrays.
4. Better for dense books near the touch: 0.5 ns against 40 ns per update, no allocation. Worse for sparse books and wide price ranges.
5. The mask is cheap and survives overflow. A long sequence never wraps in practice.
6. In counted loops with a simple index, and for `x & (a.length - 1)`. Otherwise it stays and costs 0.1 ns or less.

## How this was checked

*So you know what to trust*

All numbers were measured in this task on OpenJDK 21.0.13, 4 cores, shared with other work, so timings are rough. Sizes and addresses come from JOL 0.17. Allocation comes from the thread allocation counter. Libraries: Agrona 1.23.1, JCTools 4.0.7, Disruptor 4.0.0.

- Sizes are with 4 byte references, as under G1 below 32 GB. Session 2 says when they are 8.
- Addresses: JOL could not read the reference encoding and assumes a shift of 3. That is right only when the heap sits above 4 GB. It was so with the default heap, 3.4 GB at most here, and with a 1 GB heap based at 4 GB. With a plain 1 GB heap the addresses came out 8 times too far apart.
- The division in the ladder index, and flat against array of arrays in both directions: a separate program, three runs.
- Agrona was loaded from its own 1.23.1 jar, named on the class path.
- Read in JDK 21 source: TreeMap and ArrayDeque.
- Read in HotSpot 21 source: range check elimination in loopTransform.cpp, the mask rule in subnode.cpp.
- Read in Agrona source: LongArrayQueue, DirectBuffer.
- Read: the JEP 401 text, and the Oracle Java team note of 27 October 2026.

> **Not checked**
>
> - Value classes: nothing was run. Java 21 does not have them. I read no release date for JDK 28.
> - Zing was not run. Object placement, bounds check removal and vectorization belong to its collector and JIT and can differ.
> - ZGC and Shenandoah placement was not tested. Only G1 and Parallel.
> - I could not view the generated machine code. Which checks were removed rests on HotSpot source plus timing.
> - The C++ comparisons, the cache explanations and why each collector placed objects as it did are general knowledge.

---

# Session 7: Object pools, flyweights and reuse

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- Which objects deserve a pool, which do not, and what a pool really saves.
- How a flyweight reads a message with no allocation, and when it stops being valid.
- The ownership rules that prevent use after release, double release and stale fields.

You know all of this from C++ as free lists, views and use after free. Java gives you the same tools without destructors or a sanitizer. Numbers are measured on OpenJDK 21. Timings are rough. See the last page.

## Burst 1 · Pools: when reuse pays

About 9 minutes

> **Quiz first**
>
> 1. Roughly how many nanoseconds does `new Order()` cost on a hot path? What is its real cost?
> 2. Orders live for seconds to hours. Why is that an awkward lifetime for a collector?
> 3. Someone builds the pool on `ConcurrentLinkedQueue`. What is wrong with that?
> 4. A temporary object never leaves the method. Should you pool it?

### 1. Allocation is cheap. Collection is the bill.

A 56 byte `Order` created and stored in an array slot took 4 to 6 ns. Session 3 saw 2.5 ns for a 32 byte object that was dropped at once. Taking one from a pool and returning the old one took 3 to 4 ns. Measured under G1, Parallel and generational ZGC. The nanoseconds are a draw. What differs is the collector's work afterwards.

### 2. Medium-lived objects are the case for a pool

A stress test: 2 million live orders, each replaced at random, 60 million times, in a 1 GB heap. Every order lives long enough to be copied, then dies. That is far more churn than real order flow, but the mechanism is the same.

| Collector | New order each time | Pool |
| --- | --- | --- |
| G1 | 30 young pauses, 0.8 s in total, worst 48 ms, and one 100 ms full collection | none |
| Parallel | 20 young pauses, 2.1 s in total, and one 383 ms full collection | none |
| ZGC | 25 pauses, 0 ms in total as reported, but 5 allocation stalls, worst 41 ms | none |

With the pool the loop allocated 0 bytes, so no collection ran. ZGC was in generational mode. Its row is a warning of its own: a concurrent collector needs spare heap, or your thread waits for it.

### 3. A pool is twenty lines

A stack over an array. Filled at startup. One owner thread.

```java
final class OrderPool {
  private final Order[] free;
  private int top;

  OrderPool(int size) {
    free = new Order[size];
    for (int i = 0; i < size; i++)
      free[i] = new Order();
    top = size;
  }
  Order acquire() {
    if (top == 0) return new Order();
    Order o = free[--top];
    free[top] = null;
    return o;
  }
  void release(Order o) {
    o.reset();
    if (top < free.length)
      free[top++] = o;
  }
}
```

An empty pool allocates here. Count those misses and size the pool so the count stays at zero. The C++ twin is a free list. The difference: nothing calls `release` for you.

### 4. What the pool is built on matters

Same test, different containers:

| Pool built on | ns | Bytes |
| --- | ---: | ---: |
| Array stack, as above | 4.2 | 0 |
| `ArrayDeque` | 6.7 | 0 |
| `LinkedList` | 10 to 30 | 24 |
| `ConcurrentLinkedQueue` | 22 to 30 | 24 |
| `ArrayBlockingQueue` | 33 to 49 | 0 |

The linked ones allocate a node on every release. A pool that allocates has missed the point. Ranges cover the three collectors. Bytes are under G1.

> **Gotcha: pools that hurt**
>
> - **Temporaries.** For an order that never left the method the JIT removed the allocation: 0.3 ns and 0 bytes. A pool costs 4 ns there. The same loop inside a large method still allocated 56 bytes, so check, do not assume.
> - **Concurrent collectors.** Under generational ZGC, short-lived garbage caused 135 pauses that summed to 0 ms as reported. Under G1 the same test gave 41 pauses of 1.8 ms on average. The better the collector, the less a pool buys.
> - **Pooled objects never die.** A million idle orders added about 17 ms to every full G1 collection. Four million added about 80 ms.
> - **Cold start.** In the interpreter the pool was slower than allocating: 110 ns against 74.

> **Say it out loud**
>
> *Which objects deserve a pool?*
>
> Ones that live long enough to be copied and promoted and then die: orders, sessions, large buffers. Not temporaries. Judge by collections avoided, not by nanoseconds per allocation.

> **Answers**
>
> 1. About 5 ns here, for 56 bytes. The real cost is the collection it causes later.
> 2. They survive young collections, get copied, then die in the old generation.
> 3. It allocates a 24 byte node per release and took 22 to 30 ns.
> 4. No. The JIT may remove it. If not, it dies young, which is cheap but still fills eden. On the hot path remove the allocation, as in session 4.

## Burst 2 · Flyweights over buffers

About 8 minutes

> **Quiz first**
>
> 1. What is a flyweight over a buffer? Name the C++ equivalent.
> 2. How many bytes does it allocate per decoded message?
> 3. You add the flyweight to a list for three messages in a row. What does the list hold?
> 4. Who owns the bytes under the flyweight?

### 5. A flyweight is a cursor over bytes

One object with two fields, a buffer and an offset. Each getter reads at the offset plus a constant. To move to the next message you point it somewhere else.

```java
final class OrderFlyweight {
  private DirectBuffer buf;
  private int offset;

  OrderFlyweight wrap(DirectBuffer b, int o) {
    buf = b; offset = o; return this;
  }
  long orderId() {
    return buf.getLong(offset);
  }
  long price() {
    return buf.getLong(offset + 8);
  }
  int qty() {
    return buf.getInt(offset + 16);
  }
}
```

`DirectBuffer` is Agrona's. In C++ this is a packed struct pointer cast onto the packet, or a `std::string_view`: a view that owns nothing. JOL: the flyweight is 24 bytes, once. An object with these three fields would be 32 bytes per message. Mine also carried a side byte, which made it 40.

### 6. What it saves

Decoding 4,096 messages and reading three fields, per message:

| Decode into | Compiled | Interpreter |
| --- | ---: | ---: |
| Flyweight | 2.6 ns, 0 B | 277 ns, 0 B |
| New object, used then dropped | 2.0 ns, 0 B | 357 ns, 40 B |
| New object, stored in a field | 4.9 ns, 40 B | 386 ns, 40 B |

The middle row is the JIT removing the allocation because the object never escapes. That is a gift, not a promise. The flyweight is 0 bytes by construction, in every mode.

### 7. Where you meet them

SBE decoders are flyweights. I checked a decoder that SBE 1.42.1 generates for itself: it has `wrap(DirectBuffer, int, int, int)`. Agrona's `AsciiSequenceView` wraps ASCII bytes in a buffer as a `CharSequence`, read in its source. Encoders work the same way in reverse: they write fields straight into the outgoing buffer.

Two details. Pass the byte order when the wire is big-endian: `getLong(offset, ByteOrder.BIG_ENDIAN)`. This machine is little-endian. And reading past the end of an Agrona buffer threw `IndexOutOfBoundsException`: its checks are on by default.

> **Gotcha: valid until the next wrap**
>
> I added the flyweight to a list while it visited orders 1000, 1001 and 1002. The list then read 1002, 1002, 1002. It is one object.
>
> The buffer underneath is reused too. I left the flyweight on order 1000, wrote the next packet into the same buffer, and it read 7777. Copy what you need into primitives or your own object before the handler returns.

> **Say it out loud**
>
> *Why can you not keep a flyweight for later?*
>
> It holds no data, only a position in a buffer that someone else will overwrite. Keeping it is keeping a dangling view.

> **Answers**
>
> 1. One reusable object that reads fields at an offset in a buffer. A `string_view` or a struct cast.
> 2. 0, in compiled and interpreted code.
> 3. The same object three times, showing the last message.
> 4. Whoever gave you the buffer, usually the transport. It will reuse it after your callback.

## Burst 3 · Ownership, reset and lifetime

About 9 minutes

> **Quiz first**
>
> 1. A component keeps a reference to an order after it was released. What does it read later?
> 2. `release` is called twice for one object. What happens next?
> 3. Why reset on release and not on acquire?
> 4. A pooled `StringBuilder` once held a 100,000 character message. How big is it now?

### 8. One owner at a time

C++ writes ownership into types: `unique_ptr`, a destructor. Java has neither, so the rule lives in your API and comments. For every reused object decide who acquires it, who releases it, on which thread, and how long a callback argument stays valid. Passing it on hands over the duty to release.

### 9. Use after release

Measured with the pool above. A second component kept a reference to order 42. After release it read id 0 and quantity 0. After the pool handed the object out again it read id 43 and quantity 7: someone else's order.

No exception, no crash, no tool that flags it. It is use after free where the memory is always valid, so it fails as wrong numbers. In a risk check that is worse than a crash.

### 10. Double release

Released twice, the object sat in the pool twice, and the next two `acquire` calls returned the same object. Two owners now overwrite each other. A flag in the object catches it:

```java
void release(Order o) {
  if (o.inPool)
    throw new IllegalStateException(
        "double release");
  o.inPool = true;
  ...
```

`acquire` sets the flag to false before it hands the object out. The pool's constructor sets it to true on every object it creates.

Measured cost of the check: 0.2 to 1.1 ns across the three collectors. Leave it on.

### 11. Reset discipline

I released an order without a reset. The next user was a plain limit order, which never sets `stopPrice`. It read stop price 95 from the previous order. Optional fields are where this bites.

- Reset in `release`, so a stale object never waits in the pool and old references are dropped at once.
- Keep one `reset()` next to the fields, and touch it whenever you add a field.

### 12. Reused containers keep their largest size

A new `StringBuilder` has capacity 16. After one 100,000 character message and `setLength(0)` its capacity was still 147,454, holding 147 KB. An `ArrayList` after 100,000 adds and `clear()` kept an array of 106,710 slots. A pool of such objects settles at pool size times the largest message ever seen.

Reuse itself works: 1,000 short messages through one builder allocated 0 bytes. But `toString()` on it allocated 48 bytes per call for an 8 character message. Read from the builder instead.

> **Use case: order and event objects**
>
> Inbound: a flyweight reads the message in the receive buffer. Copy the fields you keep into an order taken from a pool. The book holds pooled orders and releases each one on its final fill or cancel. Outbound: an encoder flyweight writes into the send buffer. No allocation per message.
>
> The Disruptor does the same by position. For a ring of 1,024 it called my event factory 1,024 times at construction and never again. An event I kept from sequence 0 read sequence 1,024 after the ring wrapped. Same bug as card 9.

> **Say it out loud**
>
> *Explain use after release to someone who knows use after free.*
>
> Same mistake, but the memory is always a valid object, so nothing crashes and no sanitizer fires. You read another order's fields and act on them.

> **Answers**
>
> 1. First a blank order, then whatever order the pool gave that object to next.
> 2. The same object is handed to two owners. Guard with a flag: 0.2 to 1 ns.
> 3. The stale object never sits in the pool, and its references are dropped at once.
> 4. 147 KB. Clearing keeps the capacity.

## Tomorrow: 2 minute recall

*Do this before you start session 8. Answers are on the next page.*

1. Allocation takes about 5 ns. Why pool anything?
2. Which objects should not be pooled?
3. What should a pool be built on, and what not?
4. What does a flyweight hold, and until when is it valid?
5. What do use after release and double release look like at run time?
6. Why does a pooled buffer need a size policy?

## Recall answers

1. To avoid the collections that medium-lived objects cause. With the pool my stress test ran 0 collections instead of 30 pauses of up to 48 ms and one 100 ms full collection.
2. Temporaries. The JIT may remove them, and they die young. Also anything, if your collector already meets your pause target.
3. A preallocated array used as a stack. Not a linked queue: it allocates 24 bytes per release.
4. A buffer reference and an offset. Valid until the next wrap or until the buffer is refilled.
5. Wrong data with no error: another order's fields, or one object with two owners.
6. Reused builders and lists keep their largest size forever: 147 KB after one big message.

## How this was checked

*So you know what to trust*

All numbers were measured in this task on OpenJDK 21.0.13, 4 cores, shared with other work, heap 1 GB, so timings are rough. Sizes come from JOL 0.17, allocation from the thread allocation counter, pauses from the collector log and the JVM's collector counters. Libraries: Agrona 1.23.1, Disruptor 4.0.0, SBE 1.42.1. Agrona was loaded from its own 1.23.1 jar, named on the class path.

- Read in Agrona source: DirectBuffer, AsciiSequenceView.
- Checked with javap: the wrap method of an SBE-generated decoder.

> **Not checked**
>
> - Zing was not run. As far as I know its collector is concurrent, so the ZGC row may be the closer guide. Measure on your platform.
> - Old pooled objects that point at young objects are said to add collector work. I tried: reuse took 72 ns a step against 32 for fresh objects under G1, and 42 against 50 under Parallel. No clear result, so it is not in the session.
> - A stack pool against a queue pool for cache warmth: no clear difference here, left out.
> - Pools shared between threads were not tested. Only single-threaded cost of the containers.
> - Why collectors charge for survivors, and all C++ comparisons, are general knowledge.
> - Real order flow allocates far less than my stress test. The pause counts show the mechanism, not your numbers.

---

# Session 8: Strings, symbols and ids without garbage

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What a `String` is in memory, and what the common String calls allocate.
- How to look up a symbol and read an id straight from a message buffer with no allocation.
- How to parse and format numbers in place, and where a reused `StringBuilder` still allocates.

All numbers are measured on OpenJDK 21. See the last page for how, and for what was not checked.

## Burst 1 · What a String costs

About 7 minutes

> **Quiz first**
>
> 1. How many objects is the String `"BHP.AX"`, and how many bytes in total?
> 2. A String caches its hash code. Why does that not help for a symbol you just read from the wire?
> 3. Which allocates more: `sym + "-" + i` or `String.format("%s-%d", sym, i)`?
> 4. Does C2 remove the temporary String in `map.get(new String(bytes))`?

### 1. Every String is two objects

A `String` holds four fields: a reference to a `byte[]`, a one byte `coder`, a cached `hash` and a flag. The characters live in the separate array.

```text
String { hash, coder, hashIsZero, value }
                                     |
                                     v
                  byte[] { 'B','H','P',... }
```

Text that fits in Latin-1 uses one byte per character. One character outside Latin-1 switches the whole String to two bytes per character. This is compact strings, on by default.

| Measured with JOL | Bytes |
| --- | ---: |
| String object alone | 24 |
| Empty String with its array | 40 |
| `"BHP.AX"`, 6 characters | 48 |
| 13 character order id | 56 |
| 20 character order id | 64 |
| 6 characters, one not Latin-1 | 56 |

C++ comparison: `std::string` keeps short text inside the object. Java has no such small string optimisation. Every String, however short, is a header plus a second object behind a pointer.

### 2. The hash is cached per object

`hashCode()` computes the hash on the first call and stores it in the object. A constant symbol held in your reference data pays once.

A String you build from wire bytes is a new object. Its cache is empty. So every message pays for the allocation, the hash and then the `equals`.

### 3. What common calls allocate

Bytes per call in a hot loop. Where the interpreter differs it is shown after the slash.

| Call | Bytes |
| --- | ---: |
| `new String(bytes, off, 6, US_ASCII)` | 48 |
| `msg.substring(a, a + 6)` | 48 |
| `msg.split("\\\|")`, 6 fields | 408 / 464 |
| `String.format("%s-%d", sym, i)` | 424 / 480 |
| `sym + "-" + i` | 56 |
| `Long.toString(id)`, 13 digits | 56 |
| `Double.toString(price)`, average | 117 |
| `sym.getBytes(US_ASCII)` | 24 |
| `parseInt(msg.substring(..))` | 24 / 48 |
| `Double.parseDouble(text)` | 64 |
| `Long.parseLong(text)` | 0 |

Three things to notice. `substring` copies the bytes, so it costs the same as a new String. Plain `+` concatenation allocates only its result. `format` costs about eight times more than the concatenation it replaces.

> **Gotcha**
>
> `split`, `substring` and `format` are the three calls that turn a parser into a garbage source. One `split` of a six field message is over 400 bytes. At 100,000 messages a second that is 40 MB of garbage a second from one line.
>
> The usual place they hide is a log line or an exception message built on the hot path. Session 4, Hidden allocations, shows how to find them.

### 4. The temporary key is not free

```java
// symbol bytes sit in the receive buffer
Integer id = symbolIds.get(
    new String(buf, off, len, US_ASCII));
```

The String never escapes, so you might expect escape analysis to remove it. It did not: 48 bytes per lookup for a 6 character symbol, in C2 as well as in the interpreter. Session 1 saw about 56 with longer symbols. The lookup took about 31 ns against about 9 ns for the allocation free version in burst 2.

> **Say it out loud**
>
> *Why is a String built from the wire expensive even though String caches its hash?*
>
> Model answer: the cache lives in the String object. A String built from wire bytes is a new object with an empty cache. So each message allocates two objects, about 48 bytes for a short symbol, then hashes the text, then compares it. The cache only helps Strings that live a long time.

> **Answers**
>
> 1. Two objects: the String, 24 bytes, and its byte array, 24 bytes. 48 in total.
> 2. The cache is a field of the object. A String built from the wire is new, so its cache is empty every time.
> 3. `format`: about 424 bytes against 56 for the concatenation.
> 4. No. It measured 48 bytes per lookup in C2.

## Burst 2 · Text as bytes and ids

About 8 minutes

> **Quiz first**
>
> 1. You have a `CharSequence` view over the buffer that holds the same text as a String. What does `string.equals(view)` return?
> 2. How can an 8 character ASCII symbol become a map key with no object at all?
> 3. When should symbol text be turned into an int id?
> 4. Why is a reusable view a dangerous key to store in a map?

### 5. Leave the text in the buffer

The bytes are already in your receive buffer. A view object points at them: buffer, offset, length. You keep one view and point it at each field in turn. This is the flyweight from session 7.

```java
// Agrona
AsciiSequenceView view =
    new AsciiSequenceView();     // once

view.wrap(buffer, offset, length);
char first = view.charAt(0);     // 0 bytes
```

Wrapping and reading through the view measured 0 bytes. It is the Java version of `std::string_view`, with the same lifetime rule: the view is only valid while the buffer still holds that message.

### 6. A view is not a String

`String.equals` first checks that the other object is a String. A view is not, so `"BHP.AX".equals(view)` is false even when the text is identical. `contentEquals(view)` is true and measured 0 bytes.

To test a field against a constant, compare the bytes: `Arrays.equals` with two ranges measured 0 bytes. It is the `memcmp` of Java.

> **Gotcha**
>
> **Lookup.** Agrona's `AsciiSequenceView` does not define `equals` or `hashCode`, so it never matches a String key. A lookup with it in a map keyed by String missed in my test.
>
> **Storage.** I wrote a view class of my own that hashes and compares by content, put one into a `HashMap` as a key, then wrapped it over the next field. The entry was still in the map and could not be found again. A stored key must never change.

### 7. Pack a short symbol into a long

Eight ASCII bytes fit in one `long`. The packed value is a perfect key: equal text gives an equal long, and there is nothing to allocate or hash character by character.

```java
static long pack(byte[] b, int off, int len) {
  long v = 0;                    // len <= 8
  for (int i = 0; i < len; i++)
    v = (v << 8) | (b[off + i] & 0xff);
  return v;
}

int id = (int) idsByPacked.get(
    pack(buf, off, len));  // Long2LongHashMap
```

| Symbol lookup, 2,000 symbols | Bytes | Time |
| --- | ---: | ---: |
| `new String` then `HashMap.get` | 48 | 31 ns |
| `pack` then Agrona `Long2LongHashMap` | 0 | 9 ns |

Symbols longer than 8 bytes need two longs, or a hash of the bytes followed by a byte compare.

### 8. Turn text into an id once

> **Use case**
>
> Symbols arrive as text and are used millions of times a day. Give each one a small int id when you load reference data, before the session opens.
>
> On the hot path the text is touched once, at the edge, to find the id. Everything after that, the order book, positions, risk limits, is an array indexed by the id. Text comes back only when a message leaves, copied from a `byte[]` you prepared at load time.
>
> An unknown symbol should be a reject, not a new String.

> **Say it out loud**
>
> *How do you get from symbol text in a FIX message to the order book without allocating?*
>
> Model answer: I never build a String. I pack the symbol bytes into a long, or hash them, and look that up in a primitive map that was filled at load time. That gives an int id. The book, positions and limits are arrays indexed by that id. The original text stays in the buffer.

> **Answers**
>
> 1. False. `String.equals` requires the other object to be a String. Use `contentEquals`.
> 2. Pack its 8 bytes into one `long` and use a primitive long map.
> 3. Once, at reference data load. The hot path only maps text to id at the edge.
> 4. The view is reused, so the key changes under the map and the entry can no longer be found.

## Burst 3 · Numbers in and out

About 8 minutes

> **Quiz first**
>
> 1. How do you parse the digits at positions 40 to 44 of a message without `substring`?
> 2. Why should a price from the wire not go through `Double.parseDouble`?
> 3. You reuse one `StringBuilder` with `setLength(0)`. Which appends still allocate?
> 4. A default `StringBuilder` is filled with a 45 character line, field by field. How many arrays does it allocate?

### 9. Parse integers in place

Since Java 9 the JDK can parse a range of any `CharSequence`. Agrona can parse straight from a buffer.

```java
// JDK: no substring needed
long qty = Long.parseLong(msg, from, to, 10);

// Agrona DirectBuffer
long q2 = buffer.parseLongAscii(off, len);
int  n  = buffer.parseNaturalIntAscii(
              off, len);        // no sign
```

All three measured 0 bytes. The `substring` version measured 24 bytes in C2 and 48 in the interpreter.

### 10. Prices: scaled long, not double

`Double.parseDouble` allocated 64 bytes per call in my test, and you first need a String to give it: 112 bytes in total. It also returns a binary fraction, which cannot hold most decimal prices exactly. `0.1 + 0.2` prints `0.30000000000000004`.

Parse the digits yourself into a fixed point `long`. With four implied decimals, `"45.6700"` becomes `456700`.

```java
static long price4(byte[] b, int off, int n) {
  long v = 0; int dec = -1;
  for (int i = off; i < off + n; i++) {
    byte ch = b[i];
    if (ch == '.') { dec = 0; continue; }
    v = v * 10 + (ch - '0');
    if (dec >= 0) dec++;
  }
  if (dec < 0) dec = 0;
  for (; dec < 4; dec++) v *= 10;
  return v;
}
```

| Price parse | Bytes | Time |
| --- | ---: | ---: |
| `new String` then `parseDouble` | 112 | 22 to 28 ns |
| `price4` into a long | 0 | 5 ns |

This sketch has no validation. A real one rejects bad characters, a sign where none is allowed, too many decimals and overflow. Session 19 covers the codecs that do this for you.

### 11. Write numbers into the buffer

```java
// allocates a String, then a byte[]
byte[] t = Long.toString(id)
               .getBytes(US_ASCII);

// Agrona MutableDirectBuffer: returns length
int n = out.putLongAscii(offset, id);
```

| Write a 13 digit id | Bytes | Time |
| --- | ---: | ---: |
| `toString().getBytes()`, then copy | 88 | 28 to 30 ns |
| Agrona `putLongAscii` | 0 | 10 ns |

> **Use case**
>
> Client order ids. If you choose the format, make it a number: a `long` counter written with `putLongAscii` and read back with `parseLongAscii`. The id is then a primitive map key, as in session 5.
>
> If the other side chooses the text, copy its bytes once into a preallocated store next to your own numeric order id. Echo it from there. Do not keep it as a String.

### 12. A reused StringBuilder

One builder per thread, reset with `setLength(0)`, is the standard way to build text without garbage. It works, with two exceptions.

| On a reused builder | Bytes |
| --- | ---: |
| append String, char and long | 0 |
| `append(double)` | 104 |
| `toString()` at the end | 64 |
| Fresh `new StringBuilder()` each time, 45 chars | 200 |
| Fresh `new StringBuilder(64)` each time | 104 |

`toString()` always copies into a new String. If the text is going to a buffer, copy the characters out of the builder instead, or write into the buffer directly as in card 11. Doubles allocate even into a reused builder on JDK 21, one more reason to keep prices as longs.

### 13. Builders that grow

A default builder holds 16 characters. When it is full it allocates a new array of twice the size plus two and copies. Measured capacities: 16, 34, 70, 142, 286.

> **Gotcha**
>
> **Growth on the hot path.** A 45 character line built from short appends into a default builder allocates three arrays: 16, 34 and 70. In one append, two: 16 and 45. Size the builder once for your longest line.
>
> **It never shrinks.** A builder that once held 5,000 characters kept a capacity of 9,214 after `setLength(0)`. One huge message makes a reused builder big for good.
>
> **One odd character doubles it.** Appending one character outside Latin-1 to a `StringBuilder(64)` took its footprint from 104 to 168 bytes, and `setLength(0)` did not switch it back.

> **Say it out loud**
>
> *How would you read a FIX price and quantity, and write your own order id, without creating garbage?*
>
> Model answer: I parse the quantity digits straight from the buffer into a long. I parse the price into a fixed point long with a known number of decimals, never a double. My order id is a long counter that I write as ASCII digits directly into the outgoing buffer. No String is created at any step.

> **Answers**
>
> 1. `Long.parseLong(msg, 40, 45, 10)`, or Agrona `parseLongAscii` on the buffer.
> 2. It needs a String, it allocated 64 bytes itself, and a double cannot hold most decimal prices exactly.
> 3. `append(double)`, 104 bytes, and the final `toString()`, which copies.
> 4. Three: 16, 34, then 70. Two in one append.

## Tomorrow: 2 minute recall

*Do this before you start session 9. Answers are on the next page.*

1. What are the two objects in every String, and what does a 6 character ASCII symbol cost in total?
2. Why does the cached hash not help for a String built from wire bytes?
3. Name the three String calls that most often create garbage in a parser.
4. `string.equals(view)` is false for identical text. Why, and what do you call instead?
5. How do you turn an 8 byte symbol into a map key with no allocation?
6. Which two operations on a reused `StringBuilder` still allocate?

## Recall answers

1. The String object, 24 bytes, and its `byte[]`. 48 bytes for 6 characters.
2. The hash is stored in the object, and each String from the wire is a new object with an empty cache.
3. `split`, `substring` and `String.format`.
4. `equals` requires a String. Call `contentEquals`, or better, do not compare text at all: map it to an id.
5. Pack the bytes into one `long` and look it up in a primitive long map filled at load time.
6. `append(double)` and `toString()`. Growing past the capacity is the third.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores, compressed pointers on, Agrona 1.23.1. A review rerun with only that Agrona jar on the classpath gave the same Agrona numbers.

- Object sizes with JOL 0.17.
- Bytes per call with `getThreadAllocatedBytes`, in a hot compiled loop, again with `-Xint`, and again with escape analysis off. The last two agreed with each other.
- `equals`, `contentEquals`, the view lookups, the changed key, builder capacities and builder footprints, by running them.
- The `price4` sketch against `Double.parseDouble` on 64 prices: same results.
- `CompactStrings` is on by default, read from `-XX:+PrintFlagsFinal`.
- `String.format` gave 424 bytes in most runs and 448 in two.

**Read in source**: JDK 21 `String.java` (fields, lazy hash, `equals`), `AbstractStringBuilder.java` and `ArraysSupport.java` (growth rule), `Long.java` (range parse, since 9), `HashMap.java` (which side `equals` is called on). Agrona method names from the 1.23.1 jar with `javap`.

**Rough, not exact**: every timing. They are best of 8 runs on a shared 4 core machine. Trust the ratios, not the nanoseconds. Allocation numbers depend on text length: longer text means bigger arrays.

> **Not checked**
>
> - **Zing and other JDKs.** Nothing here was run on Azul Zing or on a JDK other than 21. Sizes, and what `append(double)` allocates, may differ. Measure on your platform.
> - **C++ comparisons.** The small string optimisation and `std::string_view` are general knowledge, not checked here.
> - **FIX details.** The examples use a FIX-like message with `|` as the separator. Real FIX framing is session 19.
> - **Views that do match.** A view class with a String compatible `hashCode` and its own `equals` did find String keys in `HashMap` when I tried it. That relies on which side `equals` is called on. Do not build on it.

---

# Session 9: JIT compilation

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- How a method moves from the interpreter to C1 to C2, and why the first orders of the day are slow.
- What C2 inlines, what it refuses to inline, and how that shapes interfaces on the hot path.
- What a deoptimisation is, what it costs, and how to see one in the logs.

All numbers are measured on OpenJDK 21. See the last page for how, and for what was not checked.

## Burst 1 · From bytecode to machine code

About 8 minutes

> **Quiz first**
>
> 1. Your jar holds bytecode, not machine code. Name the three ways the JVM can run a method.
> 2. Roughly how many calls does a method need before C2 compiles it?
> 3. How much slower is the interpreter than C2 on a small order handler: 5 times, 20 times or more than 50 times?
> 4. In a compilation log you see `made not entrant` next to a method. Is that bad?

### 1. Three ways your code runs

In C++ the compiler runs once, before you ship. In Java it runs inside the process, while you trade. Every method starts in the **interpreter**. Methods that are used a lot are compiled by **C1**, a fast compiler that also inserts profiling. Methods that stay hot are compiled again by **C2**, a slow compiler that optimises hard using that profile.

| Level | What runs |
| --- | --- |
| 0 | Interpreter |
| 1 | C1, no profiling |
| 2 | C1, call and loop counters only |
| 3 | C1, full profiling |
| 4 | C2, optimised using the profile |

The usual path is 0, then 3, then 4. Think of it as profile guided optimisation that is redone on every start of the process.

### 2. What triggers a compile

The JVM counts calls and loop iterations per method. Compilation runs on background threads. Your thread keeps running the old version until the new one is ready.

| Default on this JVM | To C1 | To C2 |
| --- | ---: | ---: |
| Calls | 200 | 5,000 |
| Or calls plus loop iterations,<br>after a minimum of calls | 2,000<br>100 | 15,000<br>600 |
| Loop iterations, to replace a<br>running loop | 60,000 | 40,000 |

The JVM scales these numbers up when its compile queues are long. Replacing a loop while it runs is called on stack replacement, OSR.

### 3. How fast each level is

One small order handler: a limit check and a fee, built from four small methods. Steady state, each level forced with a flag.

| Forced to run as | ns per order |
| --- | ---: |
| Interpreter only | 100 |
| C1 with full profiling, level 3 | 7.5 |
| C1 without profiling, level 1 | 3.4 |
| C2, the default end state | 1.5 |

The interpreter is about 65 times slower than C2 here. Profiling costs too: level 3 is twice as slow as level 1.

### 4. Why the first orders are slow

The same handler from a cold start, orders sent back to back, timed in batches of 100.

| Orders since start | ns per order |
| --- | ---: |
| First 1,000 | 110 to 360 |
| 2,000 to 10,000 | 38 |
| 20,000 to 500,000 | 7 to 9 |
| After 600,000 to 800,000 | 1.7 to 1.9 |

My reading of the steps: interpreter first, then small methods in C1 with the loop still interpreted, then everything in C1 with profiling, then C2. The last step came after 6,000 to 8,000 calls of the loop method, different on each run. Raising the C2 call threshold tenfold did not move it, so I cannot name the trigger.

> **Gotcha**
>
> The thresholds count calls, not seconds. A quiet process does not warm up by waiting. A path that runs 50 times a day stays in the interpreter all day.
>
> Session 10, Warm-up, is about getting through this before the market opens.

### 5. Reading the compilation log

`-XX:+PrintCompilation` prints one line per compile. Columns: milliseconds since start, compile id, flags, level, method, bytecode size.

```text
29  11     3  Exp09::onOrder (23 bytes)
30  16     4  Exp09::onOrder (23 bytes)
31  11     3  Exp09::onOrder (23 bytes)
                made not entrant
31  19 %   4  Exp09::batch @ 6 (74 bytes)
```

`%` is an OSR compile. `made not entrant` means: do not enter this version again. Here the level 3 version is retired one millisecond after the level 4 version arrives. That is normal. A level 4 version made not entrant is the one to worry about. Burst 3 explains it.

> **Say it out loud**
>
> *Why are the first orders after a restart slow, and why does waiting not fix it?*
>
> Model answer: every method starts in the interpreter, which was about 65 times slower than C2 in my test. A method is compiled by C1 after about 200 calls and by C2 after about 5,000. The counters count executions, so an idle process stays cold. The code has to be run, with realistic inputs, before it is fast.

> **Answers**
>
> 1. The interpreter, code compiled by C1, and code compiled by C2.
> 2. About 5,000 calls by default, fewer if it loops a lot. About 200 calls for C1.
> 3. More than 50 times. It measured about 65 times.
> 4. Not when it is a level 3 version being replaced by level 4. It is a warning sign on a level 4 version.

## Burst 2 · Inlining and call sites

About 8 minutes

> **Quiz first**
>
> 1. C2 limits inlining by method size. Size of what?
> 2. An interface call site has only ever seen one implementation class. What does C2 do with it?
> 3. The same call site now sees three classes in an even mix. What changes?
> 4. What happens to a method with more than 8,000 bytes of bytecode?

### 6. Inlining comes first

Inlining copies the body of the called method into the caller. As in C++, it is the optimisation that makes the others possible. Once the code is in one piece, the compiler can remove repeated checks, keep values in registers and drop objects that never escape.

The difference from C++: the JIT decides at run time, from the profile, and only for code that is hot.

### 7. Size limits

The limits are in bytes of bytecode, not lines of source. `javap -c` shows the size of a method.

| Default on this JVM | Value |
| --- | ---: |
| `MaxInlineSize`: inlined even when not hot | 35 |
| `FreqInlineSize`: limit for a hot method | 325 |
| `MaxInlineLevel`: depth of nested inlining | 15 |

I called three methods from a hot loop and read what C2 printed with `-XX:+PrintInlining`.

| Method size | C2 said |
| --- | --- |
| 35 bytes | `inline (hot)` |
| 222 bytes | `inline (hot)` |
| 442 bytes | `hot method too big` |

The 442 byte method still gets compiled, as its own unit, and is reached by a real call. What you lose is optimisation across the call.

### 8. One type, two types, many types

An interface call does not say which class is behind it. The profile records which classes actually arrive at each call site. C2 then inlines the common case behind a cheap type check.

| Classes seen at the call site | ns per call | C2 did |
| --- | ---: | --- |
| 1 | 0.5 | inlined it |
| 2 | 0.5 | inlined both |
| 3 | 2.6 | virtual call |
| 4 | 2.6 | virtual call |

The names are monomorphic, bimorphic and megamorphic. The profile holds two classes per call site by default, `TypeProfileWidth = 2`. All four classes were loaded in every run, so the result comes from what the call site saw, not from what exists.

The table is for an even mix. C2 also inlines one dominant class. With three classes and one of them taking 94% of the calls it still printed `inline (hot)`: 0.8 ns. At 88% it made a virtual call. The limit is `TypeProfileMajorReceiverPercent = 90`.

Inlined is not always free. Session 13 has a two class site that was inlined and still six times slower.

C++ comparison: a megamorphic call is your ordinary virtual call. The one and two type cases are what a C++ compiler does with speculative devirtualisation in a profile guided build.

> **Use case**
>
> **Designing interfaces for the hot path.**
>
> - Keep each hot call site to one or two implementation classes, or to one class that takes nearly all the calls. Wire the hot path at startup from concrete classes.
> - A shared helper that takes an interface and sees a mix of many classes is megamorphic for all its callers.
> - If behaviour varies per instrument, prefer data: an int id and a table, or a switch.
> - Keep hot methods small. Move the rare branch, such as the reject or the log line, into its own method.

> **Gotcha**
>
> **Huge methods are never compiled.** HotSpot does not compile a method over 8,000 bytes of bytecode. I generated one of 8,802 bytes, then the same work split into four methods.
>
> | Same 800 statements | ns per call |
> | --- | ---: |
> | One method, 8,802 bytes | 6,427 |
> | Four methods of 2,202 bytes | 608 |
> | One method, limit switched off | 608 |
>
> The big method stayed in the interpreter, ten times slower, and no log line warns you. Generated parsers and very long switch statements are where this bites.

> **Say it out loud**
>
> *Why can passing a third implementation through a shared call site slow down callers that never use it?*
>
> Model answer: C2 inlines an interface call when the site has seen one or two classes, or one class takes about 90% of the calls. Three classes in an even mix make it megamorphic: a real virtual call. In my test that took a call from 0.5 to 2.6 ns, and it stops the optimisations that inlining allows.

> **Answers**
>
> 1. Bytes of bytecode. 35 for any method, 325 for a hot one, by default.
> 2. It inlines that implementation behind a type check.
> 3. The site is megamorphic. C2 emits a virtual call and inlines nothing: 2.6 ns against 0.5.
> 4. HotSpot never compiles it. It stays in the interpreter.

## Burst 3 · Deoptimisation

About 7 minutes

> **Quiz first**
>
> 1. C2 compiled a method while one branch had never been taken. What is in the machine code for that branch?
> 2. What happens the first time that branch is taken?
> 3. Who pays: only the rare order, or the normal orders after it as well?
> 4. Which log option shows deoptimisations and their reason?

### 9. C2 bets on the profile

C2 compiles for what the profile has seen. A branch that was never taken is not compiled. A call site that saw one class is compiled for that class. In place of the missing code C2 leaves a trap.

```java
long handle(int type, long v) {
  if (type == CANCEL_ALL)   // never seen yet
    return slowPath(v);     // -> trap
  return v * 3 + 1;         // compiled
}
```

### 10. When the bet fails

When execution reaches a trap, the JVM rebuilds the interpreter state and carries on in the interpreter. This is a **deoptimisation**. The compiled code for the method is thrown away, and the method is profiled and compiled again later.

With `-Xlog:deoptimization=debug` the two cases look like this, shortened:

```text
level=4 Exp09.handle(IJ)J trap_bci=3
        unstable_if reinterpret
level=4 Exp09.callSite(..)J trap_bci=22
        class_check maybe_recompile
```

`unstable_if` is a branch that was assumed never taken. `class_check` is a new class at a call site. In the compilation log the level 4 method is then `made not entrant`.

The last word is the action. With `reinterpret` the code was discarded at the first trap. With `maybe_recompile` it was kept and hit the trap three times before it was discarded.

### 11. What it costs

A warm handler, then the rare branch for the first time. A warm call took about 45 ns including the timer. The first rare call took 20,500 ns. Rare calls after it took 150 to 400 ns.

The caller suffers too, because the handler was inlined into it. A loop of 1,024 orders with one rare order in it:

| Loop of 1,024 orders | Time |
| --- | ---: |
| Warm, before | 0.63 µs |
| First pass with the rare order | 47 to 57 µs |
| Next three passes | 18 to 80 µs |
| Pass 2,000 | 0.63 µs |

Almost all of those orders are normal ones. They stayed slow until C2 had compiled the code again. A second class appearing at a one class call site did the same: 0.83 µs, then 39 µs, then 0.68 µs much later.

> **Gotcha**
>
> **The rare path that first runs mid session.** The first cancel all, the first reject, the first trading halt, the first order of a new type. Each can deoptimise the hot handler in the middle of the day. The spike was tens of microseconds here and it hit the normal orders that followed.

### 12. How to look

```text
-XX:+PrintCompilation
-XX:+UnlockDiagnosticVMOptions
-XX:+PrintInlining
-Xlog:deoptimization=debug
-XX:+PrintFlagsFinal   # your real defaults
```

> **Say it out loud**
>
> *What is a deoptimisation and why does it matter for latency?*
>
> Model answer: C2 compiles only what the profile has seen and leaves traps for the rest. When a trap is hit, the compiled method is discarded and the code runs in the interpreter until it is compiled again. In my test one rare order made a warm loop about 80 times slower, and normal orders stayed slow for many passes.

> **Answers**
>
> 1. No real code, only a trap back to the JVM.
> 2. A deoptimisation: the interpreter takes over and the compiled method is discarded, at once here.
> 3. Both. The normal orders that follow run in slower code until C2 recompiles.
> 4. `-Xlog:deoptimization=debug`. `-XX:+PrintCompilation` shows the method made not entrant.

## Tomorrow: 2 minute recall

*Do this before you start session 10. Answers are on the next page.*

1. Name the three execution modes and the usual order of levels.
2. Roughly how many calls before C1 compiles a method, and before C2 does?
3. What are the two inlining size limits, and in what unit?
4. How many classes can a call site see before C2 stops inlining it?
5. What does HotSpot do with a method of more than 8,000 bytes of bytecode?
6. What is a deoptimisation, and name two things that trigger one.

## Recall answers

1. Interpreter, C1, C2. Levels 0, then 3, then 4.
2. About 200 for C1 and about 5,000 for C2, by default, fewer for methods with hot loops.
3. 35 bytes of bytecode for any method and 325 for a hot method.
4. Two. With three in an even mix it becomes a virtual call: 2.6 ns against 0.5 in my test. One class with over 90% of the calls is still inlined.
5. It never compiles it. The method runs in the interpreter, ten times slower in my test.
6. Compiled code is discarded because a bet failed, and the method runs interpreted until recompiled. A branch never taken before, and a new class at a call site.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores.

- Every default value, read from this JVM with `-XX:+PrintFlagsFinal`.
- Level timings with `-Xint`, `-XX:TieredStopAtLevel` set to 1 and to 3, and the default.
- The cold start table: 200,000 batches of 100 orders, each batch timed. A review rerun, three times and with `Tier4InvocationThreshold` at 50,000, gave the range for the last step.
- Inlining decisions and log lines, copied from the output of the flags shown. Method sizes from `javap`. The dominant class numbers and the trap counts come from a review rerun.
- The 8,802 byte method never appeared in the compilation log. With `-XX:-DontCompileHugeMethods` it ran at full speed.
- Deoptimisation times with `System.nanoTime` around single calls and around loops of 1,024 calls.

**Read in source**, JDK 21: the five levels and the threshold rule in `compilationPolicy.hpp`, the 8,000 byte limit in `compiler_globals.hpp`, the inline limits in `c2_globals.hpp` and `bytecodeInfo.cpp`.

**Rough, not exact**: every timing. Shared 4 core machine, best of 5 runs for steady state, single runs for the cold start and deoptimisation tables. The spikes will be different on your hardware. The shape will not.

> **Not checked**
>
> - **Zing.** Not run. Azul's documentation says its optimising compiler is Falcon, built on LLVM, not C2. The thresholds, limits and log formats here are HotSpot's.
> - **Which level ran when** in the cold start table is my reading of the timings and thresholds. I did not match each batch to a log line.
> - **C++ comparisons**, the list of what inlining enables, and the advice about shared helpers are general knowledge, not measured here.
> - **Other limits.** C2 has more inlining rules than the three shown, such as the size of already compiled code. Not tested here.

---

# Session 10: Warm-up

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- The three kinds of cold in a freshly started JVM, and what each costs.
- How to warm a trading process with synthetic traffic, and how warm-up can teach the compiler the wrong thing.
- What saved compiler profiles do, and how to keep fake orders from doing real damage.

Timings are measured on OpenJDK 21. Figures from Azul and OpenJDK documents are marked as read. See the last pages for how, and for what was not checked.

## Burst 1 · What cold costs

About 7 minutes

> **Quiz first**
>
> 1. A JVM has been up for an hour but has handled no orders. Is it warm?
> 2. Roughly how long does the very first lambda in a process take: 4 nanoseconds, 4 microseconds or 4 milliseconds?
> 3. You warm up with 2,000 orders. Is the code in its final compiled form?
> 4. You warm up one engine object and then trade on a second object of the same class. Does the second one start cold?

### 1. Three kinds of cold

A C++ binary runs the same machine code on its first order as on its millionth. Only caches, page faults and branch predictors are cold. A JVM is different. It can be cold in three ways.

- **Not loaded.** Classes, lambdas and string concatenation are set up on first use.
- **Not compiled.** Code starts in the interpreter. Session 9 covered this.
- **Not in cache.** The CPU has forgotten the code and data. C++ has this one too.

### 2. First use is measured in milliseconds

| First time in the process | Time |
| --- | ---: |
| First lambda | 4 to 11 ms |
| Each new lambda after that | 0.2 to 0.6 ms |
| Each new shape of `+` on strings | 5 to 30 ms |
| First use of a trivial class | 0.08 ms |
| The same call a second time | 1 to 4 µs |

These ran on a busy machine, so read them as orders of magnitude. The point stands: a line of code that has never run can cost a thousand times more than one that has.

### 3. Warm-up is counted in orders

I sent one order every 50 microseconds to a cold engine and timed each one. Every figure includes the timer, which is most of the last row.

| Order number | Median time |
| --- | ---: |
| 1 | 5,000 ns |
| 2 to 200 | 300 ns |
| 201 to 500 | 120 ns |
| 501 to 5,000 | 50 to 60 ns |
| After 6,000 | 40 ns |

The drops begin at about 200 calls, where C1 starts. The last comes somewhere after 5,000, once C2's code is in. Session 9 has the thresholds, and shows that the last step does not land on a fixed count. Nothing here depends on the clock. An idle hour changes nothing.

### 4. How much is enough

Warm up with N orders, wait half a second, then time the next 1,000 live orders in a loop.

| Warm-up orders | ns per live order |
| --- | ---: |
| 0 | 350 |
| 200 | 310 |
| 2,000 | 76 |
| 20,000 | 56 to 365 |
| 200,000 | 5 |
| 2,000,000 | 5.5 |

20,000 was not enough here. Two runs gave 56 and 365 ns, which suggests the code was still being compiled or replaced. Passing a threshold starts a compile. It does not mean every caller has been recompiled around it.

Do not guess the number. Measure the first live orders after your warm-up, as this table does. Azul's ReadyNow training guide asks for at least 10,000 executions of every important method per run, which is a useful floor.

### 5. Profiles belong to the code

In every run above the live engine was a new object. Only its class had been warmed. It was fast anyway. The profile and the compiled code belong to the method, not to the object.

So warm-up can run on its own engine instance with its own books and positions. What it cannot warm is the live object's memory. That is the third kind of cold.

> **Use case**
>
> **The opening auction.** The process was restarted overnight. Before the open there is little traffic, so nothing has been compiled. Then the busiest and most valuable minute of the day arrives. Without warm-up those first orders run cold, about 70 times slower than warm code in the table above.

> **Say it out loud**
>
> *Why does a JVM that has been running for an hour still handle its first order slowly?*
>
> Model answer: warm-up is counted in executions, not time. Until a method has run a few thousand times it is interpreted or only lightly compiled, and the first use of a class or lambda also pays for loading and linking. An idle process has done none of that. The code has to be run before the open, with realistic traffic.

> **Answers**
>
> 1. No. Nothing was executed, so nothing was compiled.
> 2. Milliseconds, 4 to 11 here. It sets up the lambda machinery.
> 3. No. C1 has compiled it but C2 has not: 76 ns per order against 5.
> 4. No. The compiled code belongs to the class. Only the object's memory is cold.

## Burst 2 · Warming up with synthetic traffic

About 8 minutes

> **Quiz first**
>
> 1. Your warm-up sends only buy orders. What happens on the first live sell?
> 2. Warm-up uses a mock gateway class so that nothing reaches the exchange. What does C2 learn?
> 3. After warming with two different mock classes, live traffic uses only the real gateway. Is the call site fast again?
> 4. A fully warm thread sleeps for 20 ms. Is its next call as fast as before?

### 6. The idea

Before the open, push realistic messages through the real code path until the compiler has finished with it. Replay recorded traffic or generate it. Cover every message type, both sides, accepts and rejects, cancels and amends, and the rare paths you care about. Each one enough times to reach C2.

### 7. Wrong profile: the missing branch

C2 compiles only what it has seen. I warmed the engine with two million orders, then sent 20 live buys, then live sells, then 1,000 mixed orders.

| Warm-up had | First live sell | Next 1,000 |
| --- | ---: | ---: |
| Buys only | 23,000 ns | 130 to 220 ns |
| Buys and sells | 75 ns | 6 ns |

The last column is per order. The first sell hit a trap and deoptimised the handler, exactly as in session 9. The mixed orders behind it were slow too. Two million warm-up orders did not help, because none of them was a sell.

### 8. Wrong profile: the mock

The obvious way to keep fake orders off the market is a mock gateway class. The engine calls `gateway.send()` through an interface. I warmed it in three ways, then traded with the real gateway.

| Warmed with | First live<br>order, µs | Next 1,000,<br>ns each | Steady,<br>ns each |
| --- | ---: | ---: | ---: |
| Real class | 2 | 5 to 6 | 4.0 to 4.9 |
| One mock | 14 to 25 | 260 to 345 | 5.0 |
| Two mocks | 58 to 91 | 190 to 365 | 5.5 |

> **Gotcha**
>
> Warm-up through a mock trains the compiler for the mock. The first real order meets a class the call site has never seen, and the handler is deoptimised at the worst moment of the day.
>
> With two mocks the site has seen three classes. Session 9 showed that this leaves a virtual call. It was the slowest in every run. The steady gap between the first two rows is inside the noise.

The rule: at every hot call site, warm-up must use the same classes as live trading. Make the difference between fake and real a piece of data, such as a flag or a destination, checked at the very edge.

### 9. Wrong profile: traffic that is too tidy

- One symbol, one price, no fills. Branches that depend on the data are never taken.
- Too few of each kind. A rare path run 50 times stays interpreted.
- Tiny books and maps. Live traffic then pays for the resize, as in session 1.

### 10. Staying warm

The third kind of cold comes back whenever the thread stops. Same warm engine, same call:

| One warm call | Median | 99% |
| --- | ---: | ---: |
| Back to back | 50 ns | 56 to 73 ns |
| After a 20 ms sleep | 0.7 to 1.2 µs | 3 to 10 µs |

The timer starts after the sleep returns. So this is not the wake-up itself but what the thread wakes into, such as caches that have moved on. Session 18 covers keeping a thread spinning on its own core. Many systems also trickle synthetic traffic through the rare paths all day.

> **Say it out loud**
>
> *Why is a mock gateway a bad way to keep warm-up orders off the market?*
>
> Model answer: the compiler specialises each call site for the classes it has seen. Warm up with a mock and the hot path is compiled for the mock. The first real order then deoptimises it, tens of microseconds in my test, and the orders behind it are slow until it is recompiled. Fake or real should be data at the edge, not a different class.

> **Answers**
>
> 1. A deoptimisation. 23,000 ns for that order in my test, and slow orders after it.
> 2. That the call site only ever sees the mock. It inlines the mock.
> 3. Not fully. Three classes have been seen. It was the slowest in every run.
> 4. No. Median 50 ns before, about 1 µs after.

## Burst 3 · Saved profiles and side effects

About 8 minutes

> **Quiz first**
>
> 1. Name three things a fake order can damage if warm-up is careless.
> 2. What does a saved compiler profile contain, and what does it save you?
> 3. Yesterday's profile never saw a trading halt. Today there is one. What happens?
> 4. Which JDK releases brought the ahead-of-time cache to OpenJDK?

### 11. Fake orders have real side effects

A warm-up order runs the real code. Anything the real code touches, it touches.

- **The market.** A fake order that reaches the exchange is a real order.
- **Positions and risk.** Counters and limits now include orders that never existed.
- **Ids and sequence numbers.** Used up, or out of step with the other side.
- **Journals and drop copies.** Downstream systems replay fake trades.
- **Metrics and alerts.** The latency histogram starts the day with interpreter numbers.

> **Use case**
>
> **A safe shape for warm-up.**
>
> - Run it on a separate engine instance built from the same classes. Card 5 says the compiled code is shared.
> - Send through the real gateway class to a destination that goes nowhere, chosen by configuration.
> - Make it impossible to start once a live session is logged on. Check, do not trust.
> - Afterwards assert a clean state: no orders, zero positions, sequence numbers as expected. Then reset metrics.

The part you cannot warm this way is the last step to the wire. Some venues offer test symbols for that. Check your venue's rules.

### 12. Saved profiles: the idea

Synthetic traffic rebuilds every morning what the JIT already knew last night. A saved profile keeps that knowledge on disk: which methods were hot, which types and branches were seen. The next start can compile from it without waiting for thousands of calls.

### 13. Azul ReadyNow

Read in Azul's documentation. Not run here.

```text
-XX:ProfileLogOut=<file>   # write profile
-XX:ProfileLogIn=<file>    # read at start
```

- A feature of Azul Platform Prime. The log records the run's compilation and deoptimisation decisions.
- The guide recommends three training runs, each reading the previous log and writing a new one, with at least 10,000 executions of every important method in each.
- It warns of outliers in production when code runs in a different way than in the training load.
- If input and output are the same file, the input is overwritten, with no error.

### 14. The OpenJDK ahead-of-time cache

Read in the JEPs. Not run here, because it needs a newer JDK than the 21 used for this course.

```text
# JDK 24, JEP 483: training run, then create
java -XX:AOTMode=record
     -XX:AOTConfiguration=app.aotconf ...
java -XX:AOTMode=create
     -XX:AOTConfiguration=app.aotconf
     -XX:AOTCache=app.aot ...
# production
java -XX:AOTCache=app.aot ...
```

- **JEP 483**, JDK 24: the cache stores classes already loaded and linked. That attacks the first kind of cold.
- **JEP 514**, JDK 25: one step creation with `-XX:AOTCacheOutput`.
- **JEP 515**, JDK 25: the cache also stores method profiles from the training run, so the JIT can compile as soon as the process starts. The JVM keeps profiling in production.

JEP 515 stores profiles, not machine code. Compilation still happens at start. Its own example is small: a start that drops from 90 ms to 73 ms.

> **Gotcha**
>
> A saved profile is only as good as the run that made it. If yesterday had no halt and no cancel all, today's first one deoptimises just as before. JEP 483 asks for a training run that exercises typical production code paths.
>
> Saved profiles shorten warm-up. They do not replace thinking about rare paths.

> **Say it out loud**
>
> *Your team wants to warm up by replaying yesterday's orders into the live engine before the open. What do you ask?*
>
> Model answer: where do those orders go, and what state do they leave behind? I want a separate instance of the same classes, the real gateway class pointed at nowhere, a guard against running while logged on, and a check that positions and sequence numbers are clean afterwards. And does yesterday's traffic contain the rare paths we care about, each several thousand times?

> **Answers**
>
> 1. The market, positions and risk, sequence numbers, journals, metrics. Any three.
> 2. What the JIT learned last time: hot methods, types and branches seen. It saves learning them again.
> 3. A deoptimisation. The profile cannot know what the earlier run never did.
> 4. JDK 24 for class loading and linking. JDK 25 for method profiles.

## Tomorrow: 2 minute recall

*Do this before you start session 11. Answers are on the next page.*

1. Name the three kinds of cold.
2. Why does an idle hour not warm a JVM?
3. Warm-up used only buy orders. What does the first live sell cost, and why?
4. Why is a mock class at a hot call site a problem?
5. Give two side effects of fake orders and one way to contain them.
6. What do ReadyNow and the OpenJDK ahead-of-time cache have in common, and what is their shared weakness?

## Recall answers

1. Not loaded, not compiled, not in cache.
2. Compilation is triggered by counts of calls and loop iterations, not by time.
3. A deoptimisation, about 23,000 ns in my test. C2 had left a trap where the sell branch should be.
4. The call site is compiled for the mock. The first real call deoptimises, and with enough different classes the site stays a virtual call.
5. For example positions and sequence numbers. Use a separate instance of the same classes, send to nowhere, and assert a clean state after.
6. Both save what an earlier run learned and use it at the next start. Both are only as good as the training run.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores.

- First use costs: three to five runs of two small programs.
- The order by order table: 40,000 orders, one every 50 µs with the thread spinning in between, medians per range.
- Warm-up length, missing branch and mock tables: warm-up, a 500 ms pause, then live orders on a new engine object. One to three runs each. Ranges show the spread.
- The sleep table: 2,000 back to back calls and 200 calls each after a 20 ms sleep, two runs.

**Read, not run**: Azul's documentation pages for ReadyNow and for training ReadyNow. OpenJDK JEP 483, JEP 514 and JEP 515. Each JEP page names its own release. Everything in cards 13 and 14 comes from those pages.

**Rough, not exact**: every timing. The machine was shared and busy. Trust the orders of magnitude and the direction, not the digits.

> **Not checked**
>
> - **ReadyNow and the ahead-of-time cache** were not run. I cannot say how much they help your platform.
> - **Zing.** Azul's documentation says its optimising compiler is Falcon, not C2. The tables here are HotSpot's and were not repeated on Zing.
> - **The side effect list and the safe shape** are design advice from general knowledge, not something measured.
> - **Cold code over a long day.** Whether HotSpot discards compiled code that has not been used for hours was not checked.
> - **The sleep table.** I did not find out what makes the call after a sleep slow: caches, branch predictors, a move to another core or a CPU that went to sleep.
> - **Why 20,000 orders was unstable** is my reading. I did not look at the compilation log for that run.
> - **The C++ comparison** in card 1 is general knowledge, not measured.

---

# Session 11: Garbage collectors

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What decides the length of a pause, and why a short pause log does not mean no stalls.
- How the stop-the-world collectors, the concurrent ones and Azul's C4 differ, and what each costs.
- How to choose heap and collector for a gateway and for an engine.

Pause numbers are measured on OpenJDK 21. Azul C4 is described from Azul's own documentation and was not run. See the last page.

## Burst 1 · How collectors work

About 8 minutes

> **Quiz first**
>
> 1. A young collection pause grows with which: the garbage, or what survives?
> 2. Parallel, G1, ZGC, Shenandoah: which of them move objects while your threads run?
> 3. What is a GC barrier, and which lines of your code carry one?
> 4. Your service runs in a container with 1 CPU. Which collector does the JVM pick?

### 1. The generational bet

Most objects die young. So the heap has a small young area and a large old area.

- `new` bumps a pointer in a buffer owned by the thread. In C++ terms it is an arena, not `malloc`.
- When the young area is full, a young collection copies the survivors out. Dead objects are never touched.
- An object that survives several collections is promoted to the old area.

So allocation is cheap and freeing is free. The bill comes from what is still alive when the collector runs.

### 2. A pause follows survivors

One thread created 1 million order objects per second, 96 MB per second, on a 2 GB heap. Only the lifetime of the orders changed between rows.

| Orders live for | G1, ms | Parallel, ms |
| --- | ---: | ---: |
| An instant (3M old orders kept) | 1.9 | 1.0 |
| 0.1 s (100k live) | 5.5 | 3.9 to 4.9 |
| 1 s (1M live) | 19 to 28 | 18 to 51 |
| 3 s (3M live) | 36 to 52 | 45 to 81 |

Length of each young pause.

Same allocation rate in every row. Garbage that dies at once is nearly free, even beside 3 million long-lived orders. Objects that live for seconds are the expensive kind: resting orders, session state, caches that turn over.

### 3. Stop-the-world against concurrent

A collector must find live objects (mark) and move them to free space (copy or compact). The question is whether your threads are stopped meanwhile.

| Collector | Marks | Moves objects |
| --- | --- | --- |
| Parallel | In a pause | In a pause |
| G1 | Old area alongside you, young in a pause | In pauses, a few regions at a time |
| ZGC, Shenandoah | Alongside you | Alongside you |
| Azul C4 | Alongside you | Alongside you |
| Epsilon | Never | Never |

- G1 is the default on this 4 core machine. It aims at a pause target, 200 ms by default (`MaxGCPauseMillis`).
- ZGC in JDK 21 has a generational mode, `-XX:+ZGenerational`. It is not the default in 21.
- Epsilon allocates and never frees. It is an experimental option.

### 4. Barriers

A barrier is a few instructions the JIT adds where your code loads or stores a **reference**. It lets the collector keep track while your threads run. Reads and writes of `long` or `int` carry none.

- **Store barrier**: G1 records references that cross regions, so it can collect one region without scanning the rest.
- **Load barrier**: ZGC and C4 check each reference as it is loaded, so an object can move while you hold a pointer to it. Generational ZGC adds a store barrier as well (JEP 439).

| 1M element loop, ns each | Read ref | Store ref |
| --- | ---: | ---: |
| Epsilon (no barrier) | 0.9 | 0.3 |
| Parallel | 1.2 | 0.5 |
| G1 | 1.0 to 1.2 | 6.6 |
| ZGC | 1.4 to 1.7 | 0.5 to 0.7 |
| ZGC generational | 1.4 | 0.7 to 0.8 |
| Shenandoah | 1.0 to 1.2 | 0.4 |

Rough, two runs each. The clear result is G1: about 6 ns more to store into an old array a reference to another region. Stores into young objects cost the same under G1 and Parallel, 1.6 ns. The other differences are near the noise of this machine.

C++ has nothing like this. The closest cost is the atomic count update when you copy a `shared_ptr`.

> **Gotcha**
>
> The default collector depends on the machine. With one CPU visible (`-XX:ActiveProcessorCount=1`) this JVM chose **Serial**, a single-threaded stop-the-world collector, instead of G1.
>
> A small container can change your collector without any flag changing. Always name the collector on the command line.

> **Say it out loud**
>
> *Java allocation is a pointer bump and freeing is free. So why does allocation hurt latency?*
>
> Model answer: the cost arrives later. When the young area fills, the collector copies everything still alive. That work grows with survivors, so objects that live for seconds are the problem. With a stop-the-world collector the copy is a pause. With a concurrent one it is CPU, barriers and spare heap.

> **Answers**
>
> 1. What survives. Garbage is never touched.
> 2. ZGC and Shenandoah. Parallel and G1 move objects only in pauses.
> 3. A few instructions on reference loads or stores. Primitive fields have none.
> 4. Serial, on this JVM. Name the collector yourself.

## Burst 2 · Pauses, measured

About 8 minutes

> **Quiz first**
>
> 1. 2 GB heap, 1M live orders turning over each second. A G1 young pause is nearer 0.2, 2 or 20 ms?
> 2. The same test under ZGC: how long is a pause?
> 3. ZGC's pause log shows nothing above 0.2 ms. Can a thread still be held for 60 ms by the collector?
> 4. On G1 with a 2 GB heap, how big must an array be to count as humongous?

### 5. One workload, five collectors

The 1 second row from card 2: 1M orders per second, 1M live, 96 MB per second, 2 GB heap, 20 seconds. Pauses are read from `-Xlog:gc,safepoint`. Two runs each.

| Collector | Pauses | Longest, ms |
| --- | ---: | ---: |
| Parallel | 3 | 39 to 51 |
| G1 | 2 | 19 to 28 |
| Shenandoah | 3 to 4 | 0.3 |
| ZGC | 63 to 64 | 0.13 to 0.14 |
| ZGC generational | 119 to 127 | see note |

- A 25 ms pause at 1M orders per second puts 25,000 orders behind. Under G1 the test thread counted 20,000 to 34,000 orders more than 10 ms late.
- Note: generational ZGC's pauses were typically 0.1 ms. Its log also had 1 to 16 entries of 1 to 45 ms, all of it time spent reaching the safepoint. In the cleaner run the test thread was never more than 2.4 ms late. I did not find the cause.

### 6. Promotion and full collections

Objects that outlive the young area are copied again on each young collection, up to 15 times here (`MaxTenuringThreshold`), then promoted. When the old area fills, the collector must clean the whole heap.

Parallel, 512 MB heap, 2M live orders, same rate: **8 full collections in 15 seconds, 176 ms on average, 206 ms the longest**. With 2 GB there were none in the test window.

### 7. Allocation stalls

A concurrent collector races your allocation. If you allocate faster than it frees, the allocating thread is **blocked until memory is free**.

ZGC with a 256 MB heap, allocating flat out at about 1.6 GB per second:

```text
Allocation Stall (main) 54.345ms
```

- 245 stalls in 12 seconds, the longest 63 ms. The longest safepoint pause in the same run was 0.3 ms.
- A stall is not a safepoint. Search the GC log for `Allocation Stall`.
- With a 2 GB heap the same load had no stalls. The cure is spare heap or less allocation.

### 8. Very large objects

G1 divides the heap into regions, 1 MB each on a 2 GB heap. An object larger than **half a region** is humongous: it gets regions of its own in the old area and can trigger a collection by itself.

- `new byte[524272]` is a normal object. One byte more is humongous.
- Adding a 600 KB array about 1,000 times a second to the test: 48 extra pauses in 12 seconds, tagged `G1 Humongous Allocation`, 10 ms on average, 30 ms the longest.

> **Gotcha**
>
> Large arrays appear without anyone writing `new byte[600000]`. A big `ArrayList`, `StringBuilder` or `HashMap` that grows will allocate a new backing array and copy into it.
>
> Size big structures once at start-up and keep them. Session 1 covers map sizing, session 6 arrays and ring buffers.

> **Say it out loud**
>
> *The GC log shows no pause above 1 ms, but an order waited 60 ms inside the JVM. Name two collector causes that are not pauses.*
>
> Model answer: an allocation stall, where the thread waits for a concurrent collector to free memory. And time to reach a safepoint, where the pause itself is short but the wait for every thread to stop is long. Session 12 covers the second. Collector threads taking your core is a third.

> **Answers**
>
> 1. About 20 ms: 19 to 28 ms measured.
> 2. About 0.1 ms, but 30 times as many pauses as G1.
> 3. Yes. An allocation stall: 63 ms measured on a heap that was too small.
> 4. More than half a region. Above 512 KB with 1 MB regions.

## Burst 3 · Choosing: gateway against engine

About 8 minutes

> **Quiz first**
>
> 1. Epsilon never collects. On a 2 GB heap at 96 MB per second, how long did the process live?
> 2. Name three things a pauseless collector costs.
> 3. What is C4's read barrier called, and does C4 have generations?
> 4. A single-threaded engine and a gateway with thousands of sessions: which of them should rely on the collector?

### 9. Designs with no collection

**Epsilon.** It hands out memory and never frees. In the test it ended with `OutOfMemoryError` after about 21 seconds: 2 GB divided by 96 MB per second. It fits a process whose heap is larger than all it allocates before its daily restart. It is also a test: a path that is truly garbage free runs forever under Epsilon.

**Allocate nothing in steady state.** Build every object at start-up and reuse it: pools, flyweights, primitive collections, ring buffers. Then the collector has almost nothing to do in trading hours. Some still run on a timer: Shenandoah ran a cycle after 300 idle seconds, with pauses of 0.2 ms. G1, ZGC and generational ZGC did nothing in 330 seconds.

- In the test with no surviving allocation, the JIT removed the temporary objects (0.8 bytes per operation measured) and there was no collection at all in 15 seconds.
- Prove it with the per-thread allocation counter from session 3, not by reading the code.

### 10. What pauseless costs

- **Spare heap.** The collector needs room for what you allocate while it works. Too little and you get stalls (card 7). Azul's documentation says pauseless collectors use more heap than the classic ones.
- **Barriers** on reference loads, and on stores under generational ZGC (card 4).
- **CPU for collector threads.** They need cores that your pinned threads do not use.

What I measured for the last point was small. At 96 MB per second the whole process used 18 to 19 CPU seconds in 17 under Parallel, G1, ZGC and Shenandoah, and 21 under generational ZGC. One of those cores is the spinning test thread.

| Flat out, no pacing | Million ops/s |
| --- | ---: |
| Parallel | 27.7 |
| G1 | 28.0 |
| ZGC generational | 29.4 |
| ZGC | 35.2 |
| Shenandoah | 36.1 |

Single runs, rough. The concurrent collectors were not slower here. This test stores one reference per operation, which is where G1 pays. Do not read it as a ranking for your code.

### 11. Azul C4

Your platform runs Zing, so C4 is your collector. This card is from Azul's documentation. I did not run it.

- C4 stands for Continuously Concurrent Compacting Collector. It is the only collector in Zing and it is generational.
- Marking, relocation with compaction, and remapping all run alongside the application.
- Its read barrier is the Loaded Value Barrier, LVB, in compiled and interpreted code.
- Azul says it removes almost all stop-the-world pauses and separates heap size from response time. The pages I read give no pause figure.
- Tuning: for the most part C4 only needs a heap size. Zing uses as much heap as it can between collections, so a heap graph that looks full is normal.
- Its GC log has a `threads delay` column beside the pause columns. The page does not define it. My guess is that it plays the part of ZGC's allocation stalls. Ask Azul or test it.

What carries over: allocation rate, survivors and promotion still decide how hard the collector works.

### 12. Use case: gateway against engine

|  | Gateway | Engine |
| --- | --- | --- |
| Work | Many sessions, parsing, timers | One thread, order book state |
| Allocation | Reduce it; zero is hard | Zero in steady state |
| Collector | Concurrent: C4, or ZGC on OpenJDK | Should never run in trading hours |
| Heap | Several times the live set; test at peak rate | Fixed size, set once |
| Watch | Stalls or thread delays, allocation rate | Bytes per order and collection count, both zero |

On Zing the collector is chosen for you. What is left to decide is heap size and how much each process allocates.

> **Gotcha**
>
> **Pauseless is not free.** A clean pause log proves only that pauses are short. Check stalls, collector CPU and heap headroom at your peak message rate, not at the average.

> **Say it out loud**
>
> *A colleague says: we run a pauseless collector, so allocation on the order path no longer matters. Answer them.*
>
> Model answer: the pauses are gone, the work is not. Allocation rate sets how often the collector runs, how much CPU it takes and how much spare heap it needs. Outrun it and threads stall. Objects that live for seconds cost the most. So the engine still aims for zero allocation, and the gateway leans on the collector with headroom that was measured at peak.

> **Answers**
>
> 1. About 21 seconds, then `OutOfMemoryError`.
> 2. Spare heap, barriers on reference loads and sometimes stores, CPU for collector threads.
> 3. The Loaded Value Barrier. Yes, C4 is generational.
> 4. The gateway. The engine should allocate nothing in steady state.

## Tomorrow: 2 minute recall

*Do this before you start session 12. Answers are on the next page.*

1. What decides how long a young collection pause is?
2. G1 against ZGC on the 1M live orders test: longest pause for each?
3. What is an allocation stall, and where do you see it?
4. When is an object humongous in G1?
5. Which collector did the JVM pick with one CPU?
6. Why is zero allocation still the goal for an engine under a pauseless collector?

## Recall answers

1. How much survives. 1.9 ms when garbage died at once, 36 to 52 ms under G1 when 3M orders lived 3 seconds.
2. G1 19 to 28 ms. ZGC 0.13 to 0.14 ms, with about 30 times as many pauses.
3. A thread blocked until a concurrent collector frees memory. It is in the GC log as `Allocation Stall`, not in the pause times. 63 ms measured.
4. When it is larger than half a region: above 512 KB on a 2 GB heap.
5. Serial.
6. Allocation still costs collector CPU, spare heap and barriers, and risks stalls. With none, the collector has nothing to do, though some run a cycle on a timer.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores, heap fixed with `-Xms` and `-Xmx`.

- Pause counts and lengths: `-Xlog:gc,safepoint`, counted after a 2 second warm-up. Stalls: the `Allocation Stall` lines in the GC log.
- Allocation rate: the JVM's per-thread allocation counter. Lateness: each operation timed from when it was due.
- Region size, pause target, tenuring threshold and the default collector: `-XX:+PrintFlagsFinal`.
- The humongous limit: G1's own log line for arrays one byte apart.
- From review reruns: the generational ZGC barrier row, the store into young objects, and the idle runs with no allocation in card 9.

**Read in a primary source**: JEP 439 for generational ZGC, its flag and its barriers. Azul's Platform Prime documentation for C4: the pages on C4 garbage collection, on what to expect when evaluating, and on the GC log file.

**Rough, not exact**: every time and rate. The machine is a shared cloud VM with other jobs running, most rows are one or two runs, and the test is one synthetic thread. Counts of pauses and bytes are exact for these runs.

> **Not checked**
>
> - **Zing and C4.** Not run. Everything on card 11 is Azul's own description. C4 pause lengths, stall behaviour, barrier cost, what `threads delay` measures and whether C4 runs cycles when nothing allocates: all need your own GC logs.
> - The 1 to 45 ms entries in generational ZGC's safepoint log are unexplained. They did not delay the test thread in the cleaner run.
> - Collector threads needing their own cores, and CPU cost growing with allocation rate: general knowledge. My CPU measurement showed little difference at 96 MB per second.
> - How G1, ZGC and Shenandoah work inside (cards 3 and 4), and that primitive reads carry no barrier: general knowledge, consistent with the pauses measured.
> - JDK releases after 21 change ZGC's default mode. I saw only the titles of JEP 474 and JEP 490.
> - Large heaps, many threads, NUMA and huge pages: not tested. 2 GB and one busy thread is small.

---

# Session 12: Safepoints and JVM stalls

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What a safepoint is, and why one slow thread can stall every other thread.
- Which operations stop the whole JVM, including the diagnostics you reach for in an incident.
- How to explain a 5 ms outlier when no collection ran.

All numbers are measured on OpenJDK 21. Zing was not tested. See the last page.

## Burst 1 · Safepoints and time to safepoint

About 8 minutes

> **Quiz first**
>
> 1. A thread dump needs 0.1 ms of work. Can it stall every thread for 130 ms?
> 2. In the safepoint log, which field shows that a thread was slow to stop?
> 3. On JDK 21 with G1, does a hot `for (int i...)` loop of 2 billion iterations delay a safepoint?
> 4. Name one kind of code that still cannot be stopped part way.

### 1. What a safepoint is

Some JVM work needs every Java thread stopped at a known point: a stop-the-world collection, a thread dump, a heap walk. That global stop is a safepoint.

- Threads are not interrupted. The JVM raises a flag and each thread stops itself at its next **poll**.
- The JIT places polls at method returns and at loop back edges.
- The operation starts only when the **last** thread has stopped. Threads that stopped early wait.
- Threads that are blocked or in native code count as stopped already. They are held when they return to Java.

C++ has no equivalent. Picture every thread checking a shared stop flag at set places and parking when it is raised.

### 2. Reading the log

Turn it on with `-Xlog:safepoint`. One line per safepoint. A real line from my test, cut to the fields that matter:

```text
Safepoint "ThreadDump",
  Reaching safepoint: 126918683 ns,
  At safepoint:          132468 ns,
  Total:              127075972 ns
```

- **Reaching safepoint**: the wait for the last thread to stop. This is the time to safepoint.
- **At safepoint**: the work itself.
- **Total**: the most a thread lost. The last thread to stop lost only the work time.

Here the work took 0.13 ms and the wait took 127 ms. The GC log would show nothing.

### 3. One slow thread stalls all

In that test one thread copied a 1 GB array in a loop, 130 to 160 ms per copy. Another thread asked for a thread dump every 37 ms. A third thread only read the clock.

| Worker thread is doing | Longest wait to stop |
| --- | ---: |
| `System.arraycopy` of 1 GB | 140 ms |
| `Arrays.fill` of 1 GB | 51 to 86 ms |

- A bulk copy is one compiled routine with no poll inside. The worker cannot stop until the copy ends.
- The clock-reading thread did nothing wrong and still saw a **135 ms** gap. The same wait can stretch a 0.1 ms pause of a pauseless collector.

### 4. Loops on JDK 21

Old articles say a counted `int` loop has no poll and can hold a safepoint for seconds. I tested a loop of 2 billion iterations that takes about 1.1 seconds.

| Loop and flags | Longest wait |
| --- | ---: |
| `int` counter, G1 defaults | 0.4 ms |
| `long` counter, G1 defaults | 0.2 ms |
| `int`, `-XX:-UseCountedLoopSafepoints` | 1,159 ms |
| `int` counter, Parallel defaults | 1,142 ms |
| `int` counter, Serial defaults | 1,124 ms |

- The default depends on the **collector**. With G1, ZGC or Shenandoah, JDK 21 has `UseCountedLoopSafepoints` on and `LoopStripMiningIter` = 1000. The JIT splits the loop and polls once per 1000 iterations.
- With Parallel or Serial both are off. The same `int` loop held a thread dump for 1.1 seconds with no flag changed. A `long` counter was still polled there: 3 ms at most.

> **Gotcha**
>
> Counted loops are polled by default only under G1, ZGC and Shenandoah. Under Parallel or Serial they are not, and a one CPU container gets Serial without asking (session 11).
>
> **Bulk operations are not polled under any of them**: copying or filling a very large array, or growing a huge collection. Keep them small or chunk them, on every thread of the JVM.

> **Say it out loud**
>
> *How can a thread dump that needs 0.1 ms of work stall an order for over 100 ms?*
>
> Model answer: a safepoint starts only when every thread has stopped, and threads stop themselves at polls. One thread inside long code with no poll, such as a huge array copy, keeps all the others waiting. The log shows it as a large Reaching safepoint and a small At safepoint.

> **Answers**
>
> 1. Yes. 127 to 140 ms measured, all of it waiting for one thread.
> 2. Reaching safepoint.
> 3. No under G1 defaults: 0.4 ms at most. Yes if `UseCountedLoopSafepoints` is off, which is the default under Parallel and Serial: 1.1 seconds.
> 4. A bulk array copy or fill.

## Burst 2 · What stops the world

About 7 minutes

> **Quiz first**
>
> 1. A class histogram of a JVM holding 3 million orders: is the pause nearer 3, 30 or 300 ms?
> 2. Is `jstack` safe to run against an engine during trading hours?
> 3. Does `getStackTrace()` on another thread stop all threads?
> 4. With nothing asking, how often can the JVM start a safepoint by itself?

### 5. Measured triggers

A JVM with 3 million order objects, 288 MB live, 2 GB heap, G1. I ran each command once with `jcmd` and read the safepoint log.

| Trigger | Name in the log | Stop |
| --- | --- | ---: |
| `jstack`, `Thread.print` | `PrintThreads` | 0.3 ms |
| `GC.class_histogram` | `GC_HeapInspection` | 290 ms |
| The same with `-all` | `GC_HeapInspection` | 135 ms |
| `GC.heap_dump` | `HeapDumper` | 333 ms |
| `GC.run`, full collection | `G1CollectFull` | 106 ms |
| `JFR.start` | `RedefineClasses` | 4.8 ms |
| Nothing: periodic | `Cleanup` | 0.1 ms |

A young collection in the same JVM was 25 ms (`G1CollectForAllocation`). The test thread, which only read the clock, saw each long stop as a gap of the same length.

### 6. Diagnostics that pause

The histogram counts live objects, so it first runs a **full collection**. The GC log says `Heap Inspection Initiated GC`, 130 ms, and then it walks the heap.

- With `-all` it skips the collection and still stops everything for 135 ms.
- The heap dump also runs a full collection, then writes the heap to disk inside the safepoint: 333 ms for a 349 MB file.
- All three grow with the heap. 288 MB is small.
- The thread dump was cheap: 0.3 ms with about 20 threads. But it is still a safepoint, so card 3 applies.

> **Gotcha**
>
> The tools you reach for in an incident are the ones that stop the process. A histogram or heap dump on a live engine is a pause of hundreds of milliseconds or more.
>
> One more cost: when I attached the first `jcmd`, the test thread saw gaps of 3 and 16 ms with no safepoint that long. The tool is itself a JVM starting on the same cores.

### 7. Handshakes

Not every stop is global. The JVM can stop **one** thread at its next poll, run a small operation on it and let it go. That is a handshake.

- 200 calls of `worker.getStackTrace()` on a busy thread gave 200 handshakes and no safepoint. Median 39 microseconds, longest 0.8 ms.
- See them with `-Xlog:handshake`.

### 8. Smaller causes

- **Periodic.** `GuaranteedSafepointInterval` is 1000 ms. The log showed a `Cleanup` safepoint about once a second at times, 0.1 ms each, with one of 1.7 ms.
- **Class redefinition.** Starting Flight Recorder redefined classes: one 4.8 ms safepoint. Start recordings before the open, not during.
- **Biased locking** is in many old lists of causes. On JDK 21 the JVM rejects `-XX:+UseBiasedLocking` as an unknown option.

> **Say it out loud**
>
> *Operations wants a class histogram from the live engine at 10:00. What do you tell them?*
>
> Model answer: it stops every thread while it collects and walks the heap. On a small 288 MB live set that was 290 ms, and it grows with the heap. Take it after the close or from a standby. If it must be now, the all-objects form skips the collection and still cost 135 ms.

> **Answers**
>
> 1. About 300 ms: 290 measured, including a full collection.
> 2. The dump itself was 0.3 ms. It is still a safepoint, so one slow thread can stretch it, and attaching the tool cost more than the dump.
> 3. No. It is a handshake with that one thread.
> 4. About once a second: `GuaranteedSafepointInterval` = 1000 ms.

## Burst 3 · Stalls that are not safepoints

About 8 minutes

> **Quiz first**
>
> 1. First write to a fresh 4 KB page of heap: about 1 nanosecond, 1 microsecond or 1 millisecond?
> 2. What does `-XX:+AlwaysPreTouch` cost, and what does it buy?
> 3. A 200 byte file write with a sync: what was the worst case here?
> 4. No collection, no long safepoint, and still a 5 ms outlier. Where next?

### 9. Page faults on first touch

The OS hands out memory lazily. The first touch of each 4 KB page traps into the kernel. As in C++, reserved memory is not yet paid for.

Allocating 16 MB arrays on a fresh 2 GB heap, 100 times:

| Heap pages | Each, ms | Worst, ms |
| --- | ---: | ---: |
| Default | 6.2 to 6.7 | 9 to 11 |
| Pre-touched | 1.5 to 1.8 | 1.9 |
| Transparent huge | 2.2 to 2.4 | 3.8 to 4.3 |

- The difference is about 1.1 microseconds per page, paid on your thread the first time the heap reaches new memory.
- `-XX:+AlwaysPreTouch` touches the whole heap at start-up. Start-up with a 2 GB heap went from 34 ms to 261 ms. Set `-Xms` equal to `-Xmx` as well.
- It covers the Java heap only. Off-heap memory and mapped files fault on their own (session 13).

### 10. Huge pages

A 2 MB page replaces 512 small ones: fewer faults, and fewer address translation misses later.

- With `-XX:+UseTransparentHugePages` the kernel backed a 1 GB heap with huge pages: about 1 GB showed as `AnonHugePages`, against none without the flag.
- This kernel's mode is `madvise`: only a process that asks gets them. The flag is how the JVM asks.

### 11. Blocking log writes

A write to a file is a system call. Usually it only copies into the page cache. Sometimes it waits for the disk.

| 200 byte write | Median | Worst |
| --- | ---: | ---: |
| No sync | 0.36 µs | 50 µs |
| With `force()` | 56 µs | 48 ms |

- Never sync on the order thread. Hand the record to another thread through a ring buffer (session 17).
- The JVM's own logs can block too. `java -Xlog:help` says asynchronous logging is off by default, and that with `-Xlog:async` log sites are guaranteed not to block.

### 12. Use case: a 5 ms outlier, no GC

1. **Safepoint log at that time.** A long Total means a global stop. Compare Reaching with At.
2. **Reaching is long**: find the slow thread. `-XX:+SafepointTimeout` with `-XX:SafepointTimeoutDelay=50` printed the name of the thread that did not stop. In my test it named `worker`.
3. **At is long**: read the name. It may be a diagnostic command someone ran (card 5).
4. **No safepoint**: look for `Allocation Stall` in the GC log (session 11).
5. **Still nothing**: it is outside the JVM's stops. First-touch page faults, a blocking write, a lock, or the OS taking the core away.

The last one is real. On this shared machine, in a run whose longest safepoint was 0.13 ms, 2,389 of 15 million operations were still more than 1 ms late. Session 18 covers pinning and isolated cores.

> **Say it out loud**
>
> *An order took 5 ms inside the JVM. The GC log shows no collection at that time. What do you check, in order?*
>
> Model answer: the safepoint log first, because many stops are not collections. If a safepoint is there, Reaching tells me a thread was slow to stop and At tells me the operation was slow. If there is none, I look for an allocation stall, then for page faults, blocking writes and locks on that thread, then for the OS descheduling it.

> **Answers**
>
> 1. About 1 microsecond: 1.1 measured.
> 2. Slower start-up, 34 to 261 ms for 2 GB. It moves heap page faults out of trading hours.
> 3. 48 ms, against a median of 56 microseconds.
> 4. Allocation stalls, then page faults, blocking I/O, locks, and the OS scheduler.

## Tomorrow: 2 minute recall

*Do this before you start session 13. Answers are on the next page.*

1. What are the two parts of a safepoint pause, and which is the time to safepoint?
2. What still has no safepoint poll on JDK 21?
3. Which two diagnostic commands run a full collection first?
4. How does a handshake differ from a safepoint?
5. Which two settings keep heap page faults out of trading hours?
6. No GC and no long safepoint: name three other causes of a stall.

## Recall answers

1. Reaching safepoint, the wait for the last thread to stop, and At safepoint, the work. The first is the time to safepoint.
2. Bulk array copies and fills: up to 140 ms for 1 GB. Counted loops are polled by default under G1, ZGC and Shenandoah, not under Parallel or Serial.
3. The class histogram and the heap dump: 290 and 333 ms on a 288 MB live set.
4. A handshake stops one thread. A safepoint stops all of them.
5. `-Xms` equal to `-Xmx`, and `-XX:+AlwaysPreTouch`.
6. An allocation stall, a first-touch page fault, a blocking write, a lock, the OS taking the core.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores.

- Safepoint names and times: `-Xlog:safepoint`. Handshakes: `-Xlog:handshake`.
- Stalls seen by an innocent thread: a thread that only reads `nanoTime` and records the gaps.
- Diagnostics: `jcmd` and `jstack` run against a live test JVM.
- Defaults: `-XX:+PrintFlagsFinal` for each collector, with diagnostic options unlocked where needed. The Parallel and Serial loop rows come from a review rerun of the same test.
- Huge page use: `/proc/PID/smaps_rollup` of the running JVM.
- File writes: 400,000 without sync and 2,000 with, to a virtual disk.

**Read in a primary source**: the JVM's own `java -Xlog:help` text for asynchronous logging.

**Rough, not exact**: every time. The machine is a shared cloud VM with other jobs running, and most numbers are one or two runs. The disk is virtual, so the sync numbers say little about your hardware.

> **Not checked**
>
> - **Zing.** Not run. Zing has its own compiler and collector, so where it polls, what its safepoint log looks like, its flags and its defaults can all differ. The idea of a global stop that waits for the slowest thread carries over. The numbers and flag names here may not.
> - That polls sit at method returns and loop back edges, and that blocked and native threads count as stopped: general knowledge, not tested.
> - Thread dump cost with thousands of threads or deep stacks: not tested. Mine had about 20 threads.
> - Histogram and heap dump on large heaps: not tested. I state that they grow with the heap from general knowledge.
> - Reserved huge pages (`-XX:+UseLargePages`), and stalls from the kernel's own huge page housekeeping: not tested.
> - Deoptimisation, lock contention and swap as stall causes: named, not measured here.

---

# Session 13: Off-heap memory

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What off-heap memory buys a trading system, and the four ways to reach it from Java 21.
- How a message becomes offsets in a buffer instead of an object.
- The gotchas: byte order, bounds checks, lifetime, the direct memory limit and first touch.

All numbers are measured on OpenJDK 21. Zing was not tested. See the last page.

## Burst 1 · Why off heap, and the four tools

About 8 minutes

> **Quiz first**
>
> 1. 3 million 64 byte records sit on the heap as separate objects. Moved into one block, is a full collection 2, 5 or 10 times shorter?
> 2. Is the Foreign Function and Memory API final in JDK 21?
> 3. Can one direct `ByteBuffer` hold 3 GB?
> 4. Which of the four tools does no bounds check at all?

### 1. What off heap means

Memory the JVM process owns but the collector never scans or moves. In C++ terms: `malloc` and `mmap`, reached from Java.

- **No collector work.** The data adds nothing to mark or copy.
- **A stable address.** The kernel and other processes can share the bytes.
- **An exact layout.** You decide every byte, as a wire format needs.

A table of 3 million 64 byte records, 192 MB, then `System.gc()` three times (G1, 2 GB heap):

| Where the records live | Full collection |
| --- | ---: |
| 3 million small arrays on heap | 67 to 101 ms |
| One long[] on heap | 5 to 10 ms |
| One direct buffer | 4 to 12 ms |

Most of that gain is **one object instead of 3 million**. A primitive array on heap gets it too (session 6).

### 2. Direct ByteBuffer

`ByteBuffer.allocateDirect(n)`. The standard tool, and what channels hand to the kernel.

- Indexes are `int`, so one buffer stops at 2 GB. Mapping 3 GB as one buffer threw `Size exceeds Integer.MAX_VALUE`.
- The standard API frees it only through the collector (burst 3). Agrona has `BufferUtil.free`.
- Slow to create: 627 ns for 64 bytes, 53 ns on heap. Allocate at start-up, never per message.

### 3. Unsafe

`sun.misc.Unsafe` is a raw address, like a C pointer: `allocateMemory`, `getLong(address)`, `freeMemory`.

- No bounds check. A read past the end is silent.
- JEP 471 deprecates its memory access methods for removal, in favour of VarHandles and FFM.
- Not for new code. Libraries sit on it.

### 4. Agrona buffers

`UnsafeBuffer` wraps a `byte[]`, a `ByteBuffer` or a raw address behind one interface.

- Every call takes an offset. No position state.
- Bounds checks are on by default, off with `-Dagrona.disable.bounds.checks=true`.
- It has the ordered and volatile writes that lock-free queues need (session 17).

> **Gotcha**
>
> Know which jar a class comes from. With every jar on the classpath, `UnsafeBuffer` came from a newer Agrona inside sbe-all 1.42.1, not from agrona 1.23.1. That build needs `--add-opens java.base/jdk.internal.misc=ALL-UNNAMED` to start on JDK 21. Agrona 1.23.1 does not.

### 5. The FFM API

The Foreign Function and Memory API: a `MemorySegment` is a bounded block, an `Arena` owns its lifetime.

```java
try (Arena arena = Arena.ofConfined()) {
  MemorySegment seg =
      arena.allocate(64 * 1024, 8);
  seg.set(JAVA_LONG, 136, 10125L);
  long px = seg.get(JAVA_LONG, 136);
}  // memory freed here
```

- Offsets are `long`: I mapped a 3 GB file as one segment. Bounds and lifetime are checked.
- **Preview in JDK 21**: `javac` and the JVM both need `--enable-preview`.
- **Final in JDK 22** under JEP 454.

> **Say it out loud**
>
> *Why would a trading system keep data off the heap at all?*
>
> Model answer: the collector does no work for it, so a big table stops adding to pauses. One big primitive array on heap does that too. The address is stable, so the kernel and other processes can share the bytes. And I control the layout byte by byte. The cost: I manage layout and lifetime myself.

> **Answers**
>
> 1. About 10 times here. One big `long[]` on heap did the same.
> 2. No. Preview in 21, final in 22.
> 3. No. Indexes are `int`, so 2 GB at most.
> 4. `Unsafe`.

## Burst 2 · Layout by offset

About 7 minutes

> **Quiz first**
>
> 1. Once compiled, is a `long` read from a direct buffer 2 times, 10 times or about as fast as from a `long[]`?
> 2. What byte order does a new `ByteBuffer` have on x86?
> 3. You set little endian, then call `slice()`. What order does the slice have?
> 4. Does `buffer.slice()` allocate?

### 6. A message is offsets

No object per message. One reusable **flyweight** holds a buffer and a base offset, and each field is a fixed distance from the base.

```java
final class OrderFlyweight {
  static final int PRICE = 8, QTY = 16;
  private MutableDirectBuffer buf;
  private int base;

  OrderFlyweight wrap(
      MutableDirectBuffer b, int off) {
    buf = b; base = off; return this;
  }
  long price() {
    return buf.getLong(base + PRICE);
  }
}
```

- In C++ you would cast the bytes to a packed struct. Java has no struct, so the offsets are written out. SBE generates them (session 19).
- Re-pointing one flyweight with `wrap` allocated 0 bytes per call.
- A table works the same way: record `i` starts at offset `i*64`.

### 7. What access costs

Three writes and three reads (two longs and an int) per 64 byte message, over a 64 KB buffer. Nanoseconds per message.

| Access through | JIT | -Xint |
| --- | ---: | ---: |
| `long[]` on heap | 1.07 | 32 |
| ByteBuffer, default order | 1.6 |  |
| ByteBuffer, native order | 1.05 | 1,359 |
| Unsafe | 1.04 | 268 |
| Agrona 1.23.1, checks on or off | 1.04 to 1.07 | 540 |
| Newer Agrona, checks on | 1.24 | 616 |
| Newer Agrona, checks off | 1.04 |  |
| MemorySegment | 1.04 | 2,661 |

- Compiled, every tool matches a plain array. Off heap is not slower.
- One exception: the default byte order costs half as much again.
- Agrona's bounds checks: no cost I could measure with 1.23.1, about 20% with the newer build.
- All three arena kinds gave 1.04 to 1.07 too.
- Interpreted (`-Xint`), the same calls are 8 to 80 times slower than the array. Warm-up matters here (session 10).

### 8. Byte order

- x86 is little endian. A new `ByteBuffer` is **big endian**, heap or direct.
- Agrona, `ValueLayout.JAVA_LONG` and Unsafe use the machine's order unless told otherwise.
- Write `0x0102030405060708` one way and read it the other and you get `0x0807060504030201`. No error.

> **Gotcha**
>
> `slice()`, `duplicate()` and `asReadOnlyBuffer()` return a buffer that is **big endian again**, whatever the parent was set to. I checked all three.
>
> Set the order on every view, or use an API where the order is part of the call.

### 9. Views allocate

- `slice()` and `duplicate()`: 64 bytes each when the view is kept.
- When the view never left the method, C2 removed the allocation once the loop was compiled: 64 bytes per call before, 0 after. Do not rely on it (session 4).
- A flyweight you re-point costs nothing.

### 10. One buffer class per call site

The same read loop, taking a `ByteBuffer`, called with different concrete classes:

| Classes the loop has seen | ns per message |
| --- | ---: |
| Direct only | 0.55 |
| Direct and heap | 3.1 to 3.3 |
| Those two and their read-only forms | 5.0 |

- Six to nine times slower, on the same data, after the loop had met another class.
- With two classes the inlining log shows both reads still inlined, yet the loop was six times slower. Two code paths in the loop cost it optimisations. I did not read the compiled code to see which.
- With four classes the read became a virtual call (session 9).
- Keep one concrete buffer class on a hot path. A test that passes a heap buffer into production code can do this.

> **Use case: message buffers**
>
> A gateway reads from the socket into one direct buffer allocated at start-up. A flyweight is pointed at each message in place. Fields are read by offset, and the reply is written the same way into a second buffer.
>
> No object per message, no copy, nothing for the collector (sessions 3 and 4).

> **Say it out loud**
>
> *After a refactor that added a `slice()` call, a decoder returns absurd prices. No exception. What happened?*
>
> Model answer: a new view of a ByteBuffer starts big endian even if the parent was set to little endian. The bytes are right and the reader swaps them. I set the order on the view, or better, move to a flyweight where the order does not depend on buffer state.

> **Answers**
>
> 1. About as fast: 1.05 against 1.07 ns, if the byte order is native.
> 2. Big endian, though the machine is little endian.
> 3. Big endian again.
> 4. 64 bytes if the view is kept or C2 has not compiled the loop yet. Otherwise 0 in my test.

## Burst 3 · Lifetime, limits and first touch

About 8 minutes

> **Quiz first**
>
> 1. Direct buffers have a memory limit. What is the default?
> 2. What does JDK 21 do when `allocateDirect` hits that limit?
> 3. `Unsafe.allocateMemory` of 256 MB returns in 0.02 ms. When do you pay?
> 4. You read a `MemorySegment` after its arena has closed. What happens?

### 11. Who frees it

- **Direct buffer**: the collector, when it finds the owning object dead. JEP 454 says the same: deallocated only when the buffer object is garbage collected.
- **Unsafe**: you, by hand. A wrong free or a late read is a C++ bug with no C++ tools.
- **Arena**: at `close()`. A read after that threw `IllegalStateException: Already closed`. A confined segment read from another thread threw `WrongThreadException`.
- JEP 454 lists four arenas: global, automatic, confined and shared.

A low-latency JVM is tuned to collect rarely. So dead direct buffers are freed rarely. That leads to the limit.

### 12. The direct memory limit

- Default: the maximum heap size. With `-Xmx64m` the error said `limit: 67108864`.
- Set it with `-XX:MaxDirectMemorySize`.
- On JDK 21 `Arena.allocate` counts against the same limit. `Unsafe.allocateMemory` and mapped files do not.
- At the limit the JDK 21 source calls `System.gc()`, then sleeps and retries up to 9 times before `OutOfMemoryError`.

2,000 direct buffers of 1 MB, each dropped at once, limit 64 MB:

| Run | Full GCs | Each, ms |
| --- | ---: | ---: |
| Heap almost empty | 31 | 2 to 6 |
| 164 MB live on heap | 31 | 30 to 42 |
| Explicit GC disabled | 0 |  |

- Every 64th allocation stalled its own thread for a full collection: 43 ms at worst in the second run.
- With `-XX:+DisableExplicitGC` the run died with `OutOfMemoryError` at buffer 65. That flag is common on low-latency JVMs, and with it nothing forces the collection that would reclaim the dead buffers.
- Watch it: the `BufferPoolMXBean` named `direct` reports buffer count and bytes.

> **Gotcha**
>
> Hidden direct buffers. Write a **heap** buffer to a channel and the JDK 21 source copies it into a temporary direct buffer, cached per thread.
>
> For 1 KB writes the cache hid it: no allocation, same time. After one 64 MB heap write the thread kept 64 MB of direct memory. The source reads `jdk.nio.maxCachedBufferSize` as the cap. Use direct buffers for I/O (session 20).

### 13. First touch

Session 12 showed first-touch page faults on the heap. Off heap has the same cost, in different places. 256 MB is 65,536 pages of 4 KB:

| 256 MB from | Call, ms | Touch, µs |
| --- | ---: | ---: |
| `allocateDirect` | 70 to 100 | 0.05 |
| `Arena.allocate` | 92 to 103 | 0.2 |
| `Unsafe.allocateMemory` | 0.02 | 1.3 to 1.5 |
| Mapped file, /dev/shm | 11 | 1.2 to 1.5 |
| Mapped file, disk | 0.1 | 1.0 to 1.1 |

- Touch is the first write to each page. The second write was 0.02 to 0.04 microseconds everywhere.
- The first two zero the memory, so the call itself is the stall. The source shows the `setMemory` for direct buffers.
- The last three return at once and fault later: 65 to 100 ms for 256 MB, spread over your first messages.
- `-XX:+AlwaysPreTouch` did not help. It covers the heap only.
- So write one byte to every page at start-up, before the open.

### 14. Use cases

- **Shared-memory IPC.** Two processes map the same file in `/dev/shm`. I ran two JVMs: one overwrote a slot 5 million times, the other saw 1.7 million of the values and the last one. No system call per message. Ordering rules: sessions 14 and 17. Journals: session 21.
- **Big reference tables.** Millions of fixed-size records in one block, record `i` at offset `i*64`. Card 1 is the measured gain. A primitive map from id to slot finds the record (session 5).

> **Say it out loud**
>
> *An engine runs with `-XX:+DisableExplicitGC`. A library allocates a direct buffer per message. What happens, and when?*
>
> Model answer: direct memory is freed only when the collector finds the dead buffer objects, and this engine is tuned to collect rarely. Native memory climbs to the limit, which defaults to the heap size. There the JDK wants to force a collection, the flag blocks it, and after a few sleeps the thread gets OutOfMemoryError. Without the flag it would stall for a full collection instead. Fix the library: allocate once and reuse.

> **Answers**
>
> 1. The maximum heap size.
> 2. Calls `System.gc()`, sleeps, retries, then throws. Measured: a full collection every 64 MB.
> 3. At first touch: 1.3 to 1.5 microseconds per page, 85 to 100 ms in all.
> 4. `IllegalStateException`. It does not read freed memory.

## Tomorrow: 2 minute recall

*Do this before you start session 14. Answers are on the next page.*

1. Name three reasons to keep data off the heap.
2. Which off-heap tool is preview in JDK 21, and where is it final?
3. What byte order does a new ByteBuffer have, and which calls reset it?
4. What frees a direct buffer, and what happens at the limit?
5. Why can a 0.02 ms allocation cost 85 ms later?
6. What do Agrona's bounds checks cost, and how are they switched off?

## Recall answers

1. No collector work, a stable address the kernel and other processes can share, and an exact layout.
2. The FFM API: `MemorySegment` and `Arena`. Final in JDK 22.
3. Big endian. `slice()`, `duplicate()` and `asReadOnlyBuffer()` all return big endian views.
4. The collector. At the limit the JDK calls `System.gc()`, a full collection under G1, or throws if explicit collections are disabled.
5. The pages are not backed until first touch: 1.3 microseconds or more each, 65,536 of them in 256 MB.
6. Nothing measurable with Agrona 1.23.1, about 20% with the newer build inside sbe-all 1.42.1, in a simple loop. `-Dagrona.disable.bounds.checks=true`.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores, Agrona 1.23.1. The Agrona rows were rerun with only that jar on the classpath. The newer Agrona rows come from the copy bundled in sbe-all 1.42.1, whose version I could not read. Interpreted Agrona figures are with checks on.

- Access cost: 3 writes and 3 reads (two longs and an int) per message, best of several trials, also with `-Xint`.
- Byte order, bounds and lifetime: small programs that print what each API did.
- Allocation per call: the thread's allocated-bytes counter.
- Limits: `-XX:MaxDirectMemorySize=64m` with the GC log on.
- First touch: one write per 4 KB page, timed, two or three runs.
- Shared memory: two JVMs on one file in `/dev/shm`.

**Read in a primary source**:

- JEP 454, read in the OpenJDK bug system's copy, and the JDK 22 project page that lists it: FFM final in 22, the preview history, the ByteBuffer limits, the arena kinds.
- JEP 471: the Unsafe deprecation.
- JDK 21 source files `Bits.java`, `IOUtil.java` and `Util.java`, and the direct buffer template: the limit, the forced collection, the zeroing, the temporary buffers.

**Rough, not exact**: every time. A shared cloud VM with other jobs running. The loops are simple and hot, so they show the floor, not your code.

> **Not checked**
>
> - **Zing.** Not run. Its JIT is different, so the access costs, the removed allocations and the call-site result in card 10 may all differ. Its direct memory limit and flags were not checked either.
> - The final FFM API in JDK 22 and later: not run. I ran the JDK 21 preview only, and a preview can change.
> - JDK releases after 21: JEP 471 says a warning option for Unsafe starts in JDK 23. Not run, and later JEPs not read.
> - Use after free and wild writes through Unsafe: not run. General knowledge.
> - `jdk.nio.maxCachedBufferSize`: read in the source, not run.
> - That SBE codecs sit on Agrona buffers: general knowledge here. Session 19 covers it.
> - Huge pages and NUMA placement for off-heap memory: not tested.

---

# Session 14: The Java Memory Model

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What happens-before means and which actions create it.
- What `volatile` and `final` guarantee, in C++ memory-order terms.
- How to hand a reference-data snapshot to the trading thread without a lock.

Experiments ran on OpenJDK 21 on x86. Rules are quoted from the Java Language Specification and the JDK documentation. See the last page for which is which.

## Burst 1 · Happens-before and data races

About 7 minutes

> **Quiz first**
>
> 1. A thread spins on `while (!stop)`. Another thread sets the plain boolean `stop` to true. Must the loop end?
> 2. In C++ a data race is undefined behaviour. What is it in Java?
> 3. Name three actions that create a happens-before edge between two threads.
> 4. Can a reader see half of a `long` write?

### 1. The one rule

The memory model is chapter 17 of the Java Language Specification. Its core rule is short.

**A read is guaranteed to see a write only if the write happens-before the read.**

With no happens-before, the compiler and the CPU may reorder, cache a value in a register, or drop a read. Happens-before is about guarantees, not about wall-clock time.

### 2. What creates happens-before

From the specification and the `java.util.concurrent` package documentation:

- **Program order.** Inside one thread, each action happens-before the next.
- **Locks.** An unlock happens-before every later lock of the same monitor.
- **Volatile.** A write to a volatile field happens-before every later read of that field.
- **Start and join.** `Thread.start` happens-before everything in the new thread. Everything in a thread happens-before another thread returns from `join` on it.
- **Concurrent collections.** Putting an object into one happens-before another thread taking it out.
- **It chains.** If A happens-before B and B happens-before C, then A happens-before C.

The chain rule is the useful one. Everything a thread did before a volatile write is visible to a thread that later reads that volatile.

### 3. A data race in Java and in C++

A data race is two accesses to the same variable, at least one a write, with no happens-before between them.

|  | C++ | Java |
| --- | --- | --- |
| Racy program | Undefined behaviour | Defined, but weak |
| Racy read returns | Anything | Some value that was written, maybe a stale one |
| Reference or pointer | Can be torn | Never torn |
| `long`, `double` | Can be torn | May be split in two 32-bit halves |

The split of a plain `long` is allowed by the specification. It also says JVMs are encouraged not to split. Measured here on a 64-bit JVM: 0 torn values in 3.7 billion racy reads. Volatile `long` and `double` are always atomic.

So Java will not crash or corrupt the heap on a race. It will give you stale data, with no time limit, and values that do not belong together.

### 4. The read that gets hoisted

```java
static boolean stop;          // not volatile

// reader thread
while (!stop) i++;

// main thread, later
stop = true;
```

Nothing forces the reader to load `stop` again. The compiler may read it once before the loop and then spin forever. The machine code of the hung loop showed exactly that: one load of the flag, then a loop that never loads it again. Measured here:

| Setting | Loop ended? |
| --- | --- |
| Default JIT, write 5 ms to 1 s after start | **No. Hung every run** |
| Default JIT, write 1 ms after start | Yes |
| Interpreter only, `-Xint` | Yes |
| C1 only, `-XX:TieredStopAtLevel=1` | Yes |
| Flag read through a getter method | **No. Hung** |
| Flag declared `volatile` | Yes |

The compilation log shows C2 compiling the loop a few milliseconds after it starts. Before that the interpreter reloads the flag each time, which is why the 1 ms case ended.

> **Gotcha**
>
> **It works until the compiler gets to it.** The same code passed with the interpreter and with C1, and hung with C2.
>
> Two accidental cures also ended the loop here: reading some other volatile inside the loop, and calling `Thread.onSpinWait()` inside it. Neither is a fix. Take that line out later and the hang is back.

> **Say it out loud**
>
> *Why can a loop on a plain boolean flag spin forever?*
>
> Model answer: There is no happens-before between the write and the reads, so the reader is never guaranteed to see it. The JIT is allowed to treat the field as unchanging inside the loop and read it once. Making the flag volatile creates the happens-before edge and forces a real load on every pass.

> **Answers**
>
> 1. No. With the default JIT it hung on every run once the loop had been compiled.
> 2. Defined but weak. You read a value that some thread wrote, possibly a stale one.
> 3. Unlock then lock of a monitor, volatile write then read, `start`, `join`, a hand-over through a concurrent collection.
> 4. The specification allows it for a plain `long`. It did not happen on this 64-bit JVM. A volatile `long` is always atomic.

## Burst 2 · volatile, final and the C++ orders

About 8 minutes

> **Quiz first**
>
> 1. Which C++ memory order is a Java `volatile` access?
> 2. Does `volatile` make `count++` atomic?
> 3. What does a `final` field guarantee that a plain field does not?
> 4. On x86, which costs more: a volatile read or a volatile write?

### 5. What volatile gives you

- **Visibility.** A write happens-before every later read of the field.
- **One order.** All volatile accesses are totally ordered with each other.
- **Atomic 64-bit values.** No split `long` or `double`.

It does not give you atomic compound actions. `count++` on a volatile is a read, an add and a write. Measured: two threads doing 20 million `++` each on one volatile `long` lost 10 to 14 million of the 40 million updates.

### 6. The map to C++

Fields give you two access strengths. `VarHandle` gives all of them, see session 15. The C++ column is from its documentation.

| Java | Closest C++ |
| --- | --- |
| Plain field access | None. A racy plain access is undefined in C++ |
| `getOpaque`, `setOpaque` | `relaxed`, by my reading. The documentation names no C++ order |
| `getAcquire` | `memory_order_acquire` |
| `setRelease`, `lazySet` | `memory_order_release` |
| `volatile` field, `getVolatile`, `setVolatile` | `memory_order_seq_cst` |

So a volatile field is a `std::atomic<T>` with its default ordering. The documentation says the effects are compatible with the C++ order, ignoring the many other differences between the languages.

### 7. What volatile costs on x86

- **Read.** A normal load. The barriers a volatile read needs are no-ops on x86. The real cost is that the JIT may not hoist it, cache it or reorder around it.
- **Write.** The store, then a StoreLoad barrier: on HotSpot a locked add to the stack.

| Measured, one thread, rough | ns |
| --- | ---: |
| Loop reading a plain `int` field | 0.26 |
| Same loop, field volatile | 0.26 |
| Plain or ordered store | 0.13 to 0.3 |
| Volatile store, own barrier | 8.3 to 8.4 |

A lone volatile store cost about 8 ns. Stores in a tight loop shared a barrier: 0.8 ns. See Session 15.

### 8. Final fields

A thread that first sees an object after its constructor has finished sees the correct values of its `final` fields, and whatever they point to at least as up to date as that. No lock or volatile is needed, even if the reference arrived through a race.

One condition: `this` must not escape during construction. No registering a listener or starting a thread from the constructor.

Plain fields get no such promise. A reader that gets the reference through a race may see them still at 0 or null.

### 9. Safe publication

To publish an object is to make it reachable from another thread. These ways are safe:

- Make every field final and keep `this` inside the constructor.
- Store the reference in a volatile field.
- Store and read the reference under the same lock.
- Hand it over through a concurrent collection or queue.

### 10. Double-checked locking

```java
static Config cfg;        // not volatile
static Config get() {
  if (cfg == null) {      // racy read
    synchronized (LOCK) {
      if (cfg == null)
        cfg = new Config();
    }
  }
  return cfg;
}
```

> **Gotcha**
>
> **The first read is outside the lock**, so it races with the write. A reader may see a non-null `cfg` and still read default values in its plain fields. Fix: declare `cfg` volatile.
>
> I tried to catch it: a writer published new objects through a plain field while a reader looked for zero fields. 0 seen in 340 million reads on x86. Not seeing it does not make it legal. Tests do not find these bugs.

> **Say it out loud**
>
> *What does volatile give you, and what does it not?*
>
> Model answer: Every read sees the latest write, the writes are in one global order, and longs are not split. That is C++ seq_cst. It does not make read-modify-write atomic, so a counter shared by two writers still loses updates. On x86 the read is an ordinary load and the write pays for a locked instruction.

> **Answers**
>
> 1. `memory_order_seq_cst`. Acquire and release exist too, through `VarHandle`.
> 2. No. Two threads lost 10 to 14 million of 40 million increments here.
> 3. A thread that sees the object after construction sees the right final values without any synchronisation.
> 4. The write. The read is a normal load. The write needs a StoreLoad barrier.

## Burst 3 · Publishing a snapshot to the trading thread

About 7 minutes

> **Quiz first**
>
> 1. A reference-data thread rebuilds instrument limits every few minutes. How should the trading thread get them?
> 2. You publish an array through a volatile field. Are its elements volatile?
> 3. After publishing a snapshot, the publisher corrects one limit in place. What is wrong?
> 4. Why read the volatile reference once per event, not at each use?

### 11. Use case: reference data

One thread loads tick sizes and limits. The trading thread reads them on every order. Build an immutable snapshot and swap one reference.

```java
final class RefData {         // immutable
  final long version;
  final long[] maxQty;        // by instrument
  RefData(long v, long[] q) {
    version = v;
    maxQty = q;         // never written again
  }
}

volatile RefData current;

// reference-data thread
long[] q = buildLimits();     // fresh array
current = new RefData(v + 1, q);

// trading thread, once per event
RefData rd = current;
long max = rd.maxQty[instr];
```

### 12. Why it is correct

- Building the array and the object comes before the volatile write in program order.
- The volatile write happens-before the trading thread's read.
- By the chain rule the trading thread sees the finished array and object.

The final fields are a second safety net. The volatile is what makes the trading thread see the **new** snapshot promptly.

### 13. The rules that keep it correct

- **Build fully, then publish.** The volatile write is the last step.
- **Never write to a published snapshot.** A fix means a new snapshot.
- **Read the reference once per event** into a local. Two reads can return two versions, and one order would be checked against a mix.
- **Copy what you are given.** If the caller keeps the array it passed in and writes to it later, the snapshot is no longer immutable.

> **Gotcha**
>
> **Array elements are never volatile or final.** `final long[] maxQty` makes the reference final, not the slots. `volatile long[] a` makes the reference volatile, not the slots.
>
> A write to `maxQty[i]` after publication is a plain racy write. The trading thread may never see it, for the same reason as the hung loop in burst 1.

### 14. Cost, and the C++ view

The trading thread pays one volatile read per event, a normal load on x86, and allocates nothing. The publisher allocates a snapshot per swap and the old one becomes long-lived garbage, see sessions 3 and 11.

In C++ this is an atomic pointer to a const snapshot, and the hard part is freeing the old one while a reader still holds it. In Java the reader's local variable keeps it alive and the collector frees it later.

### 15. The other design: send it as a message

On a sequencer-style platform, reference-data changes can travel as messages on the same stream as orders and market data, and the trading thread applies them itself. Then there is one writer, no shared mutable state, and a replay gives the same result. See sessions 17 and 22. Ask which design your platform uses.

> **Say it out loud**
>
> *How does the trading thread get new reference data without a lock?*
>
> Model answer: The loader builds a complete immutable snapshot and stores it into one volatile reference. The trading thread reads that reference once at the start of each event and uses the local copy for the whole event. The volatile write happens-before the read, so everything built before it is visible. Nobody ever writes to a snapshot after it is published.

> **Answers**
>
> 1. Through one volatile reference to an immutable snapshot, or as messages on its own input stream.
> 2. No. Only the reference is. Element writes after publication are racy.
> 3. It is a plain write to shared data. The trading thread may never see it, or may see it halfway through an event.
> 4. So that one event sees one version. It also keeps the hot path to a single volatile load.

## Tomorrow: 2 minute recall

*Do this before you start session 15. Answers are on the next page.*

1. What is a data race in Java, and what can a racy read return?
2. Name three happens-before edges between threads.
3. Which C++ orders match a volatile access and `lazySet`?
4. Under which JVM settings did the plain flag loop hang here?
5. What do final fields guarantee, and on what condition?
6. Give two rules of the snapshot pattern.

## Recall answers

1. Two accesses to one variable, at least one a write, with no happens-before. The read returns some written value, possibly stale.
2. Volatile write to read, unlock to lock, `start` and `join`, hand-over through a concurrent collection.
3. `seq_cst` and `release`.
4. Default JIT once C2 had compiled the loop. Not with `-Xint`, not with C1, not with volatile.
5. Correct values with no synchronisation for any thread that sees the object after construction, provided `this` did not escape the constructor.
6. Build fully then publish. Never write after publishing. Read the reference once per event.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux on x86, 4 cores.

- The flag loop: every row of the table. C2's compile time is from the compilation log.
- Torn `long`, unsafe publication and lost increments: the counts quoted.
- Machine code of the hung loop and of the volatile stores: the JIT's hex dump, decoded with objdump.

**Read in source**: Java Language Specification chapter 17. JDK 21 `VarHandle` and `java.util.concurrent` documentation. Doug Lea's JSR-133 Cookbook for the x86 barriers. HotSpot's x86 assembler for the locked add.

**Rough, not exact**: every timing. Simple loops on a shared cloud machine.

> **Not checked**
>
> - **Zing.** Not run. Azul's JIT is not C2, so which racy loops hang can differ. The rules are the same specification.
> - I read chapter 17 in the Java SE 24 edition, not SE 21.
> - General knowledge, not tested: ARM's weaker ordering, the C++ column of the race table, C++ reclamation, long-lived garbage.

---

# Session 15: Atomics, CAS and VarHandles

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What compare-and-set is and what the atomic classes compile to.
- Which access mode to use for a counter, a flag and a publish.
- Where CAS goes wrong: retry storms, ABA, and the price of volatile writes.

All numbers are measured on OpenJDK 21 on x86 unless marked. Timings are rough. See the last page.

## Burst 1 · Atomic classes and compare-and-set

About 7 minutes

> **Quiz first**
>
> 1. After the JIT, is `AtomicLong.incrementAndGet()` a retry loop or one instruction on x86?
> 2. `AtomicReference<Long>` holds `1000L`. Does `compareAndSet(1000L, 1001L)` succeed?
> 3. C++ has `compare_exchange_strong` and `_weak`. What are the Java names?
> 4. How many bytes is an `AtomicLong` object?

### 1. Compare-and-set

CAS means: if the variable still holds the value I expect, replace it with my new value, as one atomic step, and tell me whether it worked. On x86 HotSpot compiles it to one `lock cmpxchg` instruction.

```java
long v;
do {
  v = counter.get();
} while (!counter.compareAndSet(v, v + 1));
```

Nobody blocks. A thread that loses the race reads again and retries.

### 2. The atomic classes

An `AtomicLong` is an object holding one `volatile long`. It is 24 bytes: a 12 byte header, a 4 byte gap and the value. Its methods are thin wrappers and allocate nothing. Measured: 0 bytes per call for `incrementAndGet` and for a reference `compareAndSet`.

The family: `AtomicInteger`, `AtomicLong`, `AtomicBoolean`, `AtomicReference`, the array forms, and field updaters that work on a volatile field of your own class.

### 3. incrementAndGet is not a loop

In the JDK source the add is written as a CAS loop. It is marked as an intrinsic, and on x86 the JIT replaces it with a single `lock xadd`. The compiler log here confirmed the intrinsic was used.

| One thread, rough | ns per op |
| --- | ---: |
| `incrementAndGet` | 4.8 |
| Hand-written CAS loop | 8.1 |
| Field updater `incrementAndGet` | 4.8 |

So prefer the built-in add, set and exchange methods. Write a CAS loop only when the new value is not a simple add.

### 4. The map to C++

| Java | C++ `std::atomic` |
| --- | --- |
| `compareAndSet` | `compare_exchange_strong`, returns bool |
| `compareAndExchange` | The same, but returns the value it found |
| `weakCompareAndSet` on a VarHandle | `compare_exchange_weak`. May fail for no reason |
| `getAndAdd`, `incrementAndGet` | `fetch_add` |
| `getAndSet` | `exchange` |

One difference: Java's `compareAndSet` does not write the found value back into your expected variable. Use `compareAndExchange` when you want it.

Trap: on the atomic classes `weakCompareAndSet` is deprecated. JDK 21 documents it as plain. Use `weakCompareAndSetVolatile` there.

> **Gotcha**
>
> **A reference CAS compares identity, not equals.** Measured:
>
> `AtomicReference<Long>` holding `1000L`: `compareAndSet(1000L, 1001L)` returned **false**. The two boxed 1000s are different objects.
>
> The same test with 100 returned true, because small boxed values are shared. That makes the bug look random. Use `AtomicLong` for numbers.

> **Use case**
>
> **A lock-free state flag.** Several threads may notice work. Only one should do it.
>
> ```java
> if (state.compareAndSet(IDLE, RUNNING)) {
>   try { drain(); }
>   finally { state.set(IDLE); } }
> ```
>
> One thread wins. The others carry on at once. Work that arrives just as the winner finishes can be left behind, so after setting IDLE check for work again.
>
> A kill switch is simpler still: a volatile boolean, written rarely, read on every order. No CAS is needed when there is no read-modify-write.

> **Say it out loud**
>
> *What does compareAndSet do, and what does the CPU run?*
>
> Model answer: It replaces the value only if it still equals what I expect, atomically, and reports success. On x86 it is one locked compare-exchange instruction. No thread blocks. A loser rereads and retries. For a plain add the JDK uses a locked add instead, which cannot fail.

> **Answers**
>
> 1. One instruction, a locked add. The loop in the source is replaced by the JIT.
> 2. No. It compares references, and the two boxed 1000s are different objects.
> 3. `compareAndSet`, and `weakCompareAndSet` on a VarHandle. On the atomic classes the weak one is `weakCompareAndSetVolatile`.
> 4. 24 bytes.

## Burst 2 · VarHandles and access modes

About 8 minutes

> **Quiz first**
>
> 1. What is `lazySet` in VarHandle terms, and in C++ terms?
> 2. A counter has exactly one writer thread. Does it need `incrementAndGet`?
> 3. Why should a VarHandle sit in a `static final` field?
> 4. Does `Object o = VH.get(this)` on a `long` field allocate?

### 5. What a VarHandle is

A typed reference to a variable: a field, an array element or off-heap bytes. It gives your own plain field every operation an atomic class has, with no extra object and no pointer to follow.

```java
class Seq {
  volatile long value;
  static final VarHandle VALUE;
  static {
    try {
      VALUE = MethodHandles.lookup()
          .findVarHandle(Seq.class,
              "value", long.class);
    } catch (Exception e) {
      throw new Error(e);
    }
  }
}
```

### 6. Four access modes

From the `VarHandle` documentation, weakest first:

| Mode | What you get |
| --- | --- |
| Plain<br>`get` `set` | Like a plain field. No ordering for other threads |
| Opaque<br>`setOpaque` | Atomic, in program order. No memory-ordering promise to other threads |
| Release, acquire<br>`setRelease`<br>`getAcquire` | Earlier writes are not moved after a release write. Enough to publish. C++ release and acquire |
| Volatile<br>`setVolatile`<br>`compareAndSet` | One total order. C++ seq_cst |

`lazySet` on the atomic classes is `setRelease`. The CAS and add methods also come in acquire and release forms.

### 7. What each one costs

| One thread, rough | ns per op |
| --- | ---: |
| Plain field `++` (stays in a register) | 0.02 |
| `setRelease`, `setOpaque` | 0.13 |
| `AtomicLong.lazySet` | 0.2 to 0.3 |
| Single writer: `lazySet(get() + 1)` | 0.24 |
| Volatile write, own barrier | 8.3 to 8.4 |
| `getAndAdd`, static final handle | 4.8 |
| `getAndAdd`, handle in an instance field | 6.3 to 6.6 |
| Volatile field `++` (not atomic) | 8.3 |

The big step is between writes that need a locked instruction and writes that do not.

> **Use case**
>
> **A single-writer sequence counter.** One thread owns the counter. Others only read it.
>
> ```java
> long next = ++seq; // writer's own copy
> VALUE.setRelease(this, next);
> ```
>
> No locked instruction and no retry: 0.24 ns against 4.8 ns here. Readers use a volatile or acquire read and see a recent value that never goes backwards. Agrona's one-to-one queue moves its head and tail this way: its bytecode shows an ordered write and no CAS. Session 17 builds on it.

### 8. Rules for the hot path

- **Keep the handle static final.** Then the JIT treats it as a constant. From an instance field the same call took 6.3 to 6.6 ns, not 4.8.
- **Cast the result to the exact type.** `(long) VH.get(this)` allocates nothing. `Object o = VH.get(this)` with the result kept allocated 24 bytes a call, a boxed `Long`, both in the interpreter and when hot.
- **Pass exact argument types**, `1L` not `1`. The `int` here allocated nothing, but `withInvokeExactBehavior()` turns any mismatch into an exception so you find it in testing.

> **Gotcha**
>
> **The cost of volatile writes.** On x86 a volatile store needs a StoreLoad barrier. HotSpot emits it as a locked add on the stack.
>
> A store that kept its own barrier cost 8.3 to 8.4 ns here: a field of another object, `AtomicLong.set`, a volatile `++`. In a loop of back-to-back stores to one field, the machine code showed one locked add per 8 stores, or per 4 through `setVolatile`: 0.8 and 1.6 ns. An ordered store had none: 0.13 to 0.3 ns.
>
> Quote about 8 ns, not 0.8. On a single-writer path use an ordered write. Keep volatile writes for rare events such as a flag or a snapshot swap.

> **Say it out loud**
>
> *Only your thread writes a sequence counter. How do you publish it cheaply?*
>
> Model answer: Keep it as a long field with a static final VarHandle. The writer adds one to its own copy and stores it with setRelease, which is C++ memory_order_release and needs no locked instruction on x86. Readers use a volatile or acquire read. An atomic increment is only needed when two threads write.

> **Answers**
>
> 1. `setRelease`, which is `memory_order_release`.
> 2. No. An ordered write of its own next value is enough, and about twenty times cheaper here.
> 3. So the JIT can treat it as a constant. From an instance field the call was slower.
> 4. Yes, 24 bytes for a boxed `Long` when the result was kept. Cast to `long` and it allocates nothing.

## Burst 3 · When CAS goes wrong

About 8 minutes

> **Quiz first**
>
> 1. Four threads increment one `AtomicLong`. Is total throughput higher or lower than with one thread?
> 2. What does `LongAdder` give up for its speed?
> 3. A CAS succeeded. Does that prove nothing changed in between?
> 4. What does `AtomicStampedReference` allocate on each successful update?

### 9. Contention

Total increments per second, all threads together, in millions. Four cores, shared machine, six runs each, so read the shape and not the digits.

| Threads | 1 | 2 | 4 |
| --- | ---: | ---: | ---: |
| `incrementAndGet` | 205 | 42 to 62 | 37 to 44 |
| CAS loop | 122 | 16 to 19 | 12 to 13 |
| `LongAdder` | 123 | 220 to 245 | 420 to 480 |

A second thread on the same counter cut the total by three to five times. The counter's cache line has to move between cores on every update. Session 16 is about that.

> **Gotcha**
>
> **Contended CAS loops.** With four threads the hand-written loop retried 0.3 to 0.5 times per increment and ran ten times slower than alone.
>
> Lock-free means some thread always makes progress. It does not mean your thread does. One thread can lose many times in a row, and that is a latency tail. If the operation is an add, use the built-in add. Better, give the variable a single writer.

### 10. LongAdder

It spreads updates over several cells and adds them up on read. Each cell is padded so two cells never share a cache line. Its documentation says it is for statistics, not for fine-grained synchronisation control.

- **Alone it is slower** than `AtomicLong`: 8.1 ns against 4.8 ns.
- **It costs memory.** 32 bytes when used by one thread. After four threads contended: 1,184 bytes, four cells of 280 bytes each.
- **`sum()` is not a snapshot.** Updates made during the sum may be missed.
- **No get-and-increment.** It cannot hand out unique sequence numbers.

Good for a metrics counter hit by many threads. Wrong for an order id.

### 11. ABA

A CAS checks that the value is the same. It does not check that nothing happened. Take a lock-free stack of pooled nodes holding A, B, C.

1. Thread 1 starts a pop. It reads head = A and next = B, then loses the CPU.
2. Thread 2 pops A, pops B, returns B to the pool, and pushes A back. The stack is now A, C.
3. Thread 1 wakes. Head is A again, so its CAS from A to B succeeds.

I replayed exactly this order in code. The CAS returned true and the stack became just B: a node that had been freed. C was lost.

### 12. Why zero-garbage Java brings ABA back

Ordinary Java rarely sees ABA. A new node cannot get the address of an old one while any thread still holds a reference to the old one. A trading system that pools and reuses nodes to avoid garbage gives that protection away. It is the same problem as in C++, without the crash.

### 13. Fixes

- **`AtomicStampedReference`** pairs the reference with a version. In the same replay its CAS returned false. But each successful update allocates a 24 byte pair object: measured, and visible in its source. That is garbage on the hot path.
- **Pack a version and an index into one `long`** and CAS the `long`. No allocation. This is the usual C++ tagged-pointer trick.
- **Single writer.** If one thread owns the structure there is no CAS and no ABA.

> **Use case**
>
> **Sequence counters with several writers.** If two threads must draw unique ids from one counter, `incrementAndGet` is correct and simple, at about 5 ns alone and far more when contended. If each thread can own a block of ids, you are back to a single writer and a plain add.

> **Say it out loud**
>
> *What is ABA, and why does pooling bring it back in Java?*
>
> Model answer: A thread reads A, is delayed, and other threads change the value away from A and back. The CAS succeeds although the structure changed, so the new value it installs is stale. Fresh allocation protects Java because a live reference pins the old object. Reused objects remove that protection. Fix it with a version counter or with a single writer.

> **Answers**
>
> 1. Lower. About a fifth of one thread's throughput here.
> 2. Memory, an exact snapshot on read, and get-and-increment.
> 3. No. The value may have changed away and back. That is ABA.
> 4. A 24 byte pair object.

## Tomorrow: 2 minute recall

*Do this before you start session 16. Answers are on the next page.*

1. What does `incrementAndGet` compile to on x86?
2. Name the four VarHandle access modes, weakest first.
3. Which write does a single-writer counter use, and why is it cheap?
4. What happened to total throughput when a second thread shared an `AtomicLong`?
5. Describe ABA in one sentence.
6. Two costs of `LongAdder`.

## Recall answers

1. One locked add instruction. No loop.
2. Plain, opaque, acquire and release, volatile.
3. `setRelease` or `lazySet`. It needs no locked instruction on x86.
4. It fell by three to five times.
5. A CAS succeeds because the value went from A to something else and back to A while the thread was not looking.
6. Memory, 1,184 bytes after four threads here, and a sum that is not a snapshot.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux on x86, 4 cores.

- All timings, each in at least two JVM runs. The add intrinsic: the JIT's inlining log.
- Sizes: OpenJDK's JOL tool. Bytes per call: the JVM's allocation counter, hot and with `-Xint`.
- The ABA replay and the boxed `Long` CAS.
- Machine code: the JIT's hex dump of each compiled loop, decoded with objdump. It showed the locked add after volatile stores, one `lock xadd` for `incrementAndGet`, and no locked instruction for `setRelease` and `lazySet`.

**Read in source**: JDK 21 `VarHandle`, `AtomicLong`, `Unsafe`, `Striped64`, `LongAdder`, `AtomicStampedReference`. HotSpot's x86 files for the instructions. Agrona 1.23.1 queue bytecode.

**Rough, not exact**: every timing, the multi-thread ones most of all. Other jobs shared the four cores.

> **Not checked**
>
> - **Zing.** Not run. Azul's JIT is different, so which calls become single instructions, and their cost, may differ.
> - The machine code of `compareAndSet` was not printed. That it is a locked compare-exchange is from HotSpot's source.
> - General knowledge, not tested: the cache line as the cause of the contended slowdown, fresh allocation preventing ABA, the packed-version fix, shared small boxed values, and ARM.

---

# Session 16: False sharing and padding

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- Why two threads that share no data can still slow each other down.
- How to keep hot fields on separate cache lines in Java, and how the JVM can undo your padding.
- How to check a layout and confirm false sharing.

All layouts and timings are measured on OpenJDK 21 on x86 with 64 byte cache lines. Timings are rough. See the last page.

## Burst 1 · Cache lines and false sharing

About 7 minutes

> **Quiz first**
>
> 1. Two threads each increment their own counter. The counters are different fields. Can they slow each other down?
> 2. How big is a cache line on this x86 machine?
> 3. You create two `AtomicLong` objects one after the other. How far apart are they in memory?
> 4. Two threads write slots 0 and 1 of an array. How much slower is that than slots 8 and 24?

### 1. Cores trade whole cache lines

A core does not cache single variables. It caches lines, 64 bytes each on this machine. To write to a line a core must own it exclusively, and every other core's copy is thrown away. When two cores write the same line, the line travels back and forth between them.

### 2. False sharing

True sharing is two threads writing the same variable. False sharing is two threads writing **different** variables that happen to sit on the same line. The program logic shares nothing. The hardware cost is the same.

Nothing in the source shows it. It depends on where fields and objects land in memory.

### 3. Measured: two fields in one object

Each thread does `++` on its own `volatile long` field.

| ns per increment | 1 thread | 2 threads |
| --- | ---: | ---: |
| Fields next to each other | 8.4 | 44 to 58 |
| Fields padded apart | 8.2 to 8.5 | 8.3 to 8.9 |

The only change is 56 bytes of padding around each counter.

### 4. Measured: neighbouring objects

Objects created together sit together. 64 `AtomicLong` objects made in a loop were 24 bytes apart, exactly their size. Two threads then incremented neighbours. Offsets are positions inside the 64 byte line.

| Pair | Offsets | Same line? | ns per op |
| --- | --- | --- | ---: |
| 0, 1 | 16, 40 | Yes | 38 to 58 |
| 1, 2 | 40, 0 | No | 4.8 to 5.2 |
| 2, 3 | 0, 24 | Yes | 35 to 52 |
| 3, 4 | 24, 48 | Yes | 34 to 44 |
| 4, 5 | 48, 8 | No | 4.8 to 5.1 |
| 5, 6 | 8, 32 | Yes | 33 to 42 |

Every pair on one line was about seven to twelve times slower. Where the allocator starts decides which pairs collide. In an earlier run the first value landed at offset 32, and other pairs collided.

### 5. Measured: array slots

Two threads, each updating its own slot of one `AtomicLongArray` with an ordered write.

| ns per update | 1 thread | 2 threads |
| --- | ---: | ---: |
| Slots 0 and 1 | 0.52 to 0.60 | 5.7 to 8.1 |
| Slots 8 and 24 | 0.52 to 0.53 | 0.53 to 0.55 |

A per-thread counter array indexed by thread number is the classic way to build this by accident.

> **Gotcha**
>
> **Neighbouring objects.** Padding inside a class does not help if you only pad one side. The object before yours and the object after it are on the same lines as your first and last fields.
>
> Per-thread statistics objects, sequence counters and small queues created together at start-up are neighbours. Whether they collide can change from one run to the next.

> **Say it out loud**
>
> *What is false sharing?*
>
> Model answer: Two threads write different variables that sit on the same 64 byte cache line. A core needs exclusive ownership of a line to write it, so the line moves between the cores on every write. The code shares nothing, but each write waits as if it did. Here it made an increment five to twelve times slower.

> **Answers**
>
> 1. Yes. On one cache line they were five to seven times slower here.
> 2. 64 bytes.
> 3. 24 bytes, the size of the object. Often on the same line.
> 4. Ten to fifteen times slower here.

## Burst 2 · Padding, and how the JVM undoes it

About 8 minutes

> **Quiz first**
>
> 1. You put 14 `int` fields between two `long` counters. Where do the counters end up?
> 2. Does `@Contended` work in your own classes by default?
> 3. Why do libraries pad with a chain of superclasses?
> 4. How many bytes is an object with two `@Contended` long fields?

### 6. C++ has alignas. Java does not

In C++ you write `alignas(64)`, or use `std::hardware_destructive_interference_size`. Java gives you no control over alignment or field order. You can only surround a field with other fields and then check what the JVM did.

### 7. The JVM picks the field order

HotSpot's layout code says it: primitive fields are placed first, from the biggest to the smallest, then references, and gaps are filled where possible. Declaration order loses.

```java
class Mixed {
  volatile long head;
  int p1, p2, ... p14;  // 56 bytes "padding"
  volatile long tail;
}

 OFF  SZ  FIELD            (JOL, measured)
  12   4  int  p1
  16   8  long head
  24   8  long tail
  32  52  int  p2 ... p14
```

The two counters ended up side by side. The padding is all behind them.

With seven `long` fields between two `long` counters the order was kept: offsets 16 and 80. That works on this JVM because all the fields are the same size. Nothing promises it.

### 8. Padding through superclasses

A superclass's fields are laid out before the subclass's. So libraries put the padding and the hot field in separate classes of one chain.

```java
class PadA { long a1,a2,a3,a4,a5,a6,a7; }
class Head extends PadA {
  volatile long head; }
class PadB extends Head {
  long b1,b2,b3,b4,b5,b6,b7; }
class Tail extends PadB {
  volatile long tail; }
class Counters extends Tail {
  long c1,c2,c3,c4,c5,c6,c7; }
```

JOL: `head` at offset 72, `tail` at 136, with 56 bytes of padding before, between and after. This is the padded row of the table in burst 1.

A subclass field can still fill a small gap higher up. In the padded queue of burst 3, a subclass `int` took the 4 byte gap after the object header. With `long` padding there is no gap next to the hot fields.

### 9. @Contended

`jdk.internal.vm.annotation.Contended` asks the JVM to do the padding. A field tag puts fields in a group that is padded as one.

| Two `@Contended` long fields | Offsets | Object |
| --- | --- | --- |
| Default flags | 16, 24 | 32 bytes |
| `-XX:-RestrictContended` | 144, 280 | 416 bytes |

By default HotSpot honours the annotation only in JDK classes. In your classes it is silently ignored. With the flag it puts 128 bytes, the default `ContendedPaddingWidth`, before each field and after the last.

| ns per increment, 2 threads |  |
| --- | ---: |
| `@Contended`, default flags | 43 to 60 |
| `@Contended`, with the flag | 8.4 to 8.8 |

To compile against it, `javac` needs an `--add-exports` option for the package `jdk.internal.vm.annotation` in `java.base`.

> **Gotcha**
>
> **@Contended fails quietly.** Lose the flag in a start-up script and the layout goes back to 32 bytes with no warning. The code still compiles and still passes its tests. Here it ran five to seven times slower with two threads.
>
> Print the layout with JOL in a unit test and assert the offsets.

### 10. What padding costs

| Object | Bytes |
| --- | ---: |
| Two counters, no padding | 32 |
| Two counters, superclass padding | 200 |
| Two counters, `@Contended` | 416 |
| One `LongAdder` cell (JDK, `@Contended`) | 280 |
| Agrona one-to-one queue object | 248 |

Padding spends cache to save cache traffic. Use it for the few fields one thread writes at a high rate while another thread works nearby. Do not pad everything.

> **Say it out loud**
>
> *How do you keep two hot fields on separate cache lines in Java?*
>
> Model answer: Put padding fields of the same size before, between and after them, and put padding and hot fields in separate classes of one inheritance chain so the JVM cannot regroup them. Or use @Contended with RestrictContended switched off. Either way, print the real offsets with JOL, because the JVM decides the layout, not the source.

> **Answers**
>
> 1. Next to each other, at offsets 16 and 24. The ints were moved behind them.
> 2. No. It needs `-XX:-RestrictContended`. Without it the annotation is ignored.
> 3. Superclass fields are laid out first, so the JVM cannot mix the padding with the hot field.
> 4. 416 with the flag. 32 without, because nothing happened.

## Burst 3 · Queues, and how to detect it

About 7 minutes

> **Quiz first**
>
> 1. In a one-producer one-consumer queue, which counter does each side write?
> 2. Which fields of such a queue belong on the same cache line?
> 3. You suspect false sharing. Name two ways to confirm it.
> 4. Can one benchmark run prove that two neighbouring objects do not collide?

### 11. Use case: producer and consumer counters

In a ring-buffer queue the producer writes `tail` and the consumer writes `head`. Both read the buffer reference and the mask. Any line that holds a field one side writes and a field the other side uses will bounce.

I wrote a minimal one-producer one-consumer ring of longs and ran the same code with two layouts. 50 million messages a round, 18 rounds each, in millions of messages per second:

| Layout | Object | Range | Median |
| --- | --- | ---: | ---: |
| Counters adjacent | 56 bytes | 42 to 155 | about 125 |
| Counters padded | 224 bytes | 134 to 259 | about 160 |

Very noisy, because both threads spin on a shared machine. An earlier set gave 46 to 165 and 72 to 308. What held up: the unpadded queue has slow rounds at about a third of the padded speed.

### 12. Placement picks the slow rounds

I logged where the unpadded queue object landed for 20 more rounds.

| Where the counters landed | Rounds | M msg/s |
| --- | ---: | ---: |
| `tail` and `head` on one line | 17 | 77 to 148 |
| `tail` on one line, `head` on the next | 3 | 37 to 45 |

Splitting the two counters across lines was the slowest case, in only three rounds. In it the buffer reference sat on the consumer's line and the mask on the producer's, so each side still used the other's line. I did not test that explanation.

The safe rule: place every field, not just head and tail.

### 13. Group fields by who writes them

- **Producer's line:** `tail` and its cached copy of `head`.
- **Consumer's line:** `head` and its cached copy of `tail`.
- **Read-mostly fields** such as the buffer reference and the capacity: away from both.

Agrona 1.23.1 groups its fields this way, except that its consumer keeps no cached tail. Its one-to-one queue, measured with JOL on JDK 21:

```text
 OFF  FIELD
  12  68 padding bytes
  80  long tail              producer
  88  long headCache         producer
  96  long sharedHeadCache
 104  64 padding bytes
 168  long head              consumer
 176  60 padding bytes
 236  int capacity
 240  Object[] buffer
```

It pads with `byte` fields in a chain of superclasses. Session 17 covers the queue itself.

### 14. How to detect false sharing

- **The symptom.** Threads that share no data get slower when run together. Adding a thread lowers the total.
- **Look at the layout.** JOL prints field offsets and object addresses. Check which hot fields are within 64 bytes.
- **Pad and measure again.** That is what every table in this session did.
- **Hardware counters.** On Linux, `perf c2c` reports the cache lines that cores fight over. I could not run it here.

> **Gotcha**
>
> **One good run proves nothing.** In burst 1, pairs 1, 2 and 4, 5 ran at full speed only because they landed on different lines. In another run, or after a collection moves objects, they may not.
>
> A tight loop can also hide it. Two threads doing ordered writes to adjacent fields showed no slowdown here, about 0.15 to 0.2 ns either way. I did not find out why.

### 15. JOL traps I hit

- **Addresses.** With a 512 MB heap JOL reported the 24 byte objects as 192 bytes apart. With `-XX:-UseCompressedOops` it reported 24. Sanity-check addresses against object sizes.
- **Sizes of contended classes.** `ClassLayout.parseClass` reported 288 bytes for the class in card 9. A real instance was 416. Measure an instance.

### 16. Find it in your own code

1. Find an array of counters indexed by thread.
2. Find two objects created together whose fields are written by different threads.
3. Ask how your platform's queues and sequences are padded, and whether the start-up flags include `-XX:-RestrictContended`.

> **Say it out loud**
>
> *How would you prove a slowdown is false sharing?*
>
> Model answer: The symptom is threads that share no data slowing each other down. I print field offsets and addresses with JOL and look for fields written by different threads within 64 bytes. Then I pad them apart and measure again, more than once, because placement changes between runs. On Linux, perf c2c can name the contended lines.

> **Answers**
>
> 1. The producer writes the tail. The consumer writes the head.
> 2. Fields written by the same thread. Read-mostly fields go apart from both.
> 3. Print the layout with JOL. Pad and measure again. Or use `perf c2c` on Linux.
> 4. No. Placement depends on where the allocator started, and it can change.

## Tomorrow: 2 minute recall

*Do this before you start session 17. Answers are on the next page.*

1. Define false sharing in one sentence.
2. What did the JVM do with `int` padding between two `long` counters?
3. Why does superclass padding work?
4. What does `@Contended` need before it works in your classes?
5. How far apart were `AtomicLong` objects allocated in a loop?
6. Which queue fields go on the producer's line?

## Recall answers

1. Two threads write different variables on the same cache line, so the line bounces between their cores.
2. It moved the ints behind the longs. The counters ended up adjacent.
3. A superclass's fields are laid out before the subclass's, so padding and hot field cannot be regrouped.
4. `-XX:-RestrictContended` at run time, and an `--add-exports` to compile.
5. 24 bytes. Most neighbouring pairs shared a line.
6. The tail and the producer's cached copy of the head.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux on x86, 4 cores. Cache line size read from the operating system.

- Every offset and size: OpenJDK's JOL tool 0.17. Addresses with compressed references off.
- Every timing: at least two JVM runs, ranges shown. Other jobs shared the cores.
- `RestrictContended` default and padding width: the JVM's own flag listing.

**Read in source**: HotSpot 21 field layout and class parsing code. JDK 21 `Contended` and `Striped64`. Agrona 1.23.1 classes from its jar.

> **Not checked**
>
> - **Zing.** Not run. Field layout and `@Contended` handling belong to the JVM, so Azul's may differ. Check with JOL on your platform's JVM.
> - `perf c2c` was not run. The tool is not installed here.
> - General knowledge, not tested: how cores trade ownership of a line, that a collection can move objects onto different lines, the C++ comparison, and other CPUs with other line sizes.
> - Why 128 bytes of padding and not 64 was not checked.
> - Not explained: the ordered-write loop that showed no slowdown, and why the split unpadded queue was the slowest.

---

# Session 17: Single writer and lock-free queues

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- Why giving each piece of state one writer thread beats sharing it behind a lock or a CAS.
- How SPSC and MPSC ring buffers hand a message to another thread with no lock and no garbage, and what the Disruptor, JCTools and Agrona each give you.
- Why blocking queues, unbounded queues and slow consumers hurt, and what back-pressure and batching do about it.

All numbers are measured on OpenJDK 21 on a shared 4-core cloud machine. Two-thread timings on it are noisy, so they are given as ranges. See the last page for how, and for what was not checked.

## Burst 1 · One writer per piece of state

About 6 minutes

> **Quiz first**
>
> 1. Two threads increment one `AtomicLong`. Is the total work faster or slower than one thread doing all of it?
> 2. What does "single writer" mean for a piece of state such as an order book?
> 3. One thread writes a counter. How can others read it safely without a lock?
> 4. Two threads call `offer` on a single-producer queue. What goes wrong, and does Java tell you?

### 1. The principle

Give every piece of mutable state exactly one thread that writes it. When another thread wants a change, it sends the owner a message.

The owner needs no lock and no CAS retry loop. You know the design from C++: one thread owns the book.

### 2. What sharing costs

One counter, 50 million increments in total, split across the threads. The two lock rows with 2 threads ran 20 million. Wall time divided by total increments:

| How the counter is written | ns per increment |
| --- | ---: |
| Plain `long` field, 1 thread | 0.3 |
| `AtomicLong`, 1 thread | 5 |
| `AtomicLong`, 2 threads | 20 to 27 |
| `synchronized`, 2 threads | 26 to 43 |
| `ReentrantLock`, 2 threads | 51 to 52 |

A second writer did not halve the time. The same work took four to five times longer: the two cores keep taking the counter's cache line from each other.

### 3. Publishing from one writer

Other threads may need to read what the owner wrote. The owner publishes it with an ordered store.

```java
seq++;                   // owner thread only
published.lazySet(seq);  // an AtomicLong
```

Measured in the same loop: `lazySet` cost 0.3 ns per update, the same as the plain field. Its Javadoc gives it the memory effects of `VarHandle.setRelease`. Readers call `get()`. See Session 14, The Java Memory Model.

### 4. Messages instead of shared state

Queues between threads are named by who writes and reads: SPSC is single producer, single consumer. Then MPSC, SPMC and MPMC. Pick the narrowest shape that fits. Each extra writer on a queue index brings back the cost in card 2.

> **Use case**
>
> **Gateway thread to strategy thread.** The gateway thread decodes and offers events to an SPSC ring. The strategy thread polls it. It alone owns the book, positions and order state, so none of that needs a lock. Orders go back through a second SPSC ring.

> **Gotcha**
>
> You keep the rule by hand. Measured: two threads each offered 1,000,000 items to one JCTools `SpscArrayQueue`. No exception. In one round the consumer received 1,613,389 of 2,000,000. In three rounds of four, both producers stuck with `offer` returning false for good.

> **Say it out loud**
>
> *Why is one writer thread faster than two writers sharing the state?*
>
> Model answer: with two writers every update needs a lock or a CAS, and the cache line bounces between two cores. The same increments took four to five times longer with two threads than with one. With one writer the update is a plain store. Others send it messages.

> **Answers**
>
> 1. Slower. 5 ns per increment with one thread, 20 to 27 with two.
> 2. One thread writes it. Everyone else sends that thread messages.
> 3. The writer publishes with an ordered store such as `lazySet`.
> 4. Messages are lost and the queue can jam. No exception.

## Burst 2 · Ring buffer queues

About 8 minutes

> **Quiz first**
>
> 1. How many bytes does `LinkedBlockingQueue` allocate per offer? And `ArrayBlockingQueue`?
> 2. You ask JCTools for an SPSC queue of capacity 1000. What capacity do you get?
> 3. Why can an SPSC queue avoid CAS completely?
> 4. What sits in the slots of a Disruptor ring: your message objects or its own?

### 5. What each queue allocates

Bytes allocated per offer and poll, same message object, after warm-up:

| Queue | Bytes |
| --- | ---: |
| `LinkedBlockingQueue` | 24 |
| `ConcurrentLinkedQueue` | 24 |
| `LinkedTransferQueue` | 32 |
| `ArrayBlockingQueue`, nobody waiting | 0 |
| JCTools SPSC and MPSC array queues | 0 |
| Agrona one-to-one and many-to-one | 0 |
| Disruptor, per publish | 0 |

The linked queues wrap every message in a node. JOL shows the node is 24 bytes. That is garbage on every message.

`ArrayBlockingQueue` allocates nothing while no thread has to wait. A consumer that blocked in `take()` allocated 32 bytes per wait here. And the JDK source shows one `ReentrantLock` guarding both ends and a `signal` on every insert. Card 9 shows the cost.

### 6. How an SPSC ring works

An array, a producer index and a consumer index. The indices only grow. The slot is the index masked by capacity minus one.

```java
// producer thread only (simplified)
boolean offer(E e) {
    long p = producerIndex;   // plain read
    long c = consumerIndex;   // volatile read
    if (p - c == capacity)
        return false;         // full
    buffer[(int) (p & mask)] = e; // ordered
    producerIndex = p + 1;    // ordered store
    return true;
}
```

Only the producer writes `producerIndex`. Only the consumer writes `consumerIndex`. Each index has a single writer, so neither side needs a CAS or a lock. The JCTools source for `SpscArrayQueue.offer` has this shape: plain load of its own index, ordered store of the element, ordered store of the index.

The other side's index is different: another thread writes it, so it needs a volatile or acquire read. A plain read could be hoisted, as in Session 14. Agrona declares it volatile and reads it only when its cached copy says full.

The indices are padded apart: JOL shows them at offsets 288 and 432 of the queue object. See Session 16, False sharing and padding.

### 7. MPSC: producers must race

With many producers the tail index has many writers. The Agrona and JCTools sources both claim a slot with a CAS loop on the tail. The single consumer still needs no CAS.

Rough throughput on this shared machine, one producer and one consumer, lowest to highest run:

| Queue | Million per second |
| --- | ---: |
| `LinkedBlockingQueue` | 2 to 8 |
| `ArrayBlockingQueue` | 6 to 9 |
| JCTools MPSC, `poll` | 5 to 8 |
| Agrona one-to-one | 36 to 148 |
| Disruptor, single producer | 31 to 149 |
| JCTools SPSC | 92 to 177 |

The MPSC row is low for a reason. Its `poll` reads the producers' index when the queue looks empty, so a spinning consumer fights the producer for that cache line. With `relaxedPoll`, which skips that read, it reached 13 to 22 million.

> **Gotcha**
>
> **Capacity is a power of two**, because the slot is found by masking. Asked for 1000, the JCTools and Agrona queues gave 1024 without a word. The Disruptor threw `IllegalArgumentException`: bufferSize must be a power of 2.

### 8. The Disruptor, JCTools and Agrona

The **Disruptor** is a ring of preallocated events. To send, you claim a slot, copy your fields into the event already there, and publish.

```java
long seq = ring.next();      // claim
try {
    OrderEvent e = ring.get(seq);
    e.price = px;
    e.qty = qty;             // copy fields in
} finally {
    ring.publish(seq);       // make visible
}
```

From its user guide: publish in `try/finally`, because a claimed slot that is never published can corrupt the Disruptor's state and, with several producers, stall the consumers for good. Every consumer sees every event, and consumers can be ordered: journal first, business logic after.

- **JCTools**: queues of references in all four shapes, with `drain` and `fill` for batches.
- **Agrona**: the same kind of queue, plus ring buffers that carry **bytes**. See Session 19, Binary codecs: SBE and FIX.

> **Say it out loud**
>
> *How does an SPSC ring pass a message without a lock?*
>
> Model answer: an array with a producer index and a consumer index. The producer writes the element, then publishes its index with an ordered store. The consumer reads the slot, then publishes its own index. Each index has one writer, so no CAS, no lock, no allocation.

> **Answers**
>
> 1. 24 bytes, one node per message. `ArrayBlockingQueue` allocates 0 when nobody waits, and 32 bytes per blocked `take()` here.
> 2. 1024. It rounds up to a power of two.
> 3. Each index has one writer, so an ordered store is enough.
> 4. Its own preallocated events. You copy your fields in.

## Burst 3 · Waiting, back-pressure and batching

About 8 minutes

> **Quiz first**
>
> 1. A consumer is blocked in `take()` on an empty queue. A message arrives. Is the hand-off nearer 0.3, 10 or 1,000 microseconds?
> 2. What is the capacity of `new LinkedBlockingQueue()`?
> 3. The ring is full. Name three things the producer can do.
> 4. A consumer pays one expensive flush per message and is falling behind. How can it catch up on the same hardware?

### 9. Wake-up latency

One message every 200 microseconds, so the consumer is always waiting. Time from offer to the consumer holding the message, in microseconds. The first three rows block in `take()` or on a lock:

| Consumer waits by | Median | 99% |
| --- | ---: | ---: |
| `ArrayBlockingQueue` | 11 to 12 | 131 to 295 |
| `LinkedBlockingQueue` | 11 | 18 to 30 |
| Disruptor, blocking | 11 to 12 | 17 to 19 |
| SPSC, `parkNanos(1)` | 29 to 30 | 59 to 183 |
| SPSC, `yield()` | 0.3 to 0.4 | 0.8 to 1,481 |
| SPSC, busy spin | 0.3 to 0.4 | 0.5 to 1.8 |
| Disruptor, busy spin | 0.3 | 0.4 to 1.0 |

A blocked consumer is woken through the operating system. Here that cost about 11 microseconds at the median, some thirty times the busy spin. The producer pays too: the JDK source shows the insert calling `signal` while it holds the lock.

Every row also had a worst case of 0.3 to 5.8 milliseconds. That is this shared machine taking the core away. Session 18, Threads, cores and waiting, is about keeping it.

> **Gotcha**
>
> `Thread.yield()` matched the busy spin at the median, but in one round its 99% was 1.5 milliseconds. Yield offers the core to anyone who wants it. And a consumer polling with `parkNanos(1)` saw messages about 30 microseconds late at the median. Each 1 nanosecond park really slept about 60 microseconds. Session 18 shows why.

### 10. Unbounded queues

`new LinkedBlockingQueue()` has capacity `Integer.MAX_VALUE`: `remainingCapacity()` returned 2,147,483,647. `ConcurrentLinkedQueue` has no bound at all.

An unbounded queue never tells the producer to stop. If the consumer is slower, the backlog grows, each message waits longer than the last, and the heap fills: 24 bytes of node per queued message, measured. You find out when the garbage collector stalls the process.

Also: `size()` on a `ConcurrentLinkedQueue` walks the list. With 2,000,000 items it took 10 ms.

### 11. Back-pressure

A bounded queue tells the producer the truth. Measured when full: `offer` returned false on JCTools, Agrona and `ArrayBlockingQueue`. `ArrayBlockingQueue.add` threw `IllegalStateException`. The Disruptor's `tryNext` threw `InsufficientCapacityException`.

Then the producer must choose. It is a business decision:

- **Wait**: the delay moves upstream, in the end to the socket.
- **Drop**: never for orders or executions.
- **Conflate**: keep the latest value per instrument. Often right for prices.
- **Cut off**: fail the slow consumer and alert.

### 12. Batching

When the consumer is behind, let it take what is waiting and pay the expensive step once per batch: one socket write, one journal flush.

```java
int n = 0;
Msg m;
while (n < 64 && (m = q.poll()) != null) {
    apply(m);
    n++;
}
if (n > 0) flush();   // once per batch
```

Simulated consumer: about 100 ns of work per message, 2,000 ns per flush, 1,000,000 messages.

| Consumer | Million per second | Flushes |
| --- | ---: | ---: |
| Flush every message | 0.42 | 1,000,000 |
| Drain up to 64, flush | 2.6 to 3.4 | 15,600 |

Batches grow only when there is a backlog. Cap the batch: with no cap, a first version of this test flushed once in the whole run. JCTools and Agrona queues have `drain(consumer)`. A Disruptor handler gets an `endOfBatch` flag.

> **Gotcha**
>
> **Slow consumers.** In a Disruptor the producer cannot pass the slowest consumer. Measured: a ring of 8 whose consumer never moved accepted 8 publishes, then `tryNext` failed. One slow consumer on the hot ring, such as a logger, ends up stopping everyone. Give slow work its own queue and policy.

> **Use case**
>
> **Gateway to strategy, complete.** A bounded SPSC ring sized for the burst you must absorb. The strategy thread busy-spins on it, drains a capped batch, updates the book, then decides once. If the ring fills, prices are conflated. An execution is never dropped.

> **Say it out loud**
>
> *Your strategy thread is fed by a default `LinkedBlockingQueue`. What is wrong with that?*
>
> Model answer: three things. It allocates a 24-byte node per message. A consumer blocked in take is woken through the operating system, about 11 microseconds at the median when measured, against 0.3 for a busy spin. And it is unbounded, so a slow consumer shows up as growing latency and a full heap, not as back-pressure.

> **Answers**
>
> 1. About 10. Median 11 to 12 microseconds, against 0.3 for a busy spin.
> 2. `Integer.MAX_VALUE`. In practice unbounded.
> 3. Wait, drop, conflate, or cut off the slow consumer.
> 4. Drain what is waiting and flush once per batch. Six to eight times the throughput here.

## Tomorrow: 2 minute recall

*Do this before you start session 18. Answers are on the next page.*

1. What is the single-writer principle?
2. What did a second thread do to the cost of incrementing one `AtomicLong`?
3. Why does an SPSC ring need no CAS, and where does an MPSC ring need one?
4. What does `LinkedBlockingQueue` allocate per message, and how long did a blocked consumer take to wake?
5. What is back-pressure, and what are the producer's four choices when the queue is full?
6. Why does batching help a consumer that is behind, and why cap the batch?

## Recall answers

1. Each piece of mutable state has exactly one thread that writes it. Others send it messages.
2. 5 ns per increment alone, 20 to 27 ns with two threads. Four to five times slower in total.
3. Each index has one writer. With many producers the tail has many writers, so they CAS for a slot.
4. A 24-byte node. About 11 microseconds at the median, against 0.3 for a busy spin.
5. A bounded queue reports that it is full. Wait, drop, conflate, or cut off the consumer.
6. The expensive step is paid once per batch, and batches grow only under load. Without a cap the flush may never run.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 virtual cores, no hyperthreads. Libraries: JCTools 4.0.7, Agrona 1.23.1, LMAX Disruptor 4.0.0, JOL 0.17. The Agrona rows were rerun on a classpath that names `agrona-1.23.1.jar`, because a wildcard classpath here can pick up the newer Agrona bundled in the SBE jar.

- Allocation: `ThreadMXBean.getThreadAllocatedBytes` around 300,000 offer and poll pairs, after warm-up.
- Node size and field offsets: JOL.
- Counter costs: 50 million increments in total, 20 million for the two-thread lock rows, three runs.
- Throughput: 20 million messages, several runs. The Agrona row is three reruns on Agrona 1.23.1.
- Blocked `take()`: 20,000 waits with the producer 100 microseconds behind, allocation counted on the consumer thread.
- Hand-off latency: two rounds of 50,000 messages, first fifth dropped.
- Capacity, full-queue behaviour, the two-producer misuse test and the batching test: run as the cards describe.

**Read in source**: JDK 21 source and Javadoc for `ArrayBlockingQueue`, `LinkedBlockingQueue` and `AtomicLong.lazySet`. JCTools source for the SPSC and MPSC array queues, and its README. Agrona 1.23.1 source for its array queues. The `RingBuffer` interface in the current Agrona source. The LMAX Disruptor user guide.

**Rough, not exact**: every timing. The machine is a shared cloud VM with other work running. Medians were fairly stable. The 99% figures, worst cases and throughput ranges mostly show the machine. Measure on your own hardware before quoting any of them.

> **Not checked**
>
> - Zing or any Azul JVM. Nothing here was run on it. Allocation per offer comes from the library code and should carry over. The timings were not tested there.
> - Pinned or isolated cores. All latency numbers are from unpinned threads on a shared machine.
> - More than one producer on the MPSC queues, and more than one consumer on a Disruptor. Only one producer and one consumer were timed.
> - The Agrona byte ring buffers: described from the interface source, not run.
> - Disruptor `next()` on a full ring. The test used `tryNext()`, which fails at once.
> - The cache-line explanation of contention, the advice on drop, conflate and cut-off, and the C++ comparison are general knowledge, not measurements. The name "single-writer principle" is Martin Thompson's. His article was not reread for this session.

---

# Session 18: Threads, cores and waiting

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What each way of waiting costs: park, timed park, yield and busy spin, and what `onSpinWait` adds.
- Why a spinning thread needs a core of its own, and where the JVM's own threads run when you pin.
- How to lay out the threads of a trading process, and why virtual threads stay off the hot path.

Timings are measured on OpenJDK 21 on a shared 4-core cloud machine with no hyperthreads and one NUMA node. They are rough and given as ranges. Isolated cores, hyperthreads and NUMA could not be tried here. Those parts come from sources that were read and are marked. See the last page.

## Burst 1 · Ways to wait

About 7 minutes

> **Quiz first**
>
> 1. A thread is parked. Another thread calls `unpark`. How long until the parked thread runs: nanoseconds, microseconds or milliseconds?
> 2. You call `LockSupport.parkNanos(1)`. How long does the call take?
> 3. Who pays for a wake-up: the waiter, the thread that calls `unpark`, or both?
> 4. Does a spin loop still work if you remove `Thread.onSpinWait()`?

### 1. Three ways to wait

- **Park.** The kernel puts the thread to sleep and frees the core. Someone must wake it. Locks, conditions and blocking queues all park.
- **Yield.** The thread stays runnable and offers its core to others.
- **Spin.** The thread loops and checks. It keeps the core at 100%.

In C++ terms: a futex or condition variable, `sched_yield`, and a pause loop.

`park()` may return for no reason. Its Javadoc says so. Always park inside a loop that checks the condition again.

### 2. What a wake-up costs

One thread publishes a time stamp every 200 microseconds. The waiter measures how late it sees it.

| The waiter | Median, µs | 99%, µs |
| --- | ---: | ---: |
| `park()`, `unpark` | 12 to 13 | 21 to 24 |
| `parkNanos(1)` loop | 31 to 32 | 60 |
| `sleep(1)` loop | 530 | 1,070 |
| `yield()` loop | 0.31 to 0.34 | 1.0 |
| Empty spin loop | 0.24 to 0.25 | 0.5 to 11 |
| Spin, `onSpinWait` | 0.22 to 0.25 | 0.5 to 12 |

A parked thread reacted about 50 times later than a spinning one. The 99% column of the spin rows moved between rounds. That is the shared machine taking the core away.

### 3. The waker pays too

In the same test the call to `unpark()` took the calling thread 6.7 to 7.9 microseconds at the median. If your strategy thread wakes a parked logger, the strategy pays that.

So the hot thread should not wake anyone. It writes to a ring. The cold thread polls the ring and sleeps between polls in its own time.

### 4. A timed park is not that short

| Call | Took (median) |
| --- | ---: |
| `parkNanos(1)` | 60 µs |
| `parkNanos(10_000)` | 70 µs |
| `parkNanos(100_000)` | 160 µs |
| `Thread.sleep(1)` | 1.07 ms |
| `Thread.yield()` | 0.19 µs |

Every timed wait came back about 60 microseconds late. This Linux adds slack to timers: `/proc/self/timerslack_ns` read 50,000 ns. With the slack set to 1,000 ns before starting the JVM, `parkNanos(1)` took 11 to 12 microseconds.

### 5. onSpinWait

```java
while ((msg = ring.poll()) == null) {
    Thread.onSpinWait();
}
```

Its Javadoc calls it a hint that the caller is busy-waiting. The loop "would remain correct even if the onSpinWait method was not called at all", but on some architectures the JVM may issue processor instructions that handle such loops better.

Measured: 9 ns per call, against under 1 ns for a plain loop step. So the hint does slow the loop down. The wake-up latency did not change on this machine.

> **Say it out loud**
>
> *Why does the hot thread of a trading system spin instead of blocking?*
>
> Model answer: a parked thread took about 12 microseconds to react here, and waking it cost the other thread 7 more. A spinning thread saw the message in a quarter of a microsecond. The price is one core at 100% for every spinner.

> **Answers**
>
> 1. Microseconds. 12 to 13 at the median here.
> 2. About 60 microseconds here, because of timer slack.
> 3. Both. The waiter is late and the caller spent about 7 microseconds in `unpark`.
> 4. Yes. It is only a hint to the JVM and the processor.

## Burst 2 · Cores: who runs where

About 8 minutes

> **Quiz first**
>
> 1. Five threads spin on four cores. How much of its time does each one lose?
> 2. A Java program starts one thread of its own. How many OS threads does the process have: 2, about 5, or about 20?
> 3. You start with `taskset -c 3 java ...`. Which threads end up on CPU 3?
> 4. What does the JVM change when it sees only one CPU?

### 6. A spinner owns a core

Threads that spin and read the clock, on 4 CPUs, for 4 seconds. A gap is time when a thread did not run. Long gaps are those over 1 ms, counted per thread per second.

| Threads | Time lost | Long gaps | Worst gap |
| --- | ---: | ---: | ---: |
| 1 to 3 | 0.1 to 0.3% | under 1 | 1 to 4 ms |
| 4 | 0.7 to 2.6% | 1 to 5 | 13 to 16 ms |
| 5 | 21 to 35% | 51 to 82 | 15 to 24 ms |
| 6 | 34 to 39% | 83 to 92 | 8 to 24 ms |
| 8 | 50% | 120 to 124 | 9 to 16 ms |

A spinner never gives its core back, so the kernel takes it away in slices. With five spinners most of the lost time came in gaps of 4 to 8 ms. Most of the worst gaps were 8 ms or a multiple of it. With four spinners on four CPUs nothing is left for the JVM and the OS. That is probably why the worst gap jumped to 13 ms.

### 7. Yield when cores are short

The same test with `Thread.yield()` in the loop: 5 and 8 threads lost under 1% of their time in gaps over 0.1 ms, and the worst gap was 2 to 4 ms. They take turns in thin slices.

The cores are still shared. The test did not measure how much work each thread got done. The Javadoc of `yield` says it is "rarely appropriate to use this method".

### 8. The JVM's own threads

A program with one thread of its own, idle, had 19 OS threads. Listed from `/proc/<pid>/task`:

- GC: GC Thread#0, G1 Main Marker, G1 Conc#0, G1 Refine#0, G1 Service.
- JIT: one C1 and one C2 compiler thread.
- VM Thread, VM Periodic Task, Signal Dispatcher, Service Thread, Monitor Deflation, Notification.
- Reference Handler, Finalizer, Common-Cleaner.
- The launcher thread, `main` and the program's one thread.

More can start under load. On 4 CPUs the flags allowed 4 parallel GC threads and 3 compiler threads.

### 9. Pinning

```text
taskset -c 3 java ...       # whole JVM
taskset -cp 3 <thread id>   # one thread
```

One spinning thread, watched for 5 seconds. Preempted means the kernel took its CPU away.

| Setup | CPU 3 | Preempted |
| --- | ---: | ---: |
| No pinning | any | 9 to 13 times |
| Whole JVM on CPU 3 | all 14 | 140 times |
| JVM on 0-2, spinner on 3 | spinner | 10 to 14 times |

Pinning one thread does not keep other processes off its core. For that the core must be isolated.

From inside Java, the OpenHFT Java-Thread-Affinity library binds the current thread to a CPU with `AffinityLock.acquireLock()`. Read in its README, not run here.

### 10. Isolated cores

The Linux boot parameter `isolcpus` takes cores away from the scheduler. The affinity library's README says isolated CPUs "will not have tasks running on them unless explicitly assigned", and that CPU 0 stays with the operating system.

So the recipe is: isolate cores at boot, then pin one spinning thread to each. Not run here. This machine has no isolated cores.

> **Gotcha**
>
> **JVM threads on a pinned core.** `taskset -c 3 java` pins the whole process. All 14 JVM threads sat on the spinner's core and it was preempted ten times as often.
>
> The JVM also sizes itself from the CPUs it can see. With one CPU it reported 1 processor, switched from G1 to the Serial collector and gave the common pool 1 thread. `-XX:ActiveProcessorCount=n` overrides the count: with 2 it used the same sizes as two real CPUs.

> **Say it out loud**
>
> *You have 8 cores. How many busy-spinning threads can you run?*
>
> Model answer: fewer than 8. Each spinner needs a core to itself, and the JVM's GC and compiler threads and the OS need somewhere to run. Five spinners on four cores each lost a fifth or more of their time, mostly in gaps of 4 to 8 ms.

> **Answers**
>
> 1. A fifth or more: 21 to 35% measured, mostly in gaps of 4 to 8 ms.
> 2. About 20. This one had 19.
> 3. All of them, the GC and compiler threads included.
> 4. It picks the Serial collector and shrinks its thread pools.

## Burst 3 · Laying out a trading process

About 7 minutes

> **Quiz first**
>
> 1. What is the concern with two spinning threads on the two hyperthreads of one core?
> 2. What carries a virtual thread?
> 3. Four virtual threads spin on four CPUs. You start a fifth. When does it run?
> 4. Which threads of a trading process should park instead of spin?

### 11. Hyperthreads

With hyperthreading the OS shows two CPUs for one physical core. Two spinners on such a pair share that core's hardware.

Not measured: this machine has one thread per core. Two sources that were read agree. The Disruptor guide says its busy-spin strategy needs fewer spinning threads than physical cores, "e.g. hyper-threading should be disabled". The affinity library can reserve a whole core and leave the twin CPU unused.

### 12. NUMA

On a machine with more than one socket, each socket has its own memory. A thread that uses the other socket's memory waits longer for it. The usual layout keeps a hot thread, its memory and its network card on one socket.

The JDK 21 manual describes `-XX:+UseNUMA` as increasing the use of "lower latency memory", off by default. Not run here: one node.

### 13. Virtual threads

The `Thread` Javadoc says virtual threads suit tasks that spend most of their time blocked and "are not intended for long running CPU intensive operations". They run on carrier threads: in the JDK 21 source, a `ForkJoinPool` with one worker per available processor.

| Measured on 4 CPUs | Platform | Virtual |
| --- | ---: | ---: |
| 4 spin. A 5th thread runs after | 1.8 ms | never |
| Wake-up by `unpark`, median, in this test | 10 µs | 12 to 13 µs |

The fifth virtual thread had not run after 3 seconds. It ran when the spinners stopped. Nothing took a carrier away from a virtual thread that did not block.

So: fine for many mostly idle connections, such as admin sessions. Not for the hot path.

> **Use case**
>
> **The thread layout of a trading process.** A sketch that follows from the cards. Not measured as a whole.
>
> | Thread | Waits by | Runs on |
> | --- | --- | --- |
> | Market data in | spin | own isolated core |
> | Strategy | spin | own isolated core |
> | Orders out | spin | own isolated core |
> | Journal writer | spin or yield | own core if spare |
> | Logging, admin | park | shared cores |
> | JVM GC and JIT | park | shared cores |
>
> Hot threads pass work through SPSC rings, as in Session 17. No hot thread wakes another thread.

> **Gotcha**
>
> **Count physical cores.** Keep the spinners fewer than the physical cores you isolated. `lscpu` shows "Thread(s) per core". Then list the threads of the live process and check each one's CPU mask.
>
> On Zing the JVM's own threads have other names and counts. Not tested.

> **Say it out loud**
>
> *Describe the thread layout of a low-latency Java process.*
>
> Model answer: a few hot threads, each spinning on its own isolated physical core, passing messages through rings. Everything else parks on the remaining cores: logging, admin, and the JVM's GC and compiler threads. The JVM is told how many CPUs it really has for those.

> **Answers**
>
> 1. They share one physical core. The sources read say to give a spinner a whole core.
> 2. A carrier: a platform thread from a `ForkJoinPool`.
> 3. Not until a spinner stops. It had not run after 3 seconds.
> 4. Everything off the hot path: logging, admin, timers, and the JVM's own threads.

## Tomorrow: 2 minute recall

*Do this before you start session 19. Answers are on the next page.*

1. How late did a parked thread react, against a spinning one?
2. Why did `parkNanos(1)` take 60 microseconds?
3. What happened with five spinners on four cores?
4. What is wrong with `taskset -c 3 java` for a process that has a spinning thread?
5. What must be true of a core before a spinner really owns it?
6. Why not run a spin loop on a virtual thread?

## Recall answers

1. 12 to 13 microseconds against a quarter of a microsecond. The waker paid about 7 more.
2. Linux timer slack, 50,000 ns on this machine. With 1,000 ns of slack it took 11 to 12.
3. Each lost a fifth or more of its time, mostly in gaps of 4 to 8 ms. The worst gap was 15 to 24 ms.
4. Every JVM thread lands on that core too, and the JVM sizes itself for one CPU.
5. Isolated from the scheduler, the thread pinned to it, and no busy hyperthread twin.
6. It holds its carrier. Four of them kept a fifth virtual thread from running at all.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux under KVM, 4 virtual cores, one thread per core, one NUMA node, no isolated cores.

- Wake-up latency: 30,000 signals 200 microseconds apart, first fifth dropped, two rounds.
- Call durations: 20,000 calls each, four rounds. The slack test set `timerslack_ns` to 1,000 before starting the JVM.
- Spinners and cores: 4 seconds per run, two runs each, in runs where other processes used under 0.1 CPU. The 35% for five spinners is from a run where they used 0.7.
- JVM threads and CPU masks: read from `/proc` and `taskset -p` on a live process. "Preempted" is the kernel's count of involuntary context switches for the spinner.
- JVM sizing: `-XX:+PrintFlagsFinal` and `availableProcessors()` under `taskset`.
- Gap sizes with five spinners: a second program that sorts the gaps by length, two runs. Gaps of 4 to 7.5 ms held 53% and 87% of the lost time.
- Virtual threads: the starvation test and the wake-up test, two rounds.

**Read in source**: JDK 21 Javadoc for `Thread.onSpinWait`, `Thread.yield` and the virtual-thread notes on `Thread`. JDK 21 source of `VirtualThread` for the carrier pool. The JDK 21 `java` manual page for `ActiveProcessorCount` and `UseNUMA`. The README of OpenHFT Java-Thread-Affinity. The LMAX Disruptor user guide.

**Rough, not exact**: every timing. The machine is a shared cloud VM. The 99% figures and worst gaps mostly show the machine.

> **Not checked**
>
> - Isolated cores, `isolcpus` and cpusets. Not run: they need boot or root settings this machine does not allow. Described from the affinity library's README. The Linux kernel documentation was not read.
> - Hyperthreads. Not run: one thread per core here. The claim that twins slow each other is from the two sources named, not measured.
> - NUMA. Not run: one node. The manual also says `UseNUMA` works only with the parallel collector. That sentence was not checked against G1 and is left out of the card.
> - The Java-Thread-Affinity library. Not installed and not run. Per-thread pinning was done from outside with `taskset`.
> - Zing or any Azul JVM. Nothing here was run on it.
> - JEP 444 (virtual threads) could not be opened from here. The virtual-thread card rests on the Javadoc, the JDK source and the two tests.
> - That `onSpinWait` becomes the x86 PAUSE instruction, the C++ comparison, the NUMA layout advice and the thread layout table are general knowledge or design advice, not measurements.
> - Real-time scheduling priorities, interrupt affinity and CPU power states. Not covered.

---

# Session 19: Binary codecs: SBE and FIX

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- How a generated SBE flyweight reads and writes a message in a buffer without creating objects, and what the bytes look like.
- Three traps of the Java codecs: field access order, schema versions and stale bytes, with what each one did here.
- How to parse and build FIX text without garbage, and why a price is a `long` and not a `double`.

You know FIX and SBE as protocols. This session is about the Java style. Codecs were generated with the SBE tool, version 1.42.1, from a small made-up schema and run on OpenJDK 21. Timings are rough. See the last page.

## Burst 1 · A flyweight over bytes

About 7 minutes

> **Quiz first**
>
> 1. A reused SBE decoder decodes one order. How many bytes does that allocate?
> 2. After `wrap`, where does the decoder keep the price?
> 3. What comes before the fields of an SBE message on the wire?
> 4. A book update has a group of 5 levels of 14 bytes each. How many bytes is the group?

### 1. The idea

In C++ you can lay a packed struct over the bytes. Java has no struct overlay. The Java answer is a flyweight: one reusable object that holds a buffer and an offset. Each getter reads straight from the buffer.

```java
// generated NewOrderDecoder
public long price() {
  return buffer.getLong(
      offset + 8, BYTE_ORDER);
}
```

The SBE tool generates an encoder and a decoder class per message from the XML schema. Nothing is parsed up front and no field is copied until you ask for it. Session 7 covered flyweights, Session 13 the buffers.

### 2. The bytes

One `NewOrder` message of the test schema, 60 bytes:

| Part | Bytes |
| --- | ---: |
| Message header | 8 |
| Block of fixed fields | 37 |
| `account`: length, then "ACC-17" | 2 + 6 |
| `text`: length, then "hello" | 2 + 5 |

The header as it was written:

```text
25 00   blockLength  37
02 00   templateId   2
07 00   schemaId     7
01 00   version      1
```

In the block, price sat at offset 8, qty at 16, symbol at 24, side at 32. The schema says little-endian: the price 0x0102030405060708 was stored as `08 07 06 05 04 03 02 01`.

### 3. Encode and decode

```java
enc.wrapAndApplyHeader(buf, 0, hdrEnc)
   .clOrdId(7).price(1_012_500)
   .qty(100).instrumentId(42)
   .putSymbol(SYM, 0).side(Side.BUY)
   .maxFloor(
       NewOrderEncoder.maxFloorNullValue());
enc.putAccount(ACC, 0, 6)
   .putText(TXT, 0, 5);
```

```java
dec.wrapAndApplyHeader(buf, 0, hdrDec);
long px = dec.price();
int qty = dec.qty();
```

Allocation per message, measured after warm-up:

| Per message | Garbage |
| --- | ---: |
| Encode, reused encoder | 0 |
| Decode, reused decoder | 0 |
| New decoder each time, kept in a field | 80 B |

The header encoder and the header decoder are two objects. The SBE Design Principles page calls the codecs allocation-free flyweights. That only holds if you create each codec once and reuse it, as measured above.

### 4. Repeating groups

A `BookUpdate` has a 16-byte block, then a group. The group starts with a 4-byte header: entry length 14 and the count. Then the entries, back to back.

```java
var g = dec.entries();
while (g.hasNext()) {
  g.next();
  book.set(g.level(), g.price(), g.qty());
}
```

The group decoder is a flyweight too. It moved over 5 levels with 0 bytes allocated. Sizes measured: 28 bytes with no levels, 42 with one, 98 with five, 168 with ten.

### 5. What it costs

A `BookUpdate` with 5 levels, rough timings:

| Setting | Encode | Decode |
| --- | ---: | ---: |
| Default | 22 to 25 ns | 17 to 26 ns |
| Bounds checks off | 8 to 16 ns | 11 to 16 ns |

The codecs sit on Agrona buffers, which check every access by default. Encoding 98 bytes into a 64-byte buffer threw `IndexOutOfBoundsException`. The flag `-Dagrona.disable.bounds.checks=true` removes the checks.

> **Use case**
>
> **Decoding market data.** One header decoder and one decoder per message type, all created at start-up. Per packet: wrap the header, switch on the template id, wrap the matching decoder. The code is below.
>
> Copy the numbers you need into your own book. Do not keep the decoder or the buffer: the next packet overwrites both.

```java
hdrDec.wrap(buf, off);
switch (hdrDec.templateId()) {
  case BookUpdateDecoder.TEMPLATE_ID ->
    onBook(book.wrapAndApplyHeader(
        buf, off, hdrDec));
  ...
}
```

> **Say it out loud**
>
> *What is a flyweight codec, and why does it create no garbage?*
>
> Model answer: one reusable object that holds a buffer and an offset. Every getter reads a primitive at a fixed offset, every setter writes one. Wrapping the next message only changes the offset, so there is nothing to allocate.

> **Answers**
>
> 1. 0. Measured for encode and decode with reused codecs.
> 2. Nowhere. Each getter reads the buffer again.
> 3. An 8-byte header here: block length, template id, schema id, version.
> 4. 74: a 4-byte group header, then 5 times 14.

## Burst 2 · Order, versions and stale bytes

About 9 minutes

> **Quiz first**
>
> 1. A message ends with `account`, then `text`. You read `text()` first. What do you get?
> 2. You can call `price()` twice. Can you call `account()` twice?
> 3. A reader built from schema version 1 gets a version 0 message. What does the getter of the new field return?
> 4. You encode into a reused buffer and skip an optional field. What does the receiver read?

### 6. One cursor

A fixed field is at a known offset. Read it in any order, as often as you like. Measured: that held even after the variable data had been read.

A group or a variable field starts wherever the part before it ended. The codec keeps one cursor for that. Each group and each variable field moves it.

The SBE Java guide states the rule: messages are "read in the sequential order as defined in the schema", and if groups or variable data are not processed in order "the data may become corrupt".

### 7. What going out of order did

Default codecs, no error unless shown:

| You do | You get |
| --- | --- |
| Read `text()`, then `account()` | The two values swapped |
| Read `account()` twice | The second call returns the text |
| Encode text, then account | Swapped on the wire |
| Encode, forget the variable fields | The reader took old bytes as a length of 16705, then threw |
| Read a group field before `next()` | A garbage price |
| Call `entries()` a second time | Count 15 instead of 3 |

`sbeRewind()` puts the cursor back to the start of the message. A third `next()` on a group of two threw `NoSuchElementException`.

> **Gotcha**
>
> **Field access order.** Write and read in schema order: the block, each group to its end, then every variable field. Write a variable field even when it is empty, so its length is on the wire. An empty one costs 2 bytes.

### 8. Checks you can switch on

Generate the codecs with `-Dsbe.generate.precedence.checks=true` and each one carries a state machine. The same mistakes then threw:

```text
IllegalStateException: Illegal field
access order. Cannot access field
"text" in state: V1_BLOCK. ...
```

`checkEncodingIsComplete()` threw when the variable fields were missing.

At run time the checks follow the Agrona bounds checks unless `sbe.enable.precedence.checks` is set. With bounds checks off the errors were gone. With the property set to true they came back.

Cost here, switched on: decode went from about 20 ns to about 50 ns. The SBE page calls it "a significant performance overhead" and expects teams to enable the checks in tests.

### 9. Schema versions

Version 1 of the test schema adds `maxFloor` at the end of the block: 37 bytes, was 33. The SBE versioning page gives the rules: add only at the end of a block, make the field optional, mark it `sinceVersion`.

The header carries the sender's block length and version. A decoder must use those, not its own.

| Reader | Message | Result |
| --- | --- | --- |
| v1, header values | v0 | New field reads as null. Rest right. |
| v0, header values | v1 | Right. Skips the new bytes. |
| v1, own constants | v0 | Threw: took account characters as a length |
| v0, own constants | v1 | Account length 500: the new field's bytes |

`wrapAndApplyHeader` uses the header values. Test the new field against `maxFloorNullValue()`.

> **Gotcha**
>
> **Schema versions.** `wrap(buf, off, ...)` with your own `BLOCK_LENGTH` and `SCHEMA_VERSION` compiles and passes every test. It breaks on the day the other side upgrades.

### 10. Stale bytes

The encoder does not clear the buffer. A second order was encoded over the first without setting `qty` and `maxFloor`. It decoded with qty 100 and maxFloor 500, the first order's values.

Set every field of every message. Set an unused optional field to its null value. An enum byte the schema does not know threw `IllegalArgumentException` on read.

> **Say it out loud**
>
> *Why must an SBE message be read in schema order, and what protects you?*
>
> Model answer: fixed fields have fixed offsets, but groups and variable fields start where the previous part ended, so the codec walks one cursor forward. Out of order it reads the wrong bytes without an error. SBE can generate order checks: on in tests, a cost in production.

> **Answers**
>
> 1. The account. No error.
> 2. No. The second call returned the next field.
> 3. The field's null value, if the reader used the header's version.
> 4. Whatever the last message left in those bytes.

## Burst 3 · FIX text and Strings

About 8 minutes

> **Quiz first**
>
> 1. You parse a 144-byte FIX order with `split` and a `HashMap`. How much garbage?
> 2. What is `(long) (1.15 * 100)` in Java?
> 3. What does `toString()` on an SBE decoder allocate for one small order?
> 4. How do you read `44=101.25` without a `String` or a `double`?

### 11. FIX is text

The test order, 144 bytes, with a bar for SOH:

```text
8=FIX.4.4|9=121|35=D|49=CLIENT1|56=VENUE1|
34=1042|52=20261213-01:02:03.456|11=7|
55=BHP|54=1|38=100|40=2|44=101.25|59=0|
1=ACC-17|58=hello|10=182|
```

The obvious Java makes objects of it: a `String` for the message, an array from `split`, two more Strings and a map entry per field.

### 12. Parse and build in place

One order, after warm-up, rough timings:

| One order | Garbage | Time |
| --- | ---: | ---: |
| Parse: split, HashMap | 3,904 B | 730 to 760 ns |
| Parse in place | 0 | 224 to 235 ns |
| SBE decode, same order | 0 | 11 to 14 ns |
| Build: Strings, format | 2,100 B | 590 to 890 ns |
| Build in place | 0 | 320 to 350 ns |
| SBE encode, same order | 0 | 15 to 18 ns |

In place means one walk over the bytes. Read the tag digits into an `int`. Parse number values into a `long`. For text keep offset and length.

### 13. The small steps

Single steps. The format call is the checksum.

| Step | Garbage | Time |
| --- | ---: | ---: |
| `DateTimeFormatter` | 280 B | 100 ns |
| Time stamp in place | 0 | 18 to 20 ns |
| `String.format` | 580 to 640 B | 170 to 310 ns |
| String, `parseDouble` | 112 B | 24 to 26 ns |
| Price digits to a `long` | 0 | 10 ns |

### 14. A price is a long

```text
(long) (1.15 * 100)   ->  114
(long) (4.35 * 100)   ->  434
0.1 + 0.2             ->  0.30000000000000004
sb.append(12345678.9) ->  1.23456789E7
```

Hold a price as a `long` count of ticks or of 1/10,000ths. From the bytes: add up the digits, then scale to four decimals. `101.25` became 1012500. The last line above is why a `double` is not appended to a FIX message either.

### 15. Strings from a decoder

| Call | Garbage |
| --- | ---: |
| `symbol()` | 72 B |
| `getSymbol(bytes, 0)` | 0 |
| `account()` and `text()` | 144 B |
| `toString()` | 920 B |
| `appendTo(sb)`, reused builder | 0 |

> **Gotcha**
>
> **Converting to String.** Every String getter is garbage per message, and so is `toString()`. A log line with the decoder in it cost 920 bytes. For symbols use ids, as in Session 8.

> **Use case**
>
> **Encoding orders.** One encoder and one buffer per connection, reused. The FIX test wrote the body first, then the header backwards in front of it, so the body length needed no second pass. It kept the date digits and rewrote them once a day.

> **Say it out loud**
>
> *Your FIX parser shows up in the allocation profile. What do you change?*
>
> Model answer: stop making a String per field. Walk the bytes once, read tags and numbers as integers, keep offset and length for text. Prices become longs in fixed point. The parse here went from 3,904 bytes of garbage to none and ran three times faster.

> **Answers**
>
> 1. 3,904 bytes for one order here.
> 2. 114. The double is just under 115.
> 3. 920 bytes. `appendTo` into a reused builder: 0.
> 4. Accumulate the digits into a `long` and scale to a fixed number of decimals.

## Tomorrow: 2 minute recall

*Do this before you start session 20. Answers are on the next page.*

1. What does an SBE decoder object hold?
2. What was in the 8-byte message header?
3. What happened when `text()` was read before `account()`?
4. How does a version 1 reader cope with a version 0 message?
5. What did the String and HashMap parse of a FIX order cost against the in-place one?
6. What is `(long) (1.15 * 100)`, and what do you hold a price in?

## Recall answers

1. A buffer, an offset and a cursor. No field values.
2. Block length, template id, schema id and version.
3. Each call returned the other field's bytes. No error.
4. It takes block length and version from the header. The new field reads as its null value.
5. 3,904 bytes and about 750 ns, against 0 bytes and about 230 ns.
6. 114. A `long` count of ticks or of 1/10,000ths.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 virtual cores. SBE tool and Agrona from the `sbe-all` 1.42.1 jar on Maven Central. That jar bundles Agrona 2.7.2, going by the SBE tool's build file. On JDK 21 this Agrona needs the JVM flag `--add-opens java.base/jdk.internal.misc=ALL-UNNAMED`, or the first buffer throws `IllegalAccessError`. Allocation and timings were rerun on a classpath naming only that jar and matched.

- Schema: made up for this session. Two messages, one group, two variable fields, in version 0 and version 1.
- Layout: the encoded bytes were printed and read.
- Allocation: `getThreadAllocatedBytes` around 1 million calls after warm-up, 200,000 for `toString`. The naive FIX build gave 2,029 to 2,149 bytes, shown as 2,100.
- Access order, versions, stale bytes: each case was run and its output or exception copied. Order checks: a second set of codecs generated with the checks.
- Timings: best and worst of 5 rounds, one thread.
- FIX: a hand-written naive codec and a hand-written in-place codec over an Agrona buffer. The in-place parser read both encoders' output and recomputed the checksum.
- Double results: printed by Java.

**Read in source**: the SBE project's wiki pages Java Users Guide, Safe Flyweight Usage, Message Versioning and Design Principles. The generated Java code itself, for the getter, the version test and the property names.

**Rough, not exact**: every timing. Shared cloud VM, no benchmark harness. Trust the ratios more than the numbers.

> **Not checked**
>
> - Zing or any Azul JVM. Nothing here was run on it. The allocation counts should not depend on the collector, but that was not tested.
> - A real exchange schema. The test schema is small. Real messages have more fields and nested groups.
> - The FIX specification was not read for this session. Tag numbers, body length and checksum rules are from general knowledge. So is the point that a price in exponent form does not belong in a FIX message. The sample order is cut down: a real new order carries more required fields, such as the transaction time in tag 60.
> - Artio, Real Logic's FIX gateway, and other FIX engines. Not run. Only Artio's README was read.
> - A buffer that is too short with bounds checks off. Not tried.
> - The C++ comparison and the market data and order encoding use cases are general knowledge or design advice.
> - The SBE tool guide lists an option named `sbe.generate.access.order.checks`. The Safe Flyweight Usage page and the run here used `sbe.generate.precedence.checks`. The first name was not tried.
> - SBE composite price types with a mantissa and an exponent. Not used: the test schema has a plain `int64` price.

---

# Session 20: Networking

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- How Java reads and writes sockets without garbage, and where the garbage hides.
- Why TCP gives you bytes and not messages, and which settings change latency.
- How market data arrives over UDP multicast, and what Aeron and kernel bypass change.

Numbers are measured on OpenJDK 21 over loopback on a small cloud machine. Aeron and kernel bypass were read about, not run. The last page says which is which.

## Burst 1 · Channels, buffers and bytes

About 7 minutes

> **Quiz first**
>
> 1. You call `write()` twice with 10 bytes each. How many bytes can the peer's first `read()` return?
> 2. A non-blocking `write()` of 8 MB to a peer that is not reading. What comes back?
> 3. You hand a heap `ByteBuffer` to a socket. What extra work does the JDK do?
> 4. A non-blocking `read()` finds nothing. What does it return, and does it allocate?

### 1. The API is a thin layer

Java's NIO classes map closely to the system calls you know from C++.

| Java | What it is |
| --- | --- |
| `SocketChannel` | A TCP socket |
| `DatagramChannel` | A UDP socket |
| `ByteBuffer` | The memory you read into and write from |
| `Selector` | Readiness polling. On this Linux it is epoll |

A new channel is in blocking mode. I checked: `isBlocking()` returns true. A hot thread wants the opposite.

```java
SocketChannel ch = SocketChannel.open(addr);
ch.configureBlocking(false);
ch.setOption(
    StandardSocketOptions.TCP_NODELAY, true);
```

### 2. TCP gives you bytes, not messages

TCP has no message boundaries. One `read()` can return part of a message, or several at once. I measured both on loopback.

| Sent | What read() returned |
| --- | --- |
| Two writes of 10 bytes | One read of 20 |
| A 300 byte message: 8 bytes sent, a read, then 292 sent | 8, then 292 |
| 8 MB in one go | 11 reads, from 68,608 bytes up to the whole 1 MB buffer I offered |

So every TCP protocol needs framing: each message carries its own length (session 19). The read loop keeps leftover bytes for the next call.

```java
ch.read(in);        // 0, a part, or many
in.flip();
while (in.remaining() >= 4) {
  int len = in.getInt(in.position());
  if (len < 0 || len > MAX) fail();
  if (in.remaining() < 4 + len) break;
  handle(in, in.position() + 4, len);
  in.position(in.position() + 4 + len);
}
in.compact();       // keep the tail
```

Check the length before you trust it. A huge one stalls this loop for ever. A return of -1 from the read means the peer closed the connection.

### 3. Writes can be partial too

A non-blocking `write()` writes what fits in the kernel's send buffer and returns the count. I sent 8 MB to a peer that was not reading. The first call returned 3,932,160. The next five returned 0.

> **Gotcha: the ignored return value**
>
> Code that ignores the return of `write()` works in every test, because small messages fit. On a busy day the buffer fills, half a message goes out, and the next message lands in the middle of it. The exchange then sees garbage and drops the session.
>
> Keep the unsent tail and finish it before the next message. If the tail keeps growing, the peer is too slow: disconnect or stop quoting, as your risk rules say.

### 4. Direct and heap buffers

The kernel needs memory that the collector will not move. A direct buffer is that already. For a heap buffer, the JDK copies your bytes into a temporary direct buffer first. It keeps those in a small per-thread cache.

What I measured for a 256 byte write:

| Buffer | Bytes allocated per write |
| --- | ---: |
| Reused direct buffer | 0 |
| Reused heap buffer | 0 |
| `ByteBuffer.wrap(bytes)` each time | 56 |

So the heap buffer costs one extra copy, not garbage. For 256 bytes I could not see the copy in the timing: the system call dominates. The real garbage is a new buffer or wrapper per message.

> **Use case: an exchange gateway**
>
> One TCP session to the exchange. One long-lived direct buffer for sending and one for receiving. The codec from session 19 encodes straight into the send buffer, so an order goes from your fields to the socket with no intermediate object.

> **Say it out loud**
>
> *Why can you not treat one read() as one message?*
>
> Model answer: TCP is a byte stream. The kernel hands over whatever has arrived, which may be half a message or three. I keep a receive buffer, decode only complete frames using the length field, and keep the tail for the next read.

> **Answers**
>
> 1. Up to 20. I got exactly 20: the two writes arrived as one read.
> 2. The number of bytes that fitted, here 3,932,160. After that, 0.
> 3. It copies the bytes into a temporary direct buffer, taken from a per-thread cache.
> 4. It returns 0 and allocates nothing. But it is still a system call, about 170 ns here.

## Burst 2 · Latency settings and the selector

About 8 minutes

> **Quiz first**
>
> 1. What is `TCP_NODELAY` on a new `SocketChannel`?
> 2. A header and a body go out as two small writes with the default setting. What round trip did I measure on loopback?
> 3. How many bytes does the classic selector loop allocate per ready connection?
> 4. How can you poll three sockets with no selector at all?

### 5. Nagle and TCP_NODELAY

`TCP_NODELAY` is off by default. I checked on a new channel. With it off, the kernel may hold a small write back until earlier data has been acknowledged. This is Nagle's algorithm.

I measured a 64 byte request and an 8 byte reply over loopback, 200 round trips, three runs. Times are in microseconds (us).

| Setting, and how the request was written | Median round trip |
| --- | ---: |
| Default, header and body as two writes | 44,000 us |
| Default, one write | 4 to 31 us |
| `TCP_NODELAY`, two writes | 27 to 32 us |
| `TCP_NODELAY`, one write | 25 to 30 us |

That is 44 ms, more than a thousand times slower. The second write waited for an acknowledgement of the first. The receiving kernel delays an acknowledgement for a while, hoping to send it with a reply. No reply came, because the server had only half a message.

Two fixes, and you want both: set `TCP_NODELAY`, and send each message with one `write()`.

### 6. The selector and its garbage

A `Selector` tells you which of many channels are ready. The classic loop looks harmless.

```java
sel.selectNow();
Iterator<SelectionKey> it =
    sel.selectedKeys().iterator();
while (it.hasNext()) {
  SelectionKey k = it.next();
  it.remove();
  onReadable(k);
}
```

I ran it with 8 connections, all ready on every pass.

| Loop style | Bytes per ready key |
| --- | ---: |
| Iterator and `remove()` | 36 |
| For-each, then `clear()` | 32 |
| `selectNow(Consumer)` | 0 |
| No selector, `read()` on each channel | 0 |

> **Gotcha: garbage from the selector**
>
> The JDK keeps the ready keys in a `HashSet`. Each ready key is added to it on every pass, so each costs one 32 byte map node, the same node as in session 1. The iterator adds the rest.
>
> A feed handler that sees 100,000 ready events a second makes about 3 MB of garbage a second from this loop alone.
>
> The fix has been in the JDK since version 11: `selectNow(Consumer)`. Pass a handler you created once. The keys never go through the set.

```java
// created once
Consumer<SelectionKey> onKey =
    this::onReadable;

// every pass: 0 bytes
sel.selectNow(onKey);
```

### 7. Busy polling

With a handful of sockets you can skip the selector. Put each channel in non-blocking mode and call `read()` on each in a loop. It returns 0 when there is nothing.

Each empty `read()` is still a system call. I measured about 170 ns. One `selectNow()` over 8 idle channels cost about 180 ns in total. So on idle sockets the selector was ahead from two sockets up. With data waiting, the selector costs its own call plus a read for each ready socket. I did not time that case.

Aeron's media driver draws the line higher in its source: it polls each transport directly up to a default threshold of 5, and switches to `selectNow(Consumer)` above that.

A busy-polling thread uses a whole core. Session 18 covers pinning it.

### 8. Nothing may block the hot thread

In blocking mode a `read()` waits for data and a `write()` waits for buffer space. Either parks your thread for as long as the other side likes.

- Hot thread: non-blocking calls only, and check every return value.
- Connecting, reconnecting and name lookups: on another thread.
- Hand work between the two with a ring buffer (session 17).

> **Use case: the gateway loop**
>
> One pinned thread runs a loop with three steps. Drain the ring buffer of outgoing orders and write them. Read the socket and decode execution reports. Check timers such as heartbeats. No step waits. If there is nothing to do, it goes round again.

> **Say it out loud**
>
> *Why did two small writes cost 44 ms, and what are the two fixes?*
>
> Model answer: With Nagle on, the second small write is held until the first is acknowledged, and the receiving kernel delays that acknowledgement because it has no reply to send it with. Set TCP_NODELAY so nothing is held back, and send each message in one write so it does not depend on the setting.

> **Answers**
>
> 1. Off. Nagle's algorithm is active until you turn it off.
> 2. About 44 ms, against about 30 microseconds for every other combination.
> 3. 32 to 36 bytes, because ready keys go into a `HashSet`.
> 4. Make them non-blocking and call `read()` on each in a loop.

## Burst 3 · UDP, multicast, Aeron and kernel bypass

About 8 minutes

> **Quiz first**
>
> 1. A UDP receiver's buffer is full. What does the sender see?
> 2. I asked for a 64 MB receive buffer. How much did the kernel give?
> 3. `receive()` allocates nothing with one sender. When does it start?
> 4. What does kernel bypass remove from the path?

### 9. UDP from Java

A `DatagramChannel` sends and receives whole datagrams. One receive is one datagram, if your buffer is big enough: 100 bytes read into a 16 byte buffer gave 16, and the rest was gone. Feeds pack several messages into a datagram, so you still walk lengths inside it. What is lost stays lost.

`receive(buf)` returns the sender's address, which is an object. I measured what that costs, in bytes per call.

| Call | Bytes |
| --- | ---: |
| `receive(buf)`, one sender | 0 |
| `receive(buf)`, two senders taking turns | 120 |
| `read(buf)` on a connected channel | 0 |
| `send(buf, addr)` or `write(buf)` | 0 |

The JDK caches the address object of the last sender. When the sender changes, it builds a new one. Give each source its own channel and the cache always hits.

### 10. Drops are silent

Java reported a default receive buffer of 106,496 bytes, half the host's own figure of 212,992: the kernel counts its bookkeeping in it. I sent 20,000 datagrams of 1,000 bytes to a socket that nobody was reading, then read it.

|  | Datagrams |
| --- | ---: |
| Sent | 20,000 |
| Received | 92 |
| Lost, with no error to either program | 19,908 |

The kernel counts them: UDP `RcvbufErrors` in `/proc/net/snmp` rose by 19,908.

> **Gotcha: the buffer you asked for**
>
> I set `SO_RCVBUF` to 64 MB and read it back: 4,194,304. The kernel silently capped it at the host's `rmem_max`. Read the option back, and have the limit raised.
>
> A bigger buffer only buys time. If the reading thread stalls (sessions 11 and 12), the buffer fills and packets are gone. You find out from a gap in the sequence numbers, not from an exception.

### 11. Multicast

Exchanges publish market data to a multicast group. You bind to the port and join the group on a named network interface.

```java
DatagramChannel ch = DatagramChannel
    .open(StandardProtocolFamily.INET)
    .setOption(SO_REUSEADDR, true)
    .bind(new InetSocketAddress(port));
ch.configureBlocking(false);
ch.join(group, networkInterface);
```

I ran this with group 239.1.2.3. Two receivers bound to the same port both got the one datagram I sent.

> **Use case: a market-data feed handler**
>
> The exchange sends every packet twice, on an A group and a B group. The handler joins both, each on its own channel. It processes the first copy of each sequence number and drops the second. A gap on both feeds means real loss, and the handler asks for a retransmission or a snapshot.
>
> It busy-polls both channels, decodes in place and publishes to a ring buffer.

### 12. Aeron

Aeron describes itself as efficient reliable UDP unicast, UDP multicast and IPC message transport. From its documentation:

- A **media driver** does the network work. It runs inside your process or as its own process.
- Your code talks to the driver through memory-mapped buffers, not through sockets.
- The driver has a sender, a receiver and a conductor. The conductor detects loss and sends negative acknowledgements, so the stream is repaired.
- A channel is a text address such as `aeron:udp?endpoint=host:port`.

So Aeron gives you reliable streams over UDP, with one API inside a machine and between machines. Sessions 21 and 22 use its Archive and Cluster.

### 13. Kernel bypass

In the normal path every packet crosses the kernel: an interrupt, the kernel's network stack, then a copy to your buffer on a system call. Kernel bypass moves the network stack into your process so the card's data is read from user space.

OpenOnload is a well-known example. Its documentation says it is a user-level network stack that intercepts the socket calls of an unmodified program, started by putting `onload` in front of the command line.

A JVM makes ordinary socket calls, so by that description the Java code does not change. Your part stays the same: non-blocking calls, direct buffers, no garbage, a pinned polling thread.

Aeron's own documentation lists kernel bypass as a feature of its commercial edition.

> **Say it out loud**
>
> *How does a feed handler lose packets with no error, and how do you know it happened?*
>
> Model answer: UDP has no flow control. If my thread stops reading, the socket buffer fills and the kernel drops what follows. No error reaches my code. I see it as a gap in the exchange's sequence numbers, or in the kernel's drop counter, so I size the buffer, keep the reading thread free of stalls, and take both the A and B feeds.

> **Answers**
>
> 1. Nothing. The send succeeds and the datagram is dropped at the receiver.
> 2. 4,194,304 bytes, the host's limit.
> 3. When the sender's address changes between calls. Then it is 120 bytes a call.
> 4. The kernel's network stack and the system call for each read and write.

## Tomorrow: 2 minute recall

*Do this before you start session 21. Answers are on the next page.*

1. Why does a TCP reader need framing?
2. What must you do with the return value of a non-blocking `write()`?
3. Name the two fixes for the 44 ms round trip.
4. Why does the classic selector loop make garbage, and what replaces it?
5. How do you find out that UDP packets were dropped?
6. What does Aeron's media driver do?

## Recall answers

1. TCP is a byte stream. One read can hold part of a message or several.
2. Keep the unsent tail and send it before anything else. It can be less than you asked, or 0.
3. Set `TCP_NODELAY`, and write each message with one call.
4. Ready keys are added to a `HashSet`, 32 bytes each. Use `selectNow(Consumer)`.
5. From a gap in the sequence numbers. No error reaches the program. The kernel's UDP drop counter also rises.
6. It owns the sockets, sends and receives, and repairs loss. Your code talks to it through memory-mapped buffers.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores, all over loopback.

- Socket defaults, partial reads and writes, drops, the capped buffer, the multicast join, and the round trips (three runs of 200).
- Bytes per call: the JVM's per-thread allocation counter, warm, and with the compiler off.
- Rerun after review: drops against the kernel's UDP counters, a short receive buffer, idle polling costs.

**Read in source**: the OpenJDK 21 socket, selector and datagram classes. The transport pollers in Aeron and Agrona. Aeron's README and wiki. The OpenOnload README.

**Rough, not exact**: every timing. Loopback has no network card and no second host. Trust the 44 ms and the allocation counts.

> **Not checked**
>
> - **Aeron and OpenOnload.** Not run. Cards 12 and 13 repeat their own documents. Aeron's design page says it is out of date. That Java needs no change under OpenOnload is my reading, not a test.
> - **Zing.** Not run. Allocation that the compiler removes can differ there.
> - General knowledge, not tested: the cause of the 44 ms, the kernel's doubled buffer figure, the kernel path in card 13, the A and B feeds.
> - A real network card, `TCP_QUICKACK`, kernel busy polling, polling with data waiting.

---

# Session 21: Journals and memory-mapped files

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- What an append-only journal is, and the two ways Java writes one.
- What a mapped write really costs: the copy, the page fault and the force.
- How a journal fails when the disk fills, and how replay brings a system back.

Numbers are measured on OpenJDK 21 on a cloud virtual disk, so read every timing as rough. Chronicle Queue and Aeron Archive were read about, not run. The last page says which is which.

## Burst 1 · The journal and two ways to write it

About 7 minutes

> **Quiz first**
>
> 1. Appending a 128 byte message with `FileChannel.write()`, or with a put into a mapped buffer. Which is cheaper, and by how much?
> 2. Does either one allocate?
> 3. A mapped put has returned and the process is killed. Is the message lost?
> 4. What is the largest region one `map()` call can map?

### 1. What a journal is

A journal is a file you only append to. Each message is written once, with its length in front, and never changed.

```text
| len | message 1 | len | message 2 | ...
^                                   ^
offset 0                      append here
```

A message's offset is its identity. Reading the file from the start gives back every message in the order it was written.

> **Use case: record every inbound message**
>
> The system writes each inbound message to the journal as it is sequenced. That one file then serves three jobs. Recovery: restart and replay. Audit: what did we receive, in what order. Testing: feed yesterday's journal to today's build (session 22).

### 2. Two ways to append

`FileChannel.write()` is a system call for each message. The kernel copies your bytes into its page cache.

A `MappedByteBuffer` is the same page cache mapped into your process. A put is a memory copy with no system call. In C++ terms: `write()` against `mmap()` plus `memcpy()`.

I appended 1,000,000 messages of 128 bytes each way.

| How | ns per message | Bytes allocated |
| --- | ---: | ---: |
| `write()`, direct buffer | 370 to 400 | 0 |
| `write()`, heap buffer | 385 to 420 | 0 |
| Mapped put, new file | 25 to 29 | 0 |
| Mapped put, pages already present | 12 to 13 | 0 |

Neither allocates. The mapped put is 15 to 30 times cheaper, because it skips the system call. The gap between the last two rows is the subject of burst 2.

### 3. Where the data is after a put

After either kind of write returns, the message is in the kernel's page cache. It is not yet on the disk. The kernel writes it out later, in the background.

| Event | Message survives? |
| --- | --- |
| Your process dies | Yes. I checked. |
| The kernel crashes or power is lost | Only if forced, and the device honours the flush |

The check: one JVM wrote 1,000 messages through a mapping and halted at once with no force. A new JVM found all 1,000.

So a crash of the JVM does not lose what was already written. That holds for both kinds of write.

The kernel here writes unforced pages back once they are 30 seconds old, but nothing promises that. A new segment file also needs its directory forced. The Linux `fsync` manual says a force of the file does not cover its directory entry.

### 4. Mapping, segments and limits

```java
FileChannel ch = FileChannel.open(path,
    CREATE, READ, WRITE);
MappedByteBuffer seg = ch.map(
    MapMode.READ_WRITE, offset, SEGMENT);
seg.put(pos + 4, bytes, 0, len);
seg.putInt(pos, len);   // length last
```

The length goes in last. A zero length means nothing is here yet, so replay never reads half a message.

What I found on JDK 21:

- One buffer can map at most 2 GB minus one byte. Asking for 2 GB threw `IllegalArgumentException`.
- Mapping past the end of the file grew the file.
- The mapping kept working after the channel was closed.
- One `map()` of a 64 MB piece of an existing file took about 6 microseconds at the median, 9 ms at worst, and allocated about 2.6 KB. Mapping a new 128 MB file, which also grows it, took 118 microseconds once and 9.9 ms once.

So a journal is a chain of fixed-size segments. Map the next segment ahead of time, on another thread, and the hot thread only switches a reference.

There is no public unmap. The Javadoc says a mapping lasts until its buffer is garbage collected. The newer memory-segment API unmaps when you close its arena. It is a preview in the JDK 21 source and a full feature in the JDK 22 source.

> **Say it out loud**
>
> *Why is a mapped append so much cheaper than a channel write, and what do the two have in common?*
>
> Model answer: The channel write is a system call that copies into the page cache. The mapped put writes into the page cache directly, so it is just a memory copy. In both cases the data is in kernel memory, safe from a process crash, and not on disk until the kernel writes it or I force it.

> **Answers**
>
> 1. The mapped put: about 12 to 29 ns against about 400 ns.
> 2. No. Both measured 0 bytes per message.
> 3. No. It is in the page cache, and a new process read it back.
> 4. 2 GB minus one byte, so journals are split into segments.

## Burst 2 · Durability and stalls

About 8 minutes

> **Quiz first**
>
> 1. What did a `force()` after every message cost on this disk?
> 2. Name two ways to get durability without paying that on every message.
> 3. A put into a new mapped file is a memory copy. Why did 1 in 1,000 take 20 microseconds?
> 4. What is pre-touching?

### 5. Force is the expensive part

`FileChannel.force()` and `MappedByteBuffer.force()` ask the kernel to put the data on the device. It does the job of `fsync()` in C.

2,000 messages of 128 bytes, each timed. Microseconds:

| What | Median | 99% |
| --- | ---: | ---: |
| Write, then `force(false)` | 63 | 101 |
| Write, then `force(true)` | 58 | 100 |
| `force(false)`, file written in advance | 30 | 65 |
| Mapped put, then force of that range | 32 | 78 |
| 100 writes, then one force: per message | 1.4 |  |

A force per message costs tens of microseconds here, a hundred times the write itself. Forcing a whole 128 MB of changed pages took 35 ms.

This was a cloud virtual disk. It may not have waited for stable storage. Expect a real device to be slower unless it has power loss protection. Measure yours.

### 6. Durability without a force per message

- **Batch.** Force once per batch and release the replies after it. 100 messages per force cost 1.4 microseconds each above.
- **Replicate.** Send each message to other machines and count it safe when enough of them have it. Aeron Cluster's documentation describes this: services consume the log once a majority of members have recorded it.
- **Force behind.** A second thread forces a little behind the writer. You accept losing the last moments on a power failure.

Aeron Archive makes the choice a setting. Level 0 leaves writes to the page cache, level 1 forces the data, level 2 forces data and file metadata.

Worth asking about your platform: when a message is called sequenced, what has happened to it on disk and on how many machines?

### 7. Page faults

A mapping starts with no physical memory behind it. The first touch of a page traps into the kernel, which finds or creates the page and then lets your write continue. Your thread waits meanwhile.

I timed 1,000,000 puts of 128 bytes into a mapped file. In the table, us means microseconds.

| File | 99.9% | Over 10 us |
| --- | ---: | ---: |
| New file, first touch | 21 us | 1,028 |
| Same mapping, second pass | 118 ns | 33 |
| New file, pre-touched | 49 ns | 38 |

The median was about 30 ns in every row. Most of that is the clock call around each put: card 2 measured 12 ns without it. The damage is in the tail: on a new file about 1 put in 1,000 took over 10 microseconds, and the worst took 75. The 30 to 40 in the other rows is the background noise of this machine.

In a rerun the thread's fault counter read 1,024 for the first pass: one fault per 125 KB, not per 4 KB page. This kernel (6.18, ext4) maps a run of pages on each fault. Yours may differ.

> **Gotcha: the stall inside a memory copy**
>
> Nothing in the Java code shows this stall. There is no system call, no allocation and no lock. A put just takes 20 microseconds instead of 30 ns, about once per 125 KB of journal here.
>
> It gets worse when the page has to come from the disk, which I did not measure.

### 8. Pre-touching

Take the faults early, on another thread. Before a new segment is used, a helper writes a zero into every page of it. Here that took 24 ms for 128 MB. Straight after, 1,000,000 puts took 3 page faults.

```java
// helper thread, new empty segment only:
// this overwrites whatever is there
for (int p = 0; p < SEGMENT; p += 4096) {
  seg.put(p, (byte) 0);
}
```

> **Gotcha: pre-touching wears off**
>
> Once the kernel has written a page to disk, the next put to it faults again. After a force I counted 31,254 faults in one pass: one per 4 KB page, about 0.8 microseconds each. After 50 idle seconds with no force: the same in one run, 2,052 in another. So pre-touch shortly before the writer arrives, not minutes ahead.

> **Gotcha: mapping an existing file again**
>
> I mapped a file that was fully in the page cache and wrote to it. `isLoaded()` said true, yet about 1,000 of the 1,000,000 puts took over a microsecond, with or without `load()` first. After a restart, expect the first pass over each segment to be slower.

> **Say it out loud**
>
> *Your journal write is a memory copy. Name two ways it can still stall.*
>
> Model answer: A page fault on the first touch of a page, which cost about 20 microseconds here and happens on every new segment unless I pre-touch it shortly before use. And a force, if I call it on the hot thread: tens of microseconds here, likely more on a real device.

> **Answers**
>
> 1. About 30 to 60 microseconds at the median, 65 to 100 at the 99th percentile.
> 2. Force once per batch, or replicate to other machines and treat a majority as safe.
> 3. A page fault. Here one fault mapped about 125 KB, so about 1 put in 1,000 paid.
> 4. Writing to every page of a new segment on another thread, shortly before it is used.

## Burst 3 · A full disk, and replay

About 8 minutes

> **Quiz first**
>
> 1. `setLength()` to 512 MB on a new file. How much disk does it use?
> 2. The disk fills during a `FileChannel.write()`. What does Java do?
> 3. The disk fills during a mapped put. What does Java do?
> 4. How many messages a second did replay from the page cache reach?

### 9. Sparse files

Setting a file's length does not reserve disk. I set a new file to 512 MB. Its length read 536,870,912 bytes and it used 4 KB of disk. The blocks are only allocated when pages are written.

So a mapped segment that looks ready may have no disk space behind it. The file system finds out in the middle of your put.

### 10. When the disk fills

I made a 4 MB file system and wrote until it was full, both ways. The mapped file had been set to 8 MB first, which succeeded.

| Write path | At 4,194,304 bytes |
| --- | --- |
| Channel write | `IOException`: No space left on device |
| Mapped put | `InternalError`: a fault occurred in an unsafe memory access operation |

> **Gotcha: a full disk**
>
> The channel fails the way you expect. The mapping does not: a put has no return value and declares no exception, and it threw an `Error` from inside business code. Truncating a file under a live mapping gave the same error.
>
> Chronicle Queue's documentation is blunter: the JVM can crash when a new mapped file is allocated on a nearly full disk. It runs a background disk-space monitor for that reason.

What to do about it:

- Pre-touch with real writes. In my test the error came at the first touch of a page with no space behind it. So a pre-touching helper takes the failure, early, and the hot thread does not.
- Watch free space and alert long before zero.
- Never let a clean-up script truncate or replace a journal that is in use.

### 11. Replay

Replay reads the journal from an offset and hands each message to the same code that handled it live. I read 1,000,000 messages of 128 bytes back, taking the length and one field from each.

| How | ns per message | Million per second |
| --- | ---: | ---: |
| Mapped buffer | 26 to 30 | 33 to 37 |
| `read()` into a 64 KB buffer | 19 to 24 | 40 to 50 |

Both allocated nothing. The file was in the page cache, so this is the best case. It shows the journal is not the limit: replay speed is set by your own logic, and by the disk when the file is not cached.

A long journal still takes time to replay through real logic. So systems also save a snapshot of their state now and then. Aeron Cluster describes recovery this way: load the most recent snapshot, then replay the log from that point.

### 12. Chronicle Queue and Aeron Archive

Two libraries you will meet that do this for you. From their documentation:

**Chronicle Queue** is a broker-less, off-heap library for persisted messaging. All data lives in memory-mapped files. Writers are appenders and readers are tailers. It rolls to a new file on a roll cycle, such as daily. It does not support network file systems.

**Aeron Archive** records an Aeron stream to disk and replays it from any position. It can replay a recording and then merge into the live stream. Aeron Cluster uses it to store the log and the snapshots.

Both follow this session's design: an append-only log in segments, written through the page cache, with replay as the way back.

> **Say it out loud**
>
> *Why is a mapped journal dangerous when the disk fills, and how do you move that failure off the hot thread?*
>
> Model answer: Setting the length does not reserve blocks, so the file system can run out in the middle of a put. A put cannot return an error, so the JVM throws an InternalError or dies. I pre-touch each segment with real writes on a helper thread, so the failure happens there and early, and I alert on free space.

> **Answers**
>
> 1. Almost none. It was 4 KB here. The file is sparse.
> 2. It throws an `IOException` saying no space is left.
> 3. It throws an `InternalError` from the put, or by Chronicle's account the JVM can crash.
> 4. 33 to 50 million of these small reads a second, with no allocation.

## Tomorrow: 2 minute recall

*Do this before you start session 22. Answers are on the next page.*

1. Where is a message after a mapped put returns?
2. Why are journals split into segments?
3. Roughly what did a force per message cost, and what brought it down to 1.4 microseconds?
4. What causes a 20 microsecond stall in a put, and what prevents it?
5. What happens on a mapped put when the disk is full?
6. What does recovery do with a snapshot and a journal?

## Recall answers

1. In the kernel's page cache. Safe from a process crash. Safe from power loss only once it is forced, and only if the device honours the flush.
2. One buffer maps at most 2 GB, and a fixed size lets you map and pre-touch the next one ahead.
3. 30 to 60 microseconds. Forcing once per 100 messages.
4. A page fault on first touch. Pre-touching the segment on another thread, shortly before use. The faults return once the kernel has written the pages back.
5. An `InternalError` is thrown from the put, or the JVM crashes.
6. Loads the latest snapshot, then replays the journal from that point.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, 4 cores, ext4 on a cloud virtual disk.

- Append, force, page-fault and replay timings: one run each, two or three rounds inside it.
- Bytes allocated: the JVM's per-thread allocation counter.
- Mapping limits, the sparse file, the halted writer, truncation. The full disk was a 4 MB in-memory file system.
- Rerun after review: page faults counted per pass, and a force of a directory, which worked.

**Read in source**: the OpenJDK `MappedByteBuffer` and `FileChannel` Javadoc in JDK 21 and 22. The Chronicle Queue README. The Aeron Archive and Cluster READMEs and the Archive wiki page. The Linux fsync manual page.

**Rough, not exact**: every timing, above all for force.

> **Not checked**
>
> - **Chronicle Queue and Aeron Archive.** Not run. Card 12 and the notes in cards 6, 10 and 11 repeat their documents.
> - **Zing.** Not run. These are kernel and library effects, so I expect the same.
> - General knowledge, not tested: power loss, a kernel crash, a page read from disk, how the kernel serves a page fault, why a written page faults again.
> - Whether this virtual disk waits for stable storage on a force. Fault counts on other kernels.

---

# Session 22: Deterministic logic on a sequencer

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- Why logic on a sequencer must give the same result on every run and every node.
- Where Java quietly differs between runs: hash order, time, random, threads, numbers, locale.
- How to write the logic so replay is exact, and how to test that it is.

You know the architecture, so it gets one card. The rest is Java. Every difference shown was produced by running code on OpenJDK 21. The last page says what was not checked.

## Burst 1 · The rule, and the first leak: iteration order

About 8 minutes

> **Quiz first**
>
> 1. Two nodes apply the same log. What else must be true for them to end in the same state?
> 2. Does a `HashMap` keyed by an enum iterate in the same order on every run?
> 3. A map restored from a snapshot equals the live map. Does it iterate in the same order?
> 4. Does `Set.of("A", "B", "C")` iterate the same way on every run?

### 1. The rule

A sequencer puts every input into one total order, the log. Each node applies the log to its state, one message at a time, on one thread.

```text
(state, message) -> (new state, outputs)
```

If that step is a pure function, then the same snapshot plus the same log gives the same state and the same outputs. On the leader, on a follower, after a restart, and in a test next month.

So the rule is short. **A decision may depend only on the state and the message.** Anything else that reaches a decision is a leak. Java has several, and most are silent.

### 2. Leak: identity hash codes

An enum's `hashCode()` is its identity hash, a number the JVM picks at run time. The same holds for any class that does not define `hashCode()`.

I filled a `HashMap<Venue, ...>` with six venues, twice. The second run made one extra `hashCode()` call at start-up.

| Run | Iteration order |
| --- | --- |
| A | BATS, EDGX, NYSE, NASDAQ, ARCA, IEX |
| B | ARCA, EDGX, IEX, NYSE, NASDAQ, BATS |
| `EnumMap`, both | NYSE, NASDAQ, ARCA, BATS, IEX, EDGX |

Two identical runs gave the same order. So this hides in testing and shows up when the start-up path differs: a new build, another config, a replay tool.

| Hash code of | Same in every run? |
| --- | --- |
| `String`, `Long`, `Integer` | Yes |
| A record of primitives | Yes, in my runs |
| An enum constant | Not guaranteed |
| A record with an enum field | Not guaranteed |
| An object with no `hashCode()` | Not guaranteed |

Not guaranteed means: the same in identical runs here, different once start-up changed. Even `toString()` on a plain object leaks: it prints the identity hash.

### 3. Leak: same content, different order

Stable hash codes are not enough. The order of a `HashMap` also depends on its capacity and on the order of insertion.

| Integer-keyed map, how it was built | Iterates as |
| --- | --- |
| Put 1, 17, 33 | 1, 17, 33 |
| Put 33, 17, 1 | 33, 17, 1 |
| Live: grew to 200 entries, shrank to three | 2, 17, 33 |
| Restored: the same three, put fresh | 17, 33, 2 |
| `new HashMap<>(live)` of the live map | 17, 33, 2 |
| `TreeMap`, live or restored | 2, 17, 33 |

In each pair `equals()` said true. The copy in the fifth row iterates differently from the map it was copied from.

> **Gotcha: hash iteration order**
>
> A follower recovers from a snapshot. Its open-order map equals the leader's, but was built fresh, so it iterates differently. A cancel-all then emits its cancels in a different order, and the nodes have diverged.
>
> Whenever iteration order reaches an output or a later decision, use a structure with a defined order: an array, a `LinkedHashMap`, a `TreeMap`, an `EnumMap`, or sort first.

### 4. Leak: Set.of and Map.of

The immutable collections go further: their order is randomised on purpose. The JDK source seeds a salt from the clock at start-up, and its comment says this is so that iteration order varies between runs.

I printed `Set.of(...)` of the same five symbols in six separate JVM runs and got five different orders. `List.of(...)` kept its order every time.

Never iterate `Set.of` or `Map.of` in logic.

> **Say it out loud**
>
> *A follower restored from a snapshot holds the same orders as the leader. Why might its cancel-all send a different sequence?*
>
> Model answer: HashMap order depends on capacity and insertion history, not just content. The leader's map grew and shrank through the day. The follower's was rebuilt from the snapshot. Equal maps, different iteration order. I iterate an ordered structure instead, or sort before acting.

> **Answers**
>
> 1. The logic must be a pure function of state and message. Nothing else may reach a decision.
> 2. Not reliably. Enum hash codes are identity hashes. One extra call at start-up changed the order.
> 3. Not necessarily. Mine gave 2, 17, 33 live and 17, 33, 2 restored.
> 4. No. Six runs gave five orders. The JDK salts it at start-up.

## Burst 2 · Time, timers, random and threads

About 7 minutes

> **Quiz first**
>
> 1. Logic calls `System.currentTimeMillis()` to expire an order. What happens on replay?
> 2. Where must a timer live in a sequenced system?
> 3. `new Random()` or `new Random(42)`: which may logic use?
> 4. Two threads append to one list. Is the order the same on every run?

### 5. Leak: the machine's clock

I wrote a tiny piece of logic where each order lives 2 ms and each message checks whether the last order has expired. I fed it the same 40 messages four ways. The result is a hash of those decisions.

| Clock used by the logic | Live pace | Replay |
| --- | ---: | ---: |
| Local clock, `nanoTime()` | 918c... | f12b... |
| Timestamp from the log | 839f... | 839f... |

With the local clock, replay at full speed disagrees with the live run: no order has time to expire. With the log's timestamp, live and replay agree. Three runs gave the same picture. The wall clock is a local clock too.

> **Gotcha: the machine's clock in business logic**
>
> Time is an input, so it must come from the log. The sequencer stamps each message and the logic uses that stamp as now. Aeron Cluster's API shows the shape: the message callback receives a timestamp, and the cluster offers its own `time()`.
>
> Watch for the quiet ones: `Instant.now()`, `LocalDate.now()`, `new Date()`. Reading the clock for a latency metric is fine, as long as the value never reaches a decision.

### 6. Leak: timers

A timer that fires from its own thread arrives between two messages. Which two depends on the machine and the moment. On replay it fires somewhere else, or never.

> **Gotcha: timers**
>
> A timer must be an event in the log. The logic asks for one with a deadline in log time. The sequencer writes a timer event into the log when it is due. Every node then sees it at the same position.
>
> Aeron Cluster has exactly this pair: `scheduleTimer(id, deadline)` to ask, and an `onTimerEvent` callback that carries a timestamp. Its documentation calls them reliable distributed timers.

### 7. Leak: random numbers and ids

Two JVM runs of the same code:

| Call | Same in both runs? |
| --- | --- |
| `new Random(42).nextInt()` | Yes |
| `shuffle` with `new Random(42)` | Yes |
| `new Random().nextInt()` | No |
| `ThreadLocalRandom` | No |
| `Math.random()` | No |
| `UUID.randomUUID()` | No |
| `Collections.shuffle(list)` | No |

The source shows why: `new Random()` seeds itself from `System.nanoTime()`.

Make ids from a counter that lives in the state and in the snapshot. If logic needs randomness, the generator's state must be in the snapshot too. `Random` has no method to read its state back, so use a generator whose state is one `long` you own.

### 8. Leak: threads, and config

Two threads each appended 100,000 ids to one shared list. Five runs gave five different orders. One thread gave the same order every time. A parallel stream's `findAny()` on one unchanged set returned two different elements across six calls.

So logic runs on one thread, in log order. Other threads may do I/O, but their results come back as messages through the log.

> **Gotcha: config read mid-stream**
>
> A limit read from a file, a system property or a reference-data cache is an input that is not in the log. The live node saw the old value for the first thousand messages and the new one after. Replay sees the new value from the start.
>
> Make a config change a message in the log, or load config only at a defined log position and store it in the snapshot.

> **Say it out loud**
>
> *Why must a timer go through the log?*
>
> Model answer: A timer firing from a clock thread lands between two messages, and which two differs by node and by run. If the sequencer writes the expiry into the log as an event, every node and every replay sees it at the same position with the same timestamp.

> **Answers**
>
> 1. Replay runs at a different time and speed, so different orders expire and the state diverges.
> 2. In the log, as an event the sequencer writes when the deadline passes.
> 3. A seeded one, and its state must be in the snapshot. A generator whose state is one `long` you own makes that easy.
> 4. No. Five runs gave five orders.

## Burst 3 · Numbers, text, and proving it

About 8 minutes

> **Quiz first**
>
> 1. In `double`, is 0.1 + 0.2 + 0.3 equal to 0.3 + 0.2 + 0.1?
> 2. Does `Math.sin(x)` promise the same bits on every JVM and CPU?
> 3. When is `"LIMIT".equals("limit".toUpperCase())` false?
> 4. How do you test that logic is deterministic?

### 9. Leak: floating-point order

| Expression | Result |
| --- | ---: |
| `0.1 + 0.2 + 0.3` | 0.6000000000000001 |
| `0.3 + 0.2 + 0.1` | 0.6 |
| 1,000 notionals, forwards | 1.2526963799E8 |
| The same, backwards | 1.2526963799000011E8 |

Each addition rounds, so the order of a sum changes its last digits. Combine that with card 3: sum the values of a hash map and two nodes can disagree on a total. Then a risk check passes on one and fails on the other.

Keep prices and quantities as `long` ticks and lots. Integer sums do not depend on order.

### 10. Leak: Math functions

Plain arithmetic is safe across machines: since Java 17 every floating-point expression is evaluated strictly. The Java 21 compiler says so, in a warning that `strictfp` is no longer needed.

Library functions are different. The `Math` Javadoc says its methods are not defined to return bit-for-bit the same results, only to be within a small error. `StrictMath` is defined exactly.

On this x86-64 JVM, over 1,000,000 inputs:

| Function | Inputs where Math and StrictMath differed |
| --- | --- |
| `sin` | 33,667 (3.4%) |
| `log` | 33,209 (3.3%) |
| `exp`, `pow` | about 95,000 each (over 9%) |
| `sqrt`, `cbrt` | 0 |

Interpreter and compiled code agreed here. The risk is between CPU types or JVM versions, which I could not test. If logic needs these functions, call `StrictMath`. In `Math` only `sqrt` is promised exact: the 0 for `cbrt` is this JDK's behaviour.

### 11. Leak: locale, time zone, charset

Locale and time zone defaults come from the host, not the log. On JDK 21 the charset stayed UTF-8 under a POSIX host locale and moved only with `-Dfile.encoding`.

| Code | Result by setting |
| --- | --- |
| `"limit".toUpperCase()` | English: LIMIT<br>Turkish: not LIMIT |
| `format("%,d", 1234567)` | US: 1,234,567<br>German: 1.234.567 |
| 02:00 UTC 1 Jan as a `LocalDate` | Tokyo: 1 Jan<br>New York: 31 Dec |
| `"é".getBytes().length` | UTF-8: 2<br>Latin-1: 1 |

The Turkish result has a dotted capital I, so a symbol or tag lookup fails. The New York result is the wrong trade date.

Always pass the argument: `Locale.ROOT`, an explicit `ZoneId`, an explicit `Charset`. `Long.toString` and `Double.toString` ignore the locale.

But `Double.toString` itself changed in JDK 19. By OpenJDK's notice 1e23 printed as 9.999999999999999E22 before and 1.0E23 since, as here. Text made from a `double` can differ between JVM versions.

### 12. Proving it

> **Use case: logic that replays identically**
>
> Keep a hash of the state, updated at checkpoints, and record every output. Then replay a production journal and compare hashes and outputs byte for byte, in the build pipeline.
>
> Vary what should not matter. Start once from the beginning and once from a snapshot in the middle, which catches card 3. Run with a Turkish locale and another time zone, which catches card 11. Run the new build against the old build's outputs.

| Leak | Rule |
| --- | --- |
| Hash order | Ordered structures, or sort |
| Clock, timers | Time and timers from the log |
| Random, ids | Seeded, with state in the snapshot |
| Threads | One logic thread |
| Config | Changes go through the log |
| Doubles | `long` ticks, `StrictMath` |
| Host defaults | Pass locale, zone and charset |

> **Say it out loud**
>
> *Name five ways Java lets non-determinism into logic, and the fix for each.*
>
> Model answer: Hash iteration order, so I use ordered structures. The machine's clock and timers, so both come from the log. Unseeded random and UUIDs, so ids come from a counter in the state. A second thread, so logic stays on one. Host defaults like locale and time zone, so I always pass them.

> **Answers**
>
> 1. No. 0.6000000000000001 against 0.6.
> 2. No. Its Javadoc allows different results. `StrictMath` is the exact one.
> 3. When the default locale is Turkish. Azerbaijani did the same here.
> 4. Replay a recorded journal and compare state hashes and outputs, from the start and from a snapshot.

## Tomorrow: 2 minute recall

*Do this before you start session 23. Answers are on the next page.*

1. State the rule for logic on a sequencer in one sentence.
2. Which common key types have hash codes that can change between runs?
3. Why can a map restored from a snapshot iterate differently from the live one?
4. How should logic get the time, and how should a timer fire?
5. Why can two nodes disagree on a sum of doubles?
6. Name three defaults that leak into logic.

## Recall answers

1. A decision may depend only on the state and the message.
2. Enums, records that contain an enum, and objects without their own `hashCode()`.
3. HashMap order depends on capacity and insertion history, not only on content.
4. From the timestamp in the log. A timer is an event the sequencer writes into the log.
5. Each addition rounds, so a different order gives different last digits.
6. Locale, time zone and charset. On JDK 21 the charset moves only if file.encoding is set.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux, x86-64, 4 cores.

- Every table in this session. Run-to-run results came from separate JVM starts.
- Locale, zone and charset were set with JVM options. The `strictfp` warning came from the Java 21 compiler.
- Card 5 read `System.nanoTime()` as the local clock. Rerun after review: the default charset and `Double.toString(1e23)`.

**Read in source**: OpenJDK 21 `Object`, `Enum`, `Record`, `ImmutableCollections`, `Random`, `Math` and `StrictMath`. Aeron Cluster's README, `Cluster` and `ClusteredService`. OpenJDK's notice of the JDK 19 `Double.toString` change.

> **Not checked**
>
> - **Aeron Cluster.** Not run. Cards 5 and 6 quote its API and README.
> - **Zing.** Not run. Identity hashes and compiled maths may differ there.
> - Another CPU or JVM version. Differing `Math` results are from the Javadoc, older `Double.toString` output from OpenJDK's notice.
> - The record hash was stable in my runs, but its Javadoc says the algorithm may change.
> - Primitive maps (session 5) were not rerun. That capacity sets their order too is general knowledge.
> - Config gotcha, replay test: design reasoning.

---

# Session 23: Time and clocks

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- Which Java clock answers “how long did it take” and which answers “what time is it”.
- What a timestamp costs, and how fine its steps really are.
- Why you cannot blindly subtract timestamps taken on two machines.

All numbers are measured on OpenJDK 21 on Linux. See the last page for how, and for what was not checked.

## Burst 1 · Two clocks, two questions

About 7 minutes

> **Quiz first**
>
> 1. `System.nanoTime()` returns 1,124,561,218,346. What date is that?
> 2. Which can go backwards: `nanoTime` or `currentTimeMillis`?
> 3. Which C++ clocks do the two map to?
> 4. Why is `if (nanoTime() >= start + timeout)` wrong?

### 1. Two clocks

Java gives you two clocks. They answer different questions.

| Java call | Linux clock it reads |
| --- | --- |
| `nanoTime()` | `CLOCK_MONOTONIC` |
| `currentTimeMillis()` | `CLOCK_REALTIME` |
| `Instant.now()` | `CLOCK_REALTIME` |

The right column is read from the HotSpot source for Linux. All three end in `clock_gettime`.

In C++ terms the first is `steady_clock` and the other two are `system_clock`.

- **Monotonic** answers “how long did it take”.
- **Real time** answers “what time is it”.

### 2. nanoTime is not wall time

The Javadoc says the origin is fixed but arbitrary, and may even be in the future, so values can be negative. Only the difference between two values from the same JVM means anything.

Measured here: `nanoTime` returned 1,124.56 seconds, and the machine's uptime read 1,124.56 seconds. On this Linux box the origin is boot. It is not a date.

> **Gotcha**
>
> Never log a `nanoTime` value as a timestamp, and never send it to another process or machine. The receiver has a different origin.

### 3. What moves each clock

From the Linux manual page for `clock_gettime`:

|  | Real time | Monotonic |
| --- | --- | --- |
| Can be set by an admin | Yes | No |
| Jumps when the clock is stepped | Yes | No |
| Rate nudged by NTP | Yes | Yes |

So a duration taken from `currentTimeMillis` can come out negative, or hours long, if the clock is stepped in between. A duration from `nanoTime` cannot.

Use `nanoTime` for latency, timeouts, rate limits and heartbeats. Use real time only when a human or another system needs the time of day.

### 4. Compare by subtracting

The value is a signed 64-bit count that may wrap. The Javadoc tells you to compare differences, not values.

```text
// wrong: breaks if the value wraps
if (System.nanoTime() >= start + timeout)

// right
if (System.nanoTime() - start >= timeout)
```

Checked here with a value just below `Long.MAX_VALUE`: `t1 < t0` was true, while `t1 - t0` gave the correct 10.

### 5. Wall time as one long

Nanoseconds since 1970 fit in a `long` until April 2262. So one `long` of epoch nanoseconds is a fine wire and log format. An `Instant` holds the same thing as seconds plus nanoseconds.

> **Say it out loud**
>
> *Why should I not use `currentTimeMillis` to measure latency?*
>
> Model answer: It reads the real-time clock, which can be set or stepped while I am measuring, so the difference can be negative or far too large. It also only moves once a millisecond. For elapsed time I use nanoTime, which reads the monotonic clock and never jumps.

> **Answers**
>
> 1. It is not a date. It is nanoseconds since an arbitrary origin, here about 19 minutes of uptime.
> 2. `currentTimeMillis`. The real-time clock can be stepped.
> 3. `nanoTime` is `steady_clock`. `currentTimeMillis` is `system_clock`.
> 4. The value can wrap. Subtract first, then compare.

## Burst 2 · What a timestamp costs

About 8 minutes

> **Quiz first**
>
> 1. Roughly what does one `System.nanoTime()` call cost?
> 2. Does it make a system call on Linux?
> 3. At 100,000 orders a second, how many orders share one `currentTimeMillis` value?
> 4. Does `Instant.now()` allocate?

### 6. Cost per call

Measured in a hot compiled loop on a 4 core cloud VM:

| Call | ns | Bytes |
| --- | ---: | ---: |
| `nanoTime()` | 22 to 23 | 0 |
| `currentTimeMillis()` | 23 to 24 | 0 |
| `Instant.now()`, used and dropped | 30 to 31 | 0 |
| `Instant.now()`, kept in a field | 31 to 32 | 24 |

Before warm-up, in the interpreter, `Instant.now()` took over 200 ns and always allocated 24 bytes.

These figures belong to this machine and its clock source. Measure on your own hardware.

### 7. No system call, if the clock source allows

I traced a JVM making 10 million clock calls. It made zero `clock_gettime` system calls. Linux answers from user space through the vDSO.

That depends on the kernel clock source. This machine uses `tsc`. You can read yours:

```text
cat /sys/devices/system/clocksource/
    clocksource0/current_clocksource
```

Both calls are also on HotSpot's list of JIT intrinsics. The compiler has its own fast path for them instead of an ordinary native call.

> **Gotcha**
>
> If a host falls back to a slower clock source, every timestamp gets slower at once and nothing in your code changed. Put the clock source on your host checklist.

### 8. Granularity

| Call | Smallest step seen |
| --- | --- |
| `nanoTime()` | 20 ns, the call cost |
| `currentTimeMillis()` | 1 ms |
| `Instant.now()` | 36 ns, nanosecond digits |

- Within one millisecond tick, about 22,000 passes of a loop that calls both clocks saw the same `currentTimeMillis` value.
- At 100,000 orders a second, 100 orders share each millisecond. A millisecond timestamp cannot order them. Use a sequence number.
- `Instant.now()` gave values such as `12:15:06.484635799` on JDK 21. The Javadoc only promises the best available system clock, so check your own JDK and OS.

> **Gotcha**
>
> Nine digits is precision, not accuracy. The clock can print nanoseconds and still be a millisecond away from true time. Accuracy comes from how the host is synchronised.

### 9. Instant allocates

An `Instant` is a 24 byte object. In a hot loop where the value was read and dropped, the compiler removed the allocation. When the object was stored, or before warm-up, it cost 24 bytes a call.

Helpers that return epoch nanoseconds as a `long` often wrap `Instant.now()`. Agrona's `SystemEpochNanoClock` does, as its source shows. So it is the same lottery as boxing in session 1.

### 10. Budget it

> **Use case**
>
> Stamping a message on the way in and on the way out is two calls, about 45 ns here. On a 1 microsecond path that is roughly 5 percent of the budget.
>
> A common answer is one timestamp per pass of the event loop, reused for every message in that pass. Agrona ships cached clocks for this. The price is a timestamp that is stale by up to one loop pass.

### 11. Sleeping is not precise

Measured, asking the thread to park:

| Asked for | Got (median) |
| --- | ---: |
| `parkNanos`, 1 microsecond | 61 microseconds |
| `parkNanos`, 100 microseconds | 160 microseconds |
| `Thread.sleep`, 1 ms | 1.07 ms |

Every park cost about 60 microseconds extra here. For pacing below a millisecond, spin on `nanoTime` instead. Session 18 covers the trade-off.

> **Say it out loud**
>
> *How expensive is a timestamp, and when does it matter?*
>
> Model answer: On Linux a nanoTime call is around 20 to 25 nanoseconds and needs no system call when the clock source is the TSC. That is nothing for a millisecond path, but two of them are a few percent of a one microsecond path. So on the hottest paths I take one timestamp per loop pass, and I check the host clock source.

> **Answers**
>
> 1. About 22 ns on the test machine.
> 2. No. The trace showed zero clock system calls, because the vDSO answers in user space.
> 3. 100. The value changes once a millisecond.
> 4. It creates a 24 byte object. The compiler sometimes removes it, and sometimes cannot.

## Burst 3 · Timestamps between machines

About 7 minutes

> **Quiz first**
>
> 1. The exchange stamped a message 10:00:00.000150. You received it at 10:00:00.000100. What happened?
> 2. What does the EU clock rule demand of a high-frequency participant?
> 3. On a sequencer, where should business logic get “now” from?
> 4. You read wall time once at start-up and add `nanoTime` deltas after that. What goes wrong?

### 12. Whose clock is it

A market data message or an order ack can carry three times:

- the **exchange time**, from their clock
- your **receive time**, from your network card or your code
- your **processing time**, when your logic handled it

Subtract two times from the same machine and you get a duration. Subtract times from two machines and you get the duration **plus the offset between the two clocks**.

> **Gotcha**
>
> If the true network delay is 20 microseconds and your clock is 70 microseconds behind theirs, you measure minus 50. A negative latency is a clock offset, not a fast network.

### 13. Pick the clock by the question

| Question | Use |
| --- | --- |
| How long did my code take? | `nanoTime` |
| When did this happen, for a log or a report? | Real time, in epoch nanoseconds |
| How far is the exchange from me? | Both clocks, plus a known sync error |

A cross-machine number is only as good as the synchronisation between the hosts. Quote the sync error next to it.

### 14. What a regulator asks for

One example, read from the EU clock synchronisation rule (Delegated Regulation 2017/574, the annex):

| Trading activity | Max divergence from UTC | Granularity |
| --- | --- | --- |
| High-frequency algorithmic | 100 microseconds | 1 microsecond |
| Any other trading | 1 ms | 1 ms |
| Voice trading | 1 second | 1 second |

I did not look up the rule for your market. Check it.

- `currentTimeMillis` cannot meet a 1 microsecond granularity.
- `Instant.now()` had the digits here. Whether it is within 100 microseconds of UTC is a host synchronisation question, which is operations work, not Java work.

### 15. Time on a sequencer

If business logic reads the local clock, a replica or a replay reads a different value and takes a different path. So the logic must take “now” from the sequenced message, stamped once upstream.

- Local clocks are for metrics and logs only.
- A timer is a sequenced event too, not a local callback.

Session 22 covers the full list of things that break replay.

### 16. Anchoring wall time to nanoTime

```java
wall = startWall
     + (System.nanoTime() - startNano);
```

This gives a cheap, steady wall clock. But the real-time clock can be stepped later and the monotonic clock never is. After a step your anchored clock and the system clock disagree by the size of the step, for the rest of the run.

Either re-anchor on a schedule, or accept the difference and say so.

### 17. Find it in your own code

1. Find a latency or timeout computed from `currentTimeMillis`.
2. Find `Instant.now()` or `new Date()` on a message-handling path.
3. Find one place where business logic reads the local clock.

> **Say it out loud**
>
> *Why can a measured exchange-to-us latency be negative?*
>
> Model answer: Because the two timestamps come from two clocks. The difference is the real delay plus the offset between the clocks. If our clock runs behind theirs by more than the network delay, the result is negative. The fix is better synchronisation, and reporting the sync error with the number.

> **Answers**
>
> 1. Your clock is behind theirs. You measured delay plus clock offset.
> 2. Clocks within 100 microseconds of UTC, and timestamps with 1 microsecond granularity or better.
> 3. From the sequenced message, not from the local clock.
> 4. If the system clock is stepped later, your anchored clock keeps the old offset.

## Tomorrow: 2 minute recall

*Do this before you start session 24. Answers are on the next page.*

1. Which Linux clock does `nanoTime` read, and which does `Instant.now()` read?
2. What is the origin of a `nanoTime` value?
3. How do you compare two `nanoTime` values safely?
4. What did one `nanoTime` call cost here, and did it make a system call?
5. How long did a 1 microsecond `parkNanos` really take?
6. What does subtracting timestamps from two machines measure?

## Recall answers

1. `CLOCK_MONOTONIC` and `CLOCK_REALTIME`.
2. Arbitrary. On the test machine it was boot time.
3. Subtract, then compare the difference.
4. About 22 ns, with no system call.
5. About 61 microseconds.
6. The delay plus the offset between the two clocks.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux in a KVM virtual machine, 4 cores, clock source `tsc`.

- Call cost, bytes per call, step sizes, park and sleep times: small Java programs.
- System calls: `strace` over a JVM making 10 million clock calls.
- Uptime match and the overflow example: printed and compared.

**Read in source or documents**: the JDK 21 Javadoc for `System` and `Clock`; HotSpot's Linux clock code and intrinsics list; the Linux manual page for `clock_gettime`; Agrona's clock classes; the annex of EU Delegated Regulation 2017/574.

**Rough, not exact**: every timing. The machine is a shared cloud VM and other work was running.

> **Not checked**
>
> - **Other clock sources.** I could not switch this machine away from `tsc`, so the slow-clock-source gotcha is general knowledge, not a measurement.
> - **Clock steps.** I could not set the system clock here. The behaviour comes from the Linux manual page.
> - **Bare metal and Zing.** Not run. Call costs will differ.
> - **Synchronisation quality** of NTP or PTP was not measured, and I give no figures for it.
> - **Rules outside the EU** were not looked up.
> - Cards 12, 15 and 16 are reasoning from the clock definitions, not experiments.

---

# Session 24: Measuring latency properly

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- Why you report percentiles and the max, never the mean.
- What coordinated omission is, and how to measure without it.
- How a benchmark lies, and how to prove a change made the order path faster.

All numbers are measured on OpenJDK 21 on Linux. See the last page for how, and for what was not checked.

## Burst 1 · Which number describes latency

About 7 minutes

> **Quiz first**
>
> 1. 10,000 requests. One takes 1 second, the rest take microseconds. Roughly what is the mean?
> 2. At 100,000 orders a second, how many orders a second are slower than the 99.9th percentile?
> 3. Does recording into an HdrHistogram allocate?
> 4. How much memory covers 1 ns to 1 hour at 3 significant digits?

### 1. The mean describes no request

I timed 10,000 requests through a small order path. One of them hit a 1 second stall.

| Statistic | Value |
| --- | ---: |
| Median | 0.5 microseconds |
| 99th percentile | 1.4 microseconds |
| Mean | 100.6 microseconds |
| Max | 1.0 second |

The mean is over 200 times the median. No request took 100 microseconds. One bad sample moved the mean, and the mean hides which sample it was.

### 2. Read a percentile as one in N

- 99th percentile: 1 request in 100 was slower than this.
- 99.9th: 1 in 1,000. 99.99th: 1 in 10,000.

At 100,000 orders a second, 100 orders every second are slower than the 99.9th percentile. That is not a rare event. It is all day.

### 3. Always report the max

In the table above, every percentile up to the 99.99th looks fine. Only the max shows the 1 second stall. A report without the max can hide the worst thing that happened.

> **Use case**
>
> Slow orders are not spread evenly. The stall tends to come when the system is busiest, which is when the market is moving and the order matters most. So a latency report for a trading path is: median, 99, 99.9, 99.99, max, and the sample count.

### 4. HdrHistogram

To get percentiles you must keep the distribution. HdrHistogram is the usual tool. It counts values in fixed buckets, so memory is fixed and recording is cheap.

```java
// 1 ns to 1 hour, 3 significant digits
Histogram h =
    new Histogram(3_600_000_000_000L, 3);

h.recordValue(System.nanoTime() - t0);

long p99 = h.getValueAtPercentile(99.0);
long max = h.getMaxValue();
```

Measured here, version 2.2.2:

| What | Result |
| --- | ---: |
| `recordValue` | about 1 ns, 0 bytes |
| Footprint, 2 digits | 37 KB |
| Footprint, 3 digits | 271 KB |
| Footprint, 5 digits | 27 MB |

Three digits means each value is kept to within 0.1 percent. I recorded 1,234,567 and read back 1,234,943.

The project lists ports to C and other languages, so the same tool fits your C++ work.

> **Gotcha**
>
> `new Histogram(3)` with no upper bound grows on demand. Here one record that forced a resize allocated 173 KB on the recording thread. On a hot path, give the highest value up front.

> **Say it out loud**
>
> *Why not report average latency?*
>
> Model answer: Latency is not symmetric. Most requests are fast and a few are very slow, and the slow ones are what cost money. The mean mixes them into a number no request experienced. I report the median, the high percentiles and the max, from a histogram of every sample.

> **Answers**
>
> 1. About 100 microseconds. One second spread over 10,000 requests.
> 2. 100. One in a thousand of 100,000.
> 3. No. Measured at 0 bytes per call, if the histogram was sized up front.
> 4. About 271 KB.

## Burst 2 · Coordinated omission

About 8 minutes

> **Quiz first**
>
> 1. A test sends one order per millisecond. The system freezes for 1 second. How many orders were due during the freeze?
> 2. The naive test records how many slow samples for that freeze?
> 3. Which start time gives the honest latency?
> 4. Ten windows have a 99th percentile each. Can you average them?

### 5. One stall, measured two ways

The experiment: 10,000 requests, one due every millisecond. Request 5,000 stalls for 1 second. Then the sender catches up.

Each request was recorded twice in the same run:

- **Naive**: response time minus the time it was actually sent.
- **Corrected**: response time minus the time it was **due** to be sent.

|  | Naive | Corrected |
| --- | ---: | ---: |
| Median | 0.5 us | 0.6 us |
| 90th | under 1 us | 1.2 ms |
| 99th | 1.4 us | 901 ms |
| 99.9th | 7.4 us | 991 ms |
| Max | 1.0 s | 1.0 s |
| Later than 1 ms | 1 | 1,003 |

Here us means microseconds. Same run, same stall: one slow request in 10,000, or one in ten.

### 6. Why the naive view is wrong

During the stall, 1,000 requests were due. A real market would have sent them. The naive tester was stuck waiting, so it sent none. When it resumed, it timed each one from its late send. Their waiting time was never counted.

The tester and the system paused together. That is the coordination. The samples that would have been bad are the ones that are missing.

### 7. Fix it at the source

Drive the test at a fixed rate, and time from the schedule, not from the send.

```java
long due = start + i * intervalNanos;
while (System.nanoTime() - due < 0)
    Thread.onSpinWait();
send(i);
// ... on response:
h.recordValue(System.nanoTime() - due);
```

### 8. Or repair it afterwards

If all you have is naive samples and a known send interval, HdrHistogram can fill the gap:

```java
h.recordValueWithExpectedInterval(
    latencyNanos, intervalNanos);
```

Its documentation says it adds extra records for a value above the interval, decreasing in steps of the interval. Here the one 1 second sample became 1,000 records. The 99th percentile came out at 892 ms against a true 901 ms. It is an estimate.

> **Gotcha**
>
> Production timing has the same hole. A stalled thread reads the socket late and stamps late, so the wait in the buffer is not counted. Stamp as early as you can.

### 9. Never average percentiles

I split the corrected run into ten windows of 1,000 requests and took the 99th percentile of each.

| What | 99th percentile |
| --- | ---: |
| Nine quiet windows | 1 to 10 us each |
| The window with the stall | 991 ms |
| Average of the ten | 99 ms |
| All data together | 901 ms |

The average is nine times too low. A percentile is a position in a sorted list, and positions do not average. Dashboards that average a 99th percentile across hosts or minutes make this mistake.

The right way is to add the histograms, then ask. `merged.add(window)` over the ten windows gave 901 ms, the same as all the data.

> **Say it out loud**
>
> *What is coordinated omission?*
>
> Model answer: It is when the load generator waits for the system under test. If the system stalls, the generator stops sending, so the requests that would have been slow are never measured. One stall shows up as one bad sample instead of thousands. The fix is to send at a fixed rate and measure each request from the time it was due.

> **Answers**
>
> 1. 1,000.
> 2. One.
> 3. The time the request was due to be sent.
> 4. No. Merge the histograms and take the percentile of the merged data.

## Burst 3 · Benchmarks that lie

About 9 minutes

> **Quiz first**
>
> 1. A loop calls `hash(data)` and ignores the result. It reports 0.4 ns a call. Why?
> 2. Why does JMH run each benchmark in a fresh JVM?
> 3. A map benchmark looks up the same 8 keys. What does it miss?
> 4. One run of each version shows the 99th percentile 20 percent better. Is the change proven?

### 10. The compiler deletes your benchmark

A hand-written loop over a 64 byte hash, 100 million calls:

| Loop body | ns per call |
| --- | ---: |
| `hash(data)`, result ignored | 0.45 |
| `sum += hash(data)` | 33.7 |

The first loop did no work. The JIT saw the result was unused and removed the call. This is dead code elimination.

The same in JMH 1.37, plus a constant input:

| Benchmark | ns per call |
| --- | ---: |
| Empty method | 0.27 |
| Hash, result dropped | 0.44 |
| Hash, result returned | 35.3 |
| Hash, result to `Blackhole` | 35.0 |
| Mix of a constant | 0.27 |
| Mix of a field value | 4.5 |

A constant input was computed once at compile time. That is constant folding.

> **Gotcha**
>
> You cannot guess what gets removed. In the same test, `Math.log(x)` with its result dropped was not removed on this JDK. It took 5.1 ns either way. So always return or consume the result, and always run an empty baseline beside it.

### 11. What JMH does for you

From the JMH samples, which are worth reading in full:

- Return the result, or pass it to a `Blackhole`, to stop dead code elimination.
- Read inputs from non-final fields of a `@State` object, to stop constant folding.
- Do not write your own loop inside the benchmark method.
- It forks a fresh JVM per benchmark by default, so one test's JIT profile cannot spoil another's.
- It runs warm-up iterations before it measures.

JMH is for small pieces of code. For a whole order path, use a load test with histograms, as in burst 2.

### 12. The warm cache

A `HashMap` with 2 million entries, compiled and warm:

| Keys looked up | ns per get |
| --- | ---: |
| The same 8 keys, repeated | 3 to 4 |
| Random keys from the map | 57 to 70 |

Same code, about 17 times apart. With 8 keys everything sits in the CPU cache. With random keys almost every lookup misses. Session 2 covers why.

> **Gotcha**
>
> A benchmark loop is the friendliest world your code will ever see: same data, no gap between calls. Use production-sized tables and a production-like spread of keys, or you measure the cache, not the code.

### 13. Warm-up changes everything

A small message decode, timed call by call from a cold start:

| Calls | Median per call |
| --- | ---: |
| First call | 8,135 ns |
| 2 to 100 | about 1,380 ns |
| 101 to 10,000 | about 200 ns |
| After 100,000 | 56 ns |

Report cold and warm numbers separately. Mixing them gives a number for neither. Sessions 9 and 10 cover the cause and the cure.

### 14. The ruler has a thickness

An operation that takes 1.6 ns, measured in a batch, showed a median of 21 ns when each call was timed on its own. The extra 20 ns is the clock call (session 23).

Time single calls only when they take far longer than the clock. Otherwise time a batch, or the whole path.

### 15. Proving a change made it faster

First, the noise. The same decode code, six fresh JVMs:

| Statistic | Range over six runs |
| --- | ---: |
| Median | 58 to 60 ns |
| 99th percentile | 63 to 89 ns |
| Max | 55 to 727 us |

Nothing changed between runs, and the 99th percentile still moved by 40 percent.

> **Use case**
>
> A method for the order path:
>
> 1. Fixed send rate, timed from the due time.
> 2. Production-like table sizes, keys and message mix.
> 3. Every sample into a histogram. Compare median, 99, 99.9 and max.
> 4. Several fresh JVMs per version, old and new interleaved.
> 5. Run the old version against itself first. A change counts only if it beats that spread.

> **Say it out loud**
>
> *How would you prove your change made the order path faster?*
>
> Model answer: I replay production-like load at a fixed rate and time every order from when it was due, into a histogram. I run old and new several times each in fresh JVMs, interleaved, after warm-up. I compare the median, the high percentiles and the max. I only claim a win if the difference is bigger than what the old version shows against itself.

> **Answers**
>
> 1. The JIT removed the call because nothing used the result.
> 2. So the JIT profile from one benchmark cannot change the result of another.
> 3. Cache misses. Random keys in a big table cost about 17 times more here.
> 4. No. Identical code varied by more than that between runs.

## Tomorrow: 2 minute recall

*Do this before you start session 25. Answers are on the next page.*

1. Why is the mean a poor summary of latency?
2. What does a 99.9th percentile mean at 100,000 orders a second?
3. What is coordinated omission?
4. How do you combine percentiles from ten windows?
5. Name two ways the JIT can make a benchmark report almost zero.
6. Before you claim a change is faster, what must you measure first?

## Recall answers

1. A few huge samples move it, so it matches no real request.
2. 100 orders a second are slower than that value.
3. The tester waits for a stalled system, so the slow samples are never taken.
4. Merge the histograms, then read the percentile.
5. Dead code elimination and constant folding.
6. The run-to-run spread of the unchanged code.

## How this was checked

*So you know what to trust*

**Measured by running code** on 13 December 2026: OpenJDK 21.0.13 HotSpot, 64-bit Linux in a KVM virtual machine, 4 cores.

- Cards 1, 5, 8 and 9: one Java program with a deliberate 1 second sleep at request 5,000, recorded into HdrHistogram 2.2.2 three ways. The figures are from a rerun after review with the wait loop as card 7 prints it. Over eight runs the corrected 99th and 99.9th did not move. The naive 99th ranged from 1.1 to 5.7 microseconds.
- Card 4: record cost, bytes per call and footprint from small loops. The record figure is the loop with recording minus the loop without.
- Cards 10 and 11: JMH 1.37, one fork, 3 warm-up and 5 measured iterations of 1 second each, and a hand-written loop.
- Cards 12 to 15: small Java programs.

**Read in source or documents**: the HdrHistogram README and the Javadoc of `recordValueWithExpectedInterval`; JMH samples 8, 10, 11 and 12.

**Rough, not exact**: every timing. The machine is a shared cloud VM. Card 15 exists to show how much they move.

> **Not checked**
>
> - **A real exchange gateway or network.** The “order path” was a few map operations in one thread.
> - **The production gotcha in burst 2** about late receive timestamps is reasoning, not an experiment.
> - **That stalls cluster at busy moments** (card 3) is general knowledge.
> - **Idle effects.** Code that runs after a quiet gap is slower than code in a tight loop. I did not measure that here.
> - **Zing and bare metal.** Not run. Warm-up and noise figures will differ.
> - **JMH profilers and its other modes** were not used.

---

# Session 25: Finding the problem in production

*Java for low-latency trading · three bursts of 5 to 10 minutes*

> **How to use this**
>
> Each burst opens with a quiz. Guess first, then read to find the answers. Answers are at the end of the burst.
>
> Each burst ends with one thing to say out loud. Say your answer before you read the model one.
>
> The last pages are a recall quiz for the next day.

## What you will be able to explain

- Which JVM tool answers which question, and what each one costs.
- How to get from a latency alert to the line of code that caused it.
- How a profiler, a log line or a diagnostic command can mislead you or cause the stall itself.

All numbers are measured on OpenJDK 21 on Linux. See the last page for how, and for what was not checked.

## Burst 1 · The JVM's own telemetry

About 7 minutes

> **Quiz first**
>
> 1. Which log tells you that the JVM stopped your threads, why, and for how long?
> 2. A GC log line ends with `393M->70M(540M) 0.938ms`. What are the four numbers?
> 3. Can you attach a recording to a ticket?
> 4. What does Flight Recorder cost?

### 1. Start from the question

You already debug from symptoms with top, strace and perf. The JVM adds a layer of its own: GC, safepoints and the JIT. It ships with telemetry for it.

| Question | First tool |
| --- | --- |
| Did the JVM stop me? | GC and safepoint log |
| Who allocates? | Flight Recorder allocations |
| Where does CPU go? | Method samples, flame graph |
| What happened at 14:32? | Whatever was already on |

### 2. The GC and safepoint log

One flag at launch, split over two lines here. `time` adds the wall clock to match an alert. Naming a decorator replaces the defaults, so name `level` and `tags` too.

```text
-Xlog:gc,safepoint:file=gc.log:
  time,uptime,level,tags
```

Two real lines from a rerun of burst 2, shortened:

```text
[2026-12-13T13:58:13.657+0000][3.162s]
  [info][gc] GC(20) Pause Young ...
  393M->70M(540M) 0.938ms
[2026-12-13T13:58:13.657+0000][3.162s]
  [info][safepoint] Safepoint
  "G1CollectForAllocation", ...
  Reaching safepoint: 3744 ns, ...
  Total: 1000015 ns
```

- GC line: heap used before, heap used after, heap size, pause time.
- Safepoint line: one for every stop of all threads, GC or not. The name says why. `Reaching` is the time to get them all stopped (session 12). `Total` is how long they stayed stopped: 1.0 ms.

### 3. Flight Recorder

An event recorder built into the JVM, like an aircraft black box: GC pauses, safepoints, allocation and method samples, all timestamped, in one binary file. The `jfr` tool in the JDK reads it.

```text
# at launch
-XX:StartFlightRecording:filename=app.jfr
# or on a running JVM
jcmd <pid> JFR.start name=x
jcmd <pid> JFR.dump name=x filename=app.jfr
jfr summary app.jfr
jfr view gc-pauses app.jfr
```

12 seconds with `settings=profile` made a 1.2 MB file: 1,035 method samples and 3,556 allocation samples.

> **Gotcha: a recording is sensitive**
>
> That file also held 196 environment variables and 88 process entries: every process on the machine with its full command line. Those often carry credentials. Treat a recording like a core dump before you attach it to a ticket.

### 4. What it costs

Its design document, JEP 328, set the goal: at most 1% overhead on its benchmark. A garbage-free handler ran 3.3 to 4.7 million messages a second with no recording, 3.0 to 4.2 with default settings and 2.9 to 4.2 with profile settings.

The ranges overlap. On this shared machine the cost was lost in the noise. Measure it on your own path (session 24).

> **Say it out loud**
>
> **An order took 5 ms at 14:32:07. How do you find out whether the JVM stopped your thread?**
>
> Model answer: I look in the safepoint log at that time. Every stop of all threads is a line there, with a name and a total. No line means no stop of all threads. Then I rule out a stop of that one thread (`-Xlog:handshake`) and a deoptimisation, and only then look outside the JVM: scheduler, host, network.

> **Answers**
>
> 1. The safepoint log. The GC log adds heap numbers.
> 2. Heap used before, heap used after, heap size, pause time.
> 3. Not as it is. Mine held 196 environment variables and 88 command lines. `jfr scrub` can remove events first.
> 4. Goal: at most 1% on its benchmark. Here it was below the noise.

## Burst 2 · Use case: from alert to cause

About 9 minutes

> **Quiz first**
>
> 1. Median 420 ns, max 3.5 ms. What do you open first, a profiler or a log?
> 2. The top entries of an allocation profile are all JDK methods. What do you do?
> 3. In a flame graph, what does the width of a box mean? What does left to right mean?
> 4. After the fix a few messages are still slower than 1 ms. How do you tell whether it is the JVM?

### 5. The alert

A toy order handler. 400,000 live orders in a map. Each message looks up its order, updates it and writes an audit line. One thread, about 2 million messages a second, timed for 10 seconds (session 24).

| Per message | Measured |
| --- | ---: |
| Median | 420 ns |
| 99.9th percentile | 5.5 microseconds |
| Max | 3.5 ms |
| Slower than 1 ms | 55 of 21 million |

The median is fine. Something stalls the thread about five times a second.

### 6. Step 1: did the JVM stop the thread?

Open the GC and safepoint log before any profiler. In the measured window:

- A young collection every 166 to 190 ms.
- Each one stopped the thread for 0.7 to 3.3 ms.
- Each one freed about 300 MB: `374M->72M`.

That is 1.6 to 1.8 GB of garbage a second. The thread's allocation counter agrees: 860 bytes per message. The count fits too: 57 collections, 55 slow messages.

So the stalls are GC pauses, and the GC runs because the handler allocates. More young space would make the pauses rarer, not remove them. Removing the allocation does (session 3).

### 7. Step 2: who allocates?

`jfr view allocation-by-class`, top five:

| Class | Share |
| --- | ---: |
| `byte[]` | 32% |
| `Formatter$FormatSpecifier` | 13% |
| `Object[]` | 13% |
| `StringBuilder` | 12% |
| `String` | 11% |

`allocation-by-site` names the allocating method: `Formatter.parse` 21%, `Long.toString` 16%, and on down a list of JDK methods. The handler itself: 1.7%.

The top frame is rarely your code. JDK methods allocate, your code calls them. So read the callers.

### 8. Step 3: read the stack as a flame graph

A flame graph is every sampled stack, merged. This one is drawn from the 1,035 method samples.

```text
Flame graph, top of the stack first. Width is the share of samples.

print  27%  [JDK]   |   (unlabelled)  7.5%  [JDK]
format  38%  [JDK]
Formatter.format  95%  [JDK]
String.format  95%  [JDK]
handleBad  98%  [test program]
main  100%  [test program]
```

Orange is the test program, blue is the JDK. Colour is the tool's choice. Deeper frames are left out. The unlabelled box is `Formatter.parse`, 7.5%.

- Each box is a method. The box below it is its caller.
- Width is the share of samples with this method on the stack.
- Left to right is alphabetical order. It is not time.

Find the widest box that is your code and look at what sits on it: `String.format`, 95% of the CPU samples.

The allocation samples, grouped the same way: 99.8% of sampled bytes are under `handleBad`. 91.5% arrive through `String.format` and 6.6% through `Long.valueOf`, the boxed key of a `HashMap<Long, ...>` (sessions 1 and 4).

### 9. Step 4: fix it and prove it

Two changes: a map with primitive `long` keys (session 5), and digits written into a reused byte buffer instead of `String.format` (session 8). Several runs each:

| Per message | Before | After |
| --- | ---: | ---: |
| Bytes allocated | 860 | 0 |
| GCs in 10 s | 53 to 57 | 0 |
| Median, ns | 420 to 434 | 188 to 280 |
| 99.9th, ns | 4,751 to 5,495 | 632 to 780 |
| Over 1 ms | 21 to 55 | 2 to 4 |
| Max, ms | 1.9 to 5.6 | 0.6 to 3.6 |

The regular stall is gone. A few slow messages remain. In the fixed run's safepoint log the whole window holds one stop of 0.1 ms, yet three messages took over 1 ms. So it was not a stop of all threads. On this shared virtual machine the host is the likely cause: the busy loop in card 14 saw gaps of 0.4 to 2 ms in seconds with no safepoint. I did not prove it. Cores and scheduling are session 18.

> **Gotcha: a cpu profile explains the median, not the outlier**
>
> The method samples said `String.format` was 95% of the CPU time. The fix roughly halved the median. They said nothing about the 3.5 ms max. A stalled thread runs no code, so there is nothing to sample. Outliers are found with timestamps and the safepoint log.

> **Say it out loud**
>
> **Max latency is 3.5 ms and the median is 420 ns. Walk me from the alert to the cause.**
>
> Model answer: First the GC and safepoint log: a young collection every 170 ms or so, about a millisecond each, and the count matches the slow messages. The pause is the mechanism, allocation is the cause: 860 bytes a message. Then the allocation samples, grouped by stack: almost all under one String.format in the handler, plus a boxed map key. Remove both, measure again: zero bytes, zero collections. What is left is not in the safepoint log, so it is not a stop of all threads. On a shared machine I suspect the host next.

> **Answers**
>
> 1. The log. First find out whether the JVM stopped the thread, and why.
> 2. Walk down the stack to the first frame that is your code.
> 3. Width is the share of samples with that method on the stack. Left to right is alphabetical and means nothing.
> 4. Look in the safepoint log for that window. No stop long enough means it was not a stop of all threads. Next rule out a stop of one thread, then look outside the JVM.

## Burst 3 · When the tool is the problem

About 10 minutes

> **Quiz first**
>
> 1. A profile blames a loop, never the small method it calls. Is that method free?
> 2. `log.fine("px " + px)` with FINE switched off. Does it allocate?
> 3. How many bytes does one `String.format` with three numbers allocate?
> 4. Which stops a live process for longer: a thread dump or a class histogram? By how much?

### 10. Safepoint bias, measured

A loop calls a small method `mix`. The JIT inlines it. More than half the work is the arithmetic inside `mix`. Three samplers, same program:

| Sampler | Loop | `mix` |
| --- | ---: | ---: |
| Stack dump every 5 ms | 100% | 0% |
| Flight Recorder, default | 99.9% | 0% |
| Flight Recorder, extra debug info | 43% | 57% |

A stack dump catches a thread only where it can stop: a safepoint poll (session 12). In the compiled loop that is one place, so all 1,549 samples named the same line. That is safepoint bias.

Flight Recorder's default result has a second cause. The JIT keeps line information only for safepoint positions unless you ask for more:

```text
-XX:+UnlockDiagnosticVMOptions
-XX:+DebugNonSafepoints
```

When a profile blames a loop and its small callees are missing, suspect the profiler first.

### 11. async-profiler

Not run here. From its 4.6 documentation:

- By its own README: low overhead, and no safepoint bias.
- CPU mode joins perf events with Java stack walking, so it shows native and kernel frames too.
- Wall clock mode samples every thread whether it runs, sleeps or blocks. Use it for a thread that waits.
- Perf events need `perf_event_paranoid` below 2. It is 2 on this machine. Attached to a running JVM, it wants the two flags from card 10.

### 12. What one log line costs

`java.util.logging`, compiled code, per call:

|  | Bytes | ns |
| --- | ---: | ---: |
| `String.format`, three numbers | 836 | 190 |
| `"order " + id + ...` | 72 | 29 |
| Digits into a reused `byte[]` | 0 | 34 |
| **Level off**, concatenated string | 48 to 52 | 27 |
| Level off, `String.format` | 836 to 860 | 205 |
| Level off, lambda | 0 or 40 | 2 |
| Level off, `isLoggable` guard | 0 | 2 |
| **Level on**, record thrown away | 200 | 90 |
| Level on, written to a file | about 5,750 | 5,400 |

> **Gotcha: a disabled line still costs**
>
> Java builds the argument before the call, so the level check comes too late. A debug line with `String.format` that never prints cost 205 ns here: half the median of the handler in burst 2. Guard it with `isLoggable`. A lambda is free only once C2 has inlined it: 40 bytes a call in the interpreter, under C1 alone or with escape analysis off (session 1).

### 13. Garbage-free logging

The hot thread should not format text or touch a file. It writes raw numbers into a preallocated buffer and another thread makes the text (sessions 6 and 17).

Log4j 2 documents a garbage-free mode (not run here). Its manual limits it to steady state and to the layouts and appenders on its list, and says primitives are boxed unless wrapped with `Unbox.box`.

### 14. The observer effect

strace slows the process it watches. JVM diagnostic commands can stop it. Each was run against a busy thread with 16 million live objects in a 2 GB heap:

| Command | All threads stopped |
| --- | ---: |
| `jcmd Thread.print`, `jstack` | 0.5 ms, 2 stops |
| `jcmd GC.class_histogram` | 471 ms |
| `jcmd JFR.start` | 5.8 ms |
| `jcmd JFR.dump` | 0.3 ms |
| `jcmd GC.heap_info` | no stop logged |

By default the class histogram runs a full collection and then walks the heap, in one stop: the 471 ms covers both. With `-all` it skips the collection (session 12).

Starting a recording cost about 6 ms. Test any command on a production sized heap first.

### 15. Where each tool belongs

| Tool | Goes with session |
| --- | --- |
| GC log | 3, 11: allocation, collectors |
| Safepoint log | 12: safepoints and stalls |
| Allocation views | 4: hidden allocations |
| Method samples | 9, 10: JIT, warm-up |
| Latency histogram | 24: measuring latency |
| Timestamps | 23: time and clocks |
| Garbage-free logging | 6, 8: ring buffers, strings |

> **Say it out loud**
>
> **How can a profiler, a log line or a diagnostic command be the problem?**
>
> Model answer: A sampler that waits for a safepoint blames where the thread could stop, not where the time went. A log line allocates even with its level off, because the argument is built first. A diagnostic command can stop every thread: a class histogram took 471 ms here. So I check what a tool costs before I run it live.

> **Answers**
>
> 1. No. A sampler can miss inlined methods. Here `mix` did 57% of the work and showed as 0%.
> 2. Yes. About 50 bytes and 27 ns here. The string is built first.
> 3. 836 bytes here, and about 190 ns.
> 4. The class histogram: 471 ms against 0.5 ms.

## Tomorrow: 2 minute recall

*Do this the day after. Answers are on the next page.*

1. Which log do you open first for a latency outlier, and what does one line tell you?
2. What can a Flight Recorder file contain that makes it sensitive?
3. What does the width of a flame graph box mean, and what does its position left to right mean?
4. An allocation profile lists only JDK methods at the top. What is the next step?
5. Why does a disabled log line still allocate, and what are two fixes?
6. Name one diagnostic command that is cheap on a live process and one that is not.

## Recall answers

1. The safepoint log. Each line is one stop of all threads: its name, how long it took to reach, and the total time stopped.
2. Environment variables and the command line of every process on the machine.
3. Width is the share of samples with that method on the stack. Left to right is alphabetical, not time.
4. Walk down the stacks to the first frame that is your code.
5. The argument is built before the logger checks the level. Guard it with a level check: 0 bytes always. Or pass a lambda: 0 bytes once the JIT has inlined it, 40 a call before that.
6. A thread dump stopped the test process for 0.5 ms. A class histogram stopped it for 471 ms, full collection included.

## How this was checked

*So you know what to trust*

Measured on OpenJDK 21.0.13 (HotSpot, G1), shared 4 core Linux virtual machine. Timings are rough.

- Use case: a bad and a fixed order handler, 10 second windows, HdrHistogram, the thread allocation counter, the JVM log, and recordings read with the `jfr` tool.
- Card 10: one loop program, sampled by `Thread.getStackTrace` and by Flight Recorder.
- Card 12: bytes over three runs, nanoseconds from one. Card 14: one run.
- Rerun after review: the log flag as printed in card 2, the lambda row in other JIT modes, and a small histogram run with the GC log on.

Read: JEP 328; the JDK 21 source for `DebugNonSafepoints`; the async-profiler 4.6 documentation; the Log4j 2 manual on garbage-free logging.

> **Not checked**
>
> - async-profiler and Log4j 2 were not run. Cards 11 and 13 repeat their documentation.
> - Card 10: the explanation is general knowledge.
> - Card 9: that the host caused the last stalls is an inference.
> - Stops of a single thread (handshakes) are not in the safepoint log. Not measured.
> - Card 14 is one run on a small process.
> - JDK Mission Control, the usual viewer, was not used.
> - Azul Zing and bare metal: not tested. Zing's GC logs and tools may differ.
