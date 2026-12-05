package lowlatency.ring;

import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Runs every behaviour that the slides of session 3 claim. A failure throws, so the JVM exits 1.
 */
public final class Check {
    private static final long EVENTS = 3_000_000L;
    private static final long DEADLINE_NANOS = 60_000_000_000L;

    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) throws InterruptedException {
        rejectsASizeThatIsNotAPowerOfTwo();
        fillsAndDrainsOnOneThread();
        wrapsAroundAndGates();
        sequencesArePaddedByInheritance();
        producerAndConsumerThreads();
        System.out.println("ring: ok (" + EVENTS + " events passed between two threads)");
    }

    static void rejectsASizeThatIsNotAPowerOfTwo() {
        for (int size : new int[] {0, 1, 3, 6, 1000}) {
            try {
                new SpscRing(size);
            } catch (IllegalArgumentException e) {
                continue;
            }
            throw new AssertionError("size " + size + " was accepted");
        }
        SpscRing ring = new SpscRing(8);
        expect(ring.slot(0) == ring.slot(8), "sequence 8 is slot 0 again");
        expect(ring.slot(3) == ring.slot(11), "sequence 11 is slot 3 again");
        expect(ring.slot(1) != ring.slot(2), "neighbours are different slots");
    }

    static void fillsAndDrainsOnOneThread() {
        SpscRing ring = new SpscRing(8);
        long[] seen = new long[8];
        int[] count = {0};
        SpscRing.Handler handler = e -> seen[count[0]++] = e.value;
        expect(ring.consume(handler) == 0, "an empty ring gives nothing");

        long highest = ring.tryClaim(8);
        expect(highest == 7, "a batch of 8 is claimed whole");
        for (long s = 0; s <= highest; s++) {
            SpscRing.Event e = ring.slot(s);
            e.sequence = s;
            e.value = s * 10;
        }
        expect(ring.tryClaim(1) == -1, "a full ring refuses a claim");
        ring.publish(highest);
        expect(ring.tryClaim(1) == -1, "still full: nothing is consumed yet");
        expect(ring.consume(handler) == 8, "one call takes the whole batch");
        for (int i = 0; i < 8; i++) {
            expect(seen[i] == i * 10L, "in order, at " + i);
        }
        expect(ring.consume(handler) == 0, "and then it is empty again");
        expect(ring.tryClaim(1) == 8, "after the consumer has caught up, the producer can go on");
    }

    static void wrapsAroundAndGates() {
        SpscRing ring = new SpscRing(4);
        long[] total = {0};
        SpscRing.Handler handler = e -> total[0] += e.value;
        long expected = 0;
        for (int lap = 0; lap < 10; lap++) {
            long highest = ring.tryClaim(3);
            expect(highest == lap * 3L + 2, "claim on lap " + lap);
            for (long s = highest - 2; s <= highest; s++) {
                ring.slot(s).value = s;
                expected += s;
            }
            ring.publish(highest);
            expect(ring.tryClaim(2) == -1 || lap == 0, "a lap ahead is refused");
            expect(ring.consume(handler) == 3, "three consumed on lap " + lap);
        }
        expect(total[0] == expected, "nothing was lost or doubled across the wrap");
    }

    /** The class chain is padding, then the value, then padding, so the value has a line to itself. */
    static void sequencesArePaddedByInheritance() {
        Class<?> behind = Sequence.class.getSuperclass();
        Class<?> middle = behind.getSuperclass();
        Class<?> front = middle.getSuperclass();
        expect(behind.getSimpleName().equals("RightPadding"), "padding behind the value");
        expect(middle.getSimpleName().equals("SequenceValue"), "the value in the middle");
        expect(front.getSimpleName().equals("LeftPadding"), "padding in front");
        expect(front.getSuperclass() == Object.class, "and nothing before it");
        expect(longFields(front) == 15, "15 longs in front, 120 bytes");
        expect(longFields(middle) == 1, "one value");
        expect(longFields(behind) == 15, "15 longs behind, 120 bytes");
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

    /** A producer thread passes EVENTS events to this thread, through a small ring that wraps thousands of times. */
    static void producerAndConsumerThreads() throws InterruptedException {
        SpscRing ring = new SpscRing(1024);
        AtomicReference<Throwable> failure = new AtomicReference<>();
        long[] producedSum = {0};
        Thread producer = new Thread(() -> {
            try {
                long sequence = 0;
                long sum = 0;
                int batch = 1;
                long deadline = System.nanoTime() + DEADLINE_NANOS;
                while (sequence < EVENTS) {
                    int want = (int) Math.min(batch, EVENTS - sequence);
                    long highest = ring.tryClaim(want);
                    if (highest < 0) {
                        if (System.nanoTime() > deadline) {
                            throw new AssertionError("the producer is stuck at " + sequence);
                        }
                        Thread.onSpinWait();
                        continue;
                    }
                    for (long s = highest - want + 1; s <= highest; s++) {
                        SpscRing.Event e = ring.slot(s);
                        e.sequence = s;
                        e.value = s * 31 + 7;
                        sum += e.value;
                    }
                    ring.publish(highest);
                    sequence = highest + 1;
                    batch = batch % 16 + 1;
                }
                producedSum[0] = sum;
            } catch (Throwable t) {
                failure.set(t);
            }
        }, "producer");
        producer.start();

        long[] next = {0};
        long[] consumedSum = {0};
        SpscRing.Handler handler = e -> {
            if (e.sequence != next[0]) {
                throw new AssertionError("out of order: expected " + next[0] + " got " + e.sequence);
            }
            if (e.value != e.sequence * 31 + 7) {
                throw new AssertionError("a slot was read before it was whole at " + e.sequence);
            }
            consumedSum[0] += e.value;
            next[0]++;
        };
        long deadline = System.nanoTime() + DEADLINE_NANOS;
        while (next[0] < EVENTS) {
            if (ring.consume(handler) == 0) {
                if (failure.get() != null || System.nanoTime() > deadline) {
                    throw new AssertionError("the consumer is stuck at " + next[0], failure.get());
                }
                Thread.onSpinWait();
            }
        }
        producer.join(10_000);
        expect(!producer.isAlive(), "the producer ended");
        if (failure.get() != null) {
            throw new AssertionError("the producer failed", failure.get());
        }
        expect(consumedSum[0] == producedSum[0], "the checksums agree");
        expect(next[0] == EVENTS, "every event arrived once");
    }
}
