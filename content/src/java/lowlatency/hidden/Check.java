package lowlatency.hidden;

import java.util.ArrayList;
import java.util.List;
import java.util.function.LongSupplier;

/**
 * Runs every behaviour that the slides of session 15 claim of the code. A failure throws, so the
 * JVM exits 1. It asserts bytes only where no compiler can remove them, or where there are none.
 */
public final class Check {
    private Check() {}

    /** What the thread's allocation counter may be off by, in bytes. */
    private static final int SLACK = 16 * 1024;
    private static final Proof PROOF = new Proof();
    private static LongSupplier kept;
    private static Throwable caught;
    private static Side[] copy;

    /** One step of some work, called with the number of the call. */
    private interface Work {
        void run(int i);
    }

    /** An exception that records no stack trace: the last argument says so. */
    private static final class Quiet extends RuntimeException {
        private static final long serialVersionUID = 1L;

        Quiet() {
            super("bad field", null, false, false);
        }
    }

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    /** The bytes of one call of the work, as a mean over many, after a first round. */
    private static double each(Work work) {
        int n = 50_000;
        for (int i = 0; i < n; i++) {
            work.run(i);
        }
        long before = Proof.allocated();
        for (int i = 0; i < n; i++) {
            work.run(i);
        }
        return (Proof.allocated() - before) / (double) n;
    }

    public static void main(String[] args) {
        coldMessagesPayForEveryLine();
        valuesIsAFreshCopy();
        aLambdaThatCapturesIsANewObject();
        anExceptionCostsMoreThanAQuietOne();
        bothHandlersDoTheSameWork();
        theNoisyHandlerAllocatesAndTheCleanOneDoesNot();
        aGuardedLogStillLogs();
        smallIdsHideTheBox();
        System.out.println("hidden: ok");
    }

    /**
     * Runs first, while the code is cold. The copied list, the argument array, the box, the
     * iterator and the lambda are all made: 128 bytes a message, and fewer with other settings.
     */
    static void coldMessagesPayForEveryLine() {
        int messages = 100;
        long[] heard = new long[2];
        long noisy = PROOF.firstBytes(new NoisyHandler(new Log(), listeners(heard)), 1_000, messages);
        long clean = PROOF.firstBytes(new CleanHandler(new Log(), listeners(heard)), 1_000, messages);
        expect(noisy >= 100L * messages, "the noisy handler, cold, allocated " + noisy);
        expect(clean == 0, "the clean handler, cold, allocated " + clean);
    }

    static void valuesIsAFreshCopy() {
        expect(Side.values() != Side.values(), "two calls, two arrays");
        expect(each(i -> copy = Side.values()) >= 16, "each call allocates");
        expect(Side.ALL[1] == Side.SELL && Side.ALL.length == Side.values().length, "same content");
    }

    static void aLambdaThatCapturesIsANewObject() {
        expect(each(i -> kept = () -> i + 1L) >= 8, "a lambda that captures is a new object");
        expect(each(i -> kept = () -> 1L) < 1, "one that captures nothing is made once");
    }

    static void anExceptionCostsMoreThanAQuietOne() {
        double full = each(i -> caught = new RuntimeException("bad field"));
        double quiet = each(i -> caught = new Quiet());
        expect(new Quiet().getStackTrace().length == 0, "the quiet one records no stack");
        expect(new RuntimeException().getStackTrace().length > 0, "the usual one does");
        expect(full > 3 * quiet, "the stack trace is most of the bytes: " + full + ", " + quiet);
    }

    private static List<Listener> listeners(long[] heard) {
        List<Listener> list = new ArrayList<>();
        list.add((side, id) -> heard[side.ordinal()] += id);
        return list;
    }

    static void bothHandlersDoTheSameWork() {
        long[] a = new long[2];
        long[] b = new long[2];
        NoisyHandler noisy = new NoisyHandler(new Log(), listeners(a));
        CleanHandler clean = new CleanHandler(new Log(), listeners(b));
        for (int i = 0; i < 10; i++) {
            noisy.onOrder(i & 1, 1_000 + i);
            clean.onOrder(i & 1, 1_000 + i);
        }
        expect(a[0] == b[0] && a[1] == b[1] && a[0] > 0, "the listeners heard the same orders");
        expect(noisy.runTimer() == 1_009 && clean.runTimer() == 1_009, "the last id expires");
    }

    static void theNoisyHandlerAllocatesAndTheCleanOneDoesNot() {
        long[] heard = new long[2];
        long noisy = PROOF.bytes(new NoisyHandler(new Log(), listeners(heard)), 1_000);
        long clean = PROOF.bytes(new CleanHandler(new Log(), listeners(heard)), 1_000);
        // The copied array and the stored lambda are kept by no compiler trick: 16 bytes at least each.
        expect(noisy >= 32L * Proof.calls(), "the noisy handler allocated " + noisy);
        expect(clean < SLACK, "the clean handler allocated " + clean);
    }

    static void aGuardedLogStillLogs() {
        Log log = new Log();
        CleanHandler clean = new CleanHandler(log, List.of());
        clean.onOrder(0, 1_000);
        expect(log.lines() == 0, "debug is off: no line");
        log.level(true);
        clean.onOrder(0, 1_000);
        expect(log.lines() > 0, "debug is on: a line");
    }

    /** A handler that keeps the boxed id: the box is free up to 127 and an object above. */
    static void smallIdsHideTheBox() {
        Long[] last = new Long[1];
        Handler keepsTheBox = (side, id) -> last[0] = id;
        long small = PROOF.bytesOfOneId(keepsTheBox, 100);
        long large = PROOF.bytesOfOneId(keepsTheBox, 1_000_000);
        expect(last[0] == 1_000_000L, "the last id was kept");
        expect(small < SLACK, "id 100 allocated " + small);
        expect(large >= 16L * Proof.calls(), "id 1,000,000 allocated " + large);
    }
}
