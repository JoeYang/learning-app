package lowlatency.reuse;

import java.lang.management.ManagementFactory;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

/**
 * Runs every behaviour that the slides of session 4 claim of the code, and the sums of its
 * numbers. A failure throws, so the JVM exits 1.
 */
public final class Check {
    private Check() {}

    private static final int CALLS = 1_000_000;
    /** What the thread's allocation counter may be off by, in bytes. */
    private static final int SLACK = 16 * 1024;
    private static final com.sun.management.ThreadMXBean BEAN =
        (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();

    /** One step of some work, called with the number of the call. */
    private interface Work {
        void run(int i);
    }

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    /** The bytes that this thread allocated while it made {@code calls} calls of the work. */
    private static long allocatedBy(Work work, int calls) {
        long before = BEAN.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < calls; i++) {
            work.run(i);
        }
        return BEAN.getCurrentThreadAllocatedBytes() - before;
    }

    /** The bytes of the second round of the work: the first round is the warm-up. */
    private static long allocatedAfterWarmUp(Work work) {
        allocatedBy(work, 200_000);
        return allocatedBy(work, CALLS);
    }

    public static void main(String[] args) {
        expect(BEAN.isThreadAllocatedMemorySupported(), "allocation counting is supported");
        poolHandsTheSameObjectBack();
        emptyPoolThrows();
        staleReferenceReadsTheNextOwner();
        steadyStateOfAPoolAllocatesNothing();
        oneReusedObjectHoldsOnlyTheLatestMessage();
        boxingAllocates();
        stringsAllocateAndBytesDoNot();
        primitiveMapAllocatesNothing();
        pricesInTicks();
        expect(100L * 100_000 == 10_000_000, "100 bytes a line at 100,000 ticks: 10 MB a second");
        System.out.println("reuse: ok");
    }

    static void poolHandsTheSameObjectBack() {
        OrderPool pool = new OrderPool(2);
        Order order = pool.acquire();
        pool.release(order);
        expect(pool.acquire() == order, "the same object comes back");
    }

    static void emptyPoolThrows() {
        OrderPool pool = new OrderPool(2);
        pool.acquire();
        pool.acquire();
        expect(pool.outstanding() == 2, "two are out");
        try {
            pool.acquire();
        } catch (IllegalStateException e) {
            return;
        }
        throw new AssertionError("an empty pool handed out an order");
    }

    /** The case: the pool cannot see a holder that kept its reference, and nothing is thrown. */
    static void staleReferenceReadsTheNextOwner() {
        long read = Mistakes.staleRead(new OrderPool(1));
        expect(read == 5031, "the first holder read the next order's price, not 5025: " + read);
    }

    static void steadyStateOfAPoolAllocatesNothing() {
        OrderPool pool = new OrderPool(1_000);
        long[] sink = new long[1];
        long bytes = allocatedAfterWarmUp(i -> {
            Order order = pool.acquire();
            order.set(i, 5000 + (i & 7), 100);
            sink[0] += order.id() + order.priceTicks();
            pool.release(order);
        });
        expect(sink[0] != 0, "the loop ran");
        expect(bytes < SLACK, "a million acquire and release cycles allocated " + bytes);
        expect(pool.outstanding() == 0, "everything was given back");
    }

    /** One object, set twice: a list of recent messages holds the same object twice. */
    static void oneReusedObjectHoldsOnlyTheLatestMessage() {
        Order message = new Order();
        Order[] recent = new Order[2];
        message.set(1, 5025, 300);
        recent[0] = message;
        message.set(2, 5031, 100);
        recent[1] = message;
        expect(recent[0] == recent[1], "both entries are the same object");
        expect(recent[0].id() == 2, "the first entry shows the second message");
    }

    /**
     * Boxing allocates: a value above the cache is a new Long, and a standard map of Long to Long
     * allocates two Longs a put more than the same puts of Longs that were boxed beforehand.
     */
    static void boxingAllocates() {
        expect(Long.valueOf(100) == Long.valueOf(100), "values from -128 to 127 are cached");
        int n = 100_000;
        Long[] keys = new Long[n];
        Long[] values = new Long[n];
        long above = allocatedBy(i -> {
            keys[i] = Long.valueOf(5025L + i);
            values[i] = Long.valueOf(100L + i);
        }, n);
        expect(above >= 2 * 16L * n - SLACK, "boxing prices above the cache allocated " + above);
        Long[] small = new Long[n];
        long inside = allocatedBy(i -> small[i] = Long.valueOf(i & 127), n);
        expect(inside < SLACK, "boxing small values allocated " + inside);

        Map<Long, Long> control = new HashMap<>(1 << 18);
        long without = allocatedBy(i -> control.put(keys[i], values[i]), n);
        Map<Long, Long> map = new HashMap<>(1 << 18);
        long with = allocatedBy(i -> map.put(5025L + i, 100L + i), n);
        expect(with - without >= 2 * 16L * n - SLACK,
            "boxing a key and a value for each put added " + (with - without));
    }

    static void stringsAllocateAndBytesDoNot() {
        TickLog log = new TickLog();
        int n = 10_000;
        String[] out = new String[n];
        long slow = allocatedBy(i -> out[i] = log.slow(i, 5025), n);
        expect(slow >= 16L * n, "a String for each tick allocated " + slow);
        long fast = allocatedAfterWarmUp(i -> log.fast(i, 5025));
        expect(fast < SLACK, "writing bytes allocated " + fast);
        expect(log.fast(42, 5025).line().equals("tick 42 5025"), "the bytes read as the text");
        expect(log.fast(0, 100).line().equals("tick 0 100"), "zero is one digit");
        expect(log.slow(42, 5025).equals("tick 42 5025"), "the String is the same text");
    }

    static void primitiveMapAllocatesNothing() {
        LongMap map = new LongMap(4096);
        expect(map.get(5025) == LongMap.MISSING, "a missing key answers the marker");
        map.put(5025, 300);
        map.put(5025, 400);
        map.put(5026, 500);
        expect(map.get(5025) == 400 && map.get(5026) == 500, "a put overwrites and finds");
        long[] sink = new long[1];
        long bytes = allocatedAfterWarmUp(i -> {
            map.put(5000 + (i & 1023), i);
            sink[0] += map.get(5000 + (i & 1023));
        });
        expect(sink[0] != 0, "the loop ran");
        expect(bytes < SLACK, "a million puts allocated " + bytes);
    }

    /** A decimal price cannot be the tick count: it is not exact, and an exact one is an object. */
    static void pricesInTicks() {
        expect(4.35 * 100 != 435.0, "4.35 times 100 is not 435 in a double");
        expect((long) (4.35 * 100) == 434, "and cutting it to a whole number gives 434");
        int n = 100_000;
        BigDecimal[] out = new BigDecimal[n];
        BigDecimal cent = new BigDecimal("0.01");
        BigDecimal start = new BigDecimal("4.35");
        long bytes = allocatedBy(i -> out[i] = start.add(cent), n);
        expect(bytes >= 16L * n, "a BigDecimal sum allocated " + bytes);
    }
}
