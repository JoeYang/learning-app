package lowlatency.garbage;

import java.lang.management.ManagementFactory;
import java.util.function.LongBinaryOperator;

/**
 * Runs every behaviour that the slides of session 3 claim of the code, and the sums of its
 * numbers. A failure throws, so the JVM exits 1.
 */
public final class Check {
    private Check() {}

    private static final int CALLS = 1_000_000;

    /** Held in static fields, so that the compiler cannot prove the paths private and remove them. */
    private static final TickPath GARBAGE = new TickPath();
    private static final TickPath STEADY = new TickPath();

    private static final com.sun.management.ThreadMXBean BEAN =
        (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    /** The bytes this thread allocated while it made {@code calls} calls of {@code path}. */
    private static long allocatedBy(LongBinaryOperator path, int calls) {
        long sink = 0;
        long before = BEAN.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < calls; i++) {
            sink += path.applyAsLong(5025 + (i & 7), 100);
        }
        long after = BEAN.getCurrentThreadAllocatedBytes();
        expect(sink != 0, "the loop ran");
        return after - before;
    }

    public static void main(String[] args) {
        expect(BEAN.isThreadAllocatedMemorySupported(), "allocation counting is supported");
        theGarbagePathAllocatesOnEveryTick();
        theSteadyPathAllocatesNothing();
        bothPathsGiveTheSameAnswer();
        theSumsOnTheSlides();
        System.out.println("garbage: ok");
    }

    static void theGarbagePathAllocatesOnEveryTick() {
        long bytes = allocatedBy(GARBAGE::garbage, CALLS);
        expect(bytes >= 16L * CALLS,
            "one million calls allocated " + bytes + " bytes, fewer than one object a call");
    }

    static void theSteadyPathAllocatesNothing() {
        allocatedBy(STEADY::steady, 200_000);
        long bytes = allocatedBy(STEADY::steady, CALLS);
        expect(bytes < 16 * 1024, "one million calls allocated " + bytes + " bytes");
    }

    static void bothPathsGiveTheSameAnswer() {
        TickPath path = new TickPath();
        expect(path.garbage(5025, 100) == 5125, "the garbage path adds price and quantity");
        expect(path.steady(5025, 100) == 5125, "the steady path adds price and quantity");
    }

    /** The numbers of the slides, as the slides say them. */
    static void theSumsOnTheSlides() {
        long bytesPerTick = 100;
        long ticksPerSecond = 100_000;
        long garbagePerSecond = bytesPerTick * ticksPerSecond;
        expect(garbagePerSecond == 10_000_000, "10 MB of garbage a second");
        long session = 6 * 3600 + 30 * 60;
        expect(session == 23_400, "a session of 6.5 hours is 23,400 seconds");
        expect(garbagePerSecond * session == 234_000_000_000L, "234 GB for the session");
        expect(1_000L * session == 23_400_000L, "a thousand bytes a second is 23.4 MB a session");
        expect(300 / 5 == 60, "300 MB at 5 MB a second fills in 60 seconds");
        expect(session / 60 == 390, "390 collections in a session");
        expect(60_000 / 20 == 3_000, "20 ms in each 60 seconds is 1 order in 3,000");
        expect(1_000 / 20 == 50, "1 ms is 50 times 20 microseconds");
        expect(1_000 / 3 == 333, "1 ms is 333 times 3 microseconds");
        expect(20_000 / 20 == 1_000, "20 ms is 1,000 times 20 microseconds");
    }
}
