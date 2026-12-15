package lowlatency.onewriter;

import java.util.function.LongConsumer;

/**
 * A model of a ring between one producer thread and one consumer thread, in the style of the
 * Disruptor, with long slots. Only the producer writes tail and only the consumer writes head,
 * so neither needs a lock or a compare-and-swap. The size is a power of two, so a sequence
 * becomes a slot with one AND.
 */
final class Ring {
  private final long[] slots;
  private final int mask;
  private final Counter tail = new Counter();
  private final Counter head = new Counter();

  Ring(int size) {
    if (size < 2 || Integer.bitCount(size) != 1) {
      throw new IllegalArgumentException("the size must be a power of two: " + size);
    }
    slots = new long[size];
    mask = size - 1;
  }

  private int slot(long sequence) {
    return (int) sequence & mask;
  }

  // snippet:offer
  boolean offer(long message) {
    long t = tail.plain();
    long h = head.acquire();
    if (t - h == slots.length) {
      return false;
    }
    slots[slot(t)] = message;
    tail.release(t + 1);
    return true;
  }
  // end-snippet:offer

  // snippet:drain
  int drain(LongConsumer out) {
    long h = head.plain();
    long t = tail.acquire();
    if (t == h) {
      return 0;
    }
    for (long i = h; i < t; i++) {
      out.accept(slots[slot(i)]);
    }
    head.release(t);
    return (int) (t - h);
  }
  // end-snippet:drain
}
