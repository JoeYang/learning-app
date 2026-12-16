package lowlatency.collector;

import java.lang.management.ManagementFactory;

/**
 * Runs every behaviour that the slides of session 21 claim of the code. It asserts no time, and it
 * passes with any collector, since the slides tell the reader to try several.
 */
public final class Check {
    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) {
        theGuardNamesTheCollector();
        theGuardCountsCollections();
        theRoomOfTheGateway();
        theRoomIsHeldToItsLimits();
        System.out.println("collector: ok");
    }

    static void theGuardNamesTheCollector() {
        for (var gc : Guard.beans()) {
            Guard.require(gc.getName());
            Guard.require(gc.getName().substring(0, 2));
        }
        try {
            Guard.require("No such collector");
        } catch (IllegalStateException e) {
            expect(e.getMessage().endsWith("No such collector"), "it says what is missing");
            return;
        }
        throw new AssertionError("a wrong collector was accepted");
    }

    static void theGuardCountsCollections() {
        long before = Guard.collections();
        System.gc();
        long after = Guard.collections();
        expect(before >= 0 && after >= before, "the count never goes back");
        expect(after > before || neverCollects(), "one more");
    }

    /** Epsilon has no collections, and one flag makes the JVM ignore the request above. */
    private static boolean neverCollects() {
        return Guard.beans().stream().allMatch(gc -> gc.getName().startsWith("Epsilon"))
            || ManagementFactory.getRuntimeMXBean().getInputArguments()
                .contains("-XX:+DisableExplicitGC");
    }

    /** The sum of the slide on room, with 600 MB alive. */
    static void theRoomOfTheGateway() {
        long mb = 1_000_000;
        expect(Room.duringCycle(400 * mb, 0.5) == 200 * mb, "200 MB come during one cycle");
        expect(Room.fits(1_000 * mb, 600 * mb, 400 * mb, 0.5), "twice that, beyond what is alive");
        expect(!Room.fits(999 * mb, 600 * mb, 400 * mb, 0.5), "and not a megabyte less");
        expect(!Room.fits(1_000 * mb - 1, 600 * mb, 400 * mb, 0.5), "nor a byte less");
        for (int heap : new int[] {999, 1_000}) {
            boolean stalled = stalls(heap, 600, 200);
            boolean fits = Room.fits(heap * mb, 600 * mb, 400 * mb, 0.5);
            expect(stalled != fits, heap + " MB, step by step");
        }
    }

    /** Cycles that follow each other, in megabytes: what came during one is freed by the next. */
    private static boolean stalls(int heap, int live, int perCycle) {
        int old = 0;
        for (int cycle = 0; cycle < 10; cycle++) {
            if (live + old + perCycle > heap) {
                return true;
            }
            old = perCycle;
        }
        return false;
    }

    static void theRoomIsHeldToItsLimits() {
        expect(Room.duringCycle(0, 5) == 0 && Room.duringCycle(5, 0) == 0, "nothing comes");
        expect(Room.duringCycle(1, 0.1) == 1, "a part of a byte is a byte");
        for (double bad : new double[] {-1, Double.NaN}) {
            try {
                Room.duringCycle(1, bad);
            } catch (IllegalArgumentException e) {
                continue;
            }
            throw new AssertionError("a cycle of " + bad + " seconds");
        }
    }
}
