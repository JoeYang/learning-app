package lowlatency.onewriter;

import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.LongConsumer;

/** Runs every behaviour that the slides of session 7 claim. A failure throws. */
public final class Check {
  private static final int MESSAGES = 200_000;
  private static final long DEADLINE_NANOS = 20_000_000_000L;

  private Check() {}

  static void expect(boolean ok, String message) {
    if (!ok) {
      throw new AssertionError(message);
    }
  }

  public static void main(String[] args) throws InterruptedException {
    sizeIsAPowerOfTwo();
    fullRingRefusesAndKeepsWhatItHolds();
    emptyRingGivesNothing();
    wrapsAroundWithoutLosingAnything();
    aLateConsumerTakesTheWholeBatch();
    aSlowConsumerMeansRefusalsNotLosses();
    countersSitBetweenPaddingClasses();
    twoThreadsKeepEveryMessageInOrder();
    System.out.println("onewriter: ok");
  }

  /** Collects what a drain delivers. */
  private static final class Sink implements LongConsumer {
    final long[] got = new long[1_024];
    int count;

    @Override
    public void accept(long value) {
      got[count++] = value;
    }
  }

  static void sizeIsAPowerOfTwo() {
    for (int size : new int[] {-4, 0, 1, 3, 6, 1000}) {
      try {
        new Ring(size);
      } catch (IllegalArgumentException e) {
        continue;
      }
      throw new AssertionError("the size " + size + " was accepted");
    }
    new Ring(2);
    new Ring(1024);
  }

  /** Offer until full: the next offer is refused, and nothing already in the ring is lost. */
  static void fullRingRefusesAndKeepsWhatItHolds() {
    Ring ring = new Ring(4);
    for (long m = 10; m < 14; m++) {
      expect(ring.offer(m), "room for " + m);
    }
    expect(!ring.offer(14), "the fifth offer finds the ring full");
    expect(!ring.offer(15), "and it stays full while nobody drains");
    Sink sink = new Sink();
    expect(ring.drain(sink) == 4, "four were held");
    for (int i = 0; i < 4; i++) {
      expect(sink.got[i] == 10 + i, "in order, nothing overwritten, at " + i);
    }
    expect(ring.offer(14), "after a drain there is room again");
  }

  /** Poll until empty: a drain of an empty ring calls nobody. */
  static void emptyRingGivesNothing() {
    Ring ring = new Ring(4);
    Sink sink = new Sink();
    expect(ring.drain(sink) == 0, "nothing to drain at first");
    ring.offer(1);
    expect(ring.drain(sink) == 1, "one message");
    expect(ring.drain(sink) == 0, "and empty again");
    expect(sink.count == 1, "the sink was called once");
  }

  /** Ten laps of a ring of four: the same slots are used again and again. */
  static void wrapsAroundWithoutLosingAnything() {
    Ring ring = new Ring(4);
    Sink sink = new Sink();
    long next = 0;
    for (int lap = 0; lap < 10; lap++) {
      for (int i = 0; i < 3; i++) {
        expect(ring.offer(next++), "offer on lap " + lap);
      }
      expect(ring.drain(sink) == 3, "three drained on lap " + lap);
    }
    expect(sink.count == 30, "thirty in all");
    for (int i = 0; i < 30; i++) {
      expect(sink.got[i] == i, "in order across the wrap, at " + i);
    }
  }

  /** The consumer fell behind by five: one call takes all five, in order. */
  static void aLateConsumerTakesTheWholeBatch() {
    Ring ring = new Ring(8);
    for (long m = 1; m <= 5; m++) {
      ring.offer(m * 100);
    }
    Sink sink = new Sink();
    expect(ring.drain(sink) == 5, "one call, five messages");
    expect(sink.got[0] == 100 && sink.got[4] == 500, "first and last of the batch");
    expect(ring.drain(sink) == 0, "and nothing is left");
  }

  /** The producer is 100 messages ahead of a consumer that has not run: it is told, 92 times. */
  static void aSlowConsumerMeansRefusalsNotLosses() {
    Ring ring = new Ring(8);
    int accepted = 0;
    int refused = 0;
    for (long m = 0; m < 100; m++) {
      if (ring.offer(m)) {
        accepted++;
      } else {
        refused++;
      }
    }
    expect(accepted == 8 && refused == 92, "8 held, 92 refused: " + accepted + "/" + refused);
    Sink sink = new Sink();
    expect(ring.drain(sink) == 8, "all 8 held are delivered");
    for (int i = 0; i < 8; i++) {
      expect(sink.got[i] == i, "the first eight, untouched, at " + i);
    }
  }

  /** Only the class chain can be tested from Java: padding in front, the value, padding behind. */
  static void countersSitBetweenPaddingClasses() {
    Class<?> behind = Counter.class.getSuperclass();
    Class<?> middle = behind.getSuperclass();
    Class<?> front = middle.getSuperclass();
    expect(longFields(front) == 15, "15 longs in front, 120 bytes");
    expect(longFields(middle) == 1, "the value alone in the middle");
    expect(longFields(behind) == 15, "15 longs behind, 120 bytes");
    expect(front.getSuperclass() == Object.class, "and nothing before the padding");
  }

  private static int longFields(Class<?> type) {
    int count = 0;
    for (Field field : type.getDeclaredFields()) {
      if (field.getType() == long.class && !Modifier.isStatic(field.getModifiers())) {
        count++;
      }
    }
    return count;
  }

  /**
   * A producer thread offers MESSAGES numbers; this thread drains them. The ring wraps many times.
   * It tests order, loss and repetition, not the barriers: the release and acquire pairing rests
   * on the memory model, and the run also passes with plain accesses on x86.
   */
  static void twoThreadsKeepEveryMessageInOrder() throws InterruptedException {
    Ring ring = new Ring(1_024);
    AtomicReference<Throwable> failure = new AtomicReference<>();
    Thread producer =
        new Thread(
            () -> {
              try {
                long deadline = System.nanoTime() + DEADLINE_NANOS;
                for (long m = 0; m < MESSAGES; m++) {
                  while (!ring.offer(m)) {
                    expect(System.nanoTime() < deadline, "the producer is stuck at " + m);
                    Thread.onSpinWait();
                  }
                }
              } catch (Throwable t) {
                failure.set(t);
              }
            },
            "producer");
    producer.start();
    long[] next = {0};
    long deadline = System.nanoTime() + DEADLINE_NANOS;
    while (next[0] < MESSAGES) {
      int took =
          ring.drain(
              value -> {
                expect(value == next[0], "out of order: " + value + " at " + next[0]);
                next[0]++;
              });
      if (took == 0) {
        expect(failure.get() == null, "the producer failed: " + failure.get());
        expect(System.nanoTime() < deadline, "the consumer is stuck at " + next[0]);
        Thread.onSpinWait();
      }
    }
    producer.join(10_000);
    expect(!producer.isAlive(), "the producer ended");
    expect(failure.get() == null, "the producer failed: " + failure.get());
  }
}
