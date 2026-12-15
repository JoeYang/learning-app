package lowlatency.ladder;

import java.lang.management.ManagementFactory;
import java.util.Map;
import java.util.TreeMap;

/** Runs every behaviour that the slides of session 18 claim of the code. It asserts no time. */
public final class Check {
    private Check() {}

    private static final com.sun.management.ThreadMXBean BEAN =
        (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
    /** What the thread's allocation counter may be off by, in bytes. */
    private static final int SLACK = 16 * 1024;

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) {
        aPriceIsAnIndex();
        theLadderAgreesWithASortedMap();
        bothSearchesFindTheSameLevel();
        theSearchFindsTheNearestOfMany();
        aPriceOutsideTheWindowGoesToTheFarLevels();
        aFarAwayPriceDoesNotWrapIntoTheWindow();
        theMaskTurnsOnePriceIntoAnother();
        badRequestsAreRefused();
        theLadderAllocatesNothingAndTheMapDoes();
        theSumsOfTheSlides();
        System.out.println("ladder: ok");
    }

    static void aPriceIsAnIndex() {
        Ladder bids = new Ladder(5_000, 1_024);
        bids.add(5_025, 300);
        bids.add(5_025, 200);
        bids.add(5_024, 100);
        expect(bids.sizeAt(5_025) == 500 && bids.sizeAt(5_024) == 100, "two levels");
        expect(bids.sizeAt(5_026) == 0 && bids.best() == 5_025, "the best bid is the highest");
        bids.take(5_025, 500);
        expect(bids.best() == 5_024, "the next best, when the best has gone");
        bids.take(5_024, 100);
        expect(bids.best() == Ladder.NONE, "an empty book has no best price");
    }

    /** 200,000 random changes and window moves, against a sorted map that covers every price. */
    static void theLadderAgreesWithASortedMap() {
        Ladder bids = new Ladder(10_000, 256);
        TreeMap<Long, Long> all = new TreeMap<>();
        long seed = 42;
        boolean wasFar = false;
        int inside = 0;
        for (int n = 0; n < 200_000; n++) {
            seed = seed * 6364136223846793005L + 1442695040888963407L;
            long price = 9_900 + (seed >>> 33) % 400;
            long qty = 1 + (seed >>> 20) % 50;
            if ((seed >>> 60) < 7) {
                bids.add(price, qty);
                all.merge(price, qty, Long::sum);
            } else {
                long there = all.getOrDefault(price, 0L);
                if (there > 0) {
                    bids.take(price, there);
                    all.remove(price);
                }
            }
            if (n % 1_000 == 999) {
                bids.shift((n / 1_000) % 4 < 2 ? 1 : -1);
            }
            wasFar |= bids.farLevels() > 0;
            inside += bids.bestIsInside() ? 1 : 0;
            expect(bids.best() == (all.isEmpty() ? Ladder.NONE : all.lastKey()), "best, step " + n);
            expect(bids.sizeAt(price) == all.getOrDefault(price, 0L), "size, step " + n);
        }
        for (Map.Entry<Long, Long> level : all.entrySet()) {
            expect(bids.sizeAt(level.getKey()) == level.getValue(), "level " + level);
        }
        expect(wasFar, "some levels were outside the window");
        expect(inside > 50_000 && inside < 200_000, "the best was inside " + inside + " times");
    }

    /** Every distance inside a window, and the edges of a word of 64. */
    static void bothSearchesFindTheSameLevel() {
        int slots = 1_024;
        for (int low = 0; low < slots; low += 13) {
            Ladder bids = new Ladder(0, slots);
            bids.add(low, 10);
            for (int i = 0; i < slots; i++) {
                int want = i > low ? low : -1;
                expect(bids.below(i) == want, "bits: under " + i + " with " + low);
                expect(bids.scanBelow(i) == want, "scan: under " + i + " with " + low);
            }
        }
    }

    /** Three live levels, two of them in one word of bits, then the best one goes. */
    static void theSearchFindsTheNearestOfMany() {
        Ladder bids = new Ladder(0, 128);
        for (int price : new int[] {3, 40, 100}) {
            bids.add(price, 10);
        }
        expect(bids.below(127) == 100 && bids.below(100) == 40, "from the top, then under 100");
        expect(bids.below(64) == 40 && bids.below(40) == 3, "over the edge of a word, and in it");
        expect(bids.below(3) == -1 && bids.best() == 100, "nothing under the last");
        bids.take(100, 10);
        expect(bids.best() == 40, "the next best is 40, not 3");
        bids.shift(1);
        expect(bids.best() == 40 && bids.farLevels() == 2, "40 and 3 are under the window now");
        bids.shift(-1);
        expect(bids.best() == 40 && bids.farLevels() == 0, "and back inside it");
        bids.take(40, 10);
        expect(bids.best() == 3, "the search still works after the moves");
    }

    static void aPriceOutsideTheWindowGoesToTheFarLevels() {
        Ladder bids = new Ladder(5_000, 1_024);
        bids.add(5_025, 100);
        bids.add(4_999, 7);
        expect(bids.farLevels() == 1 && bids.best() == 5_025, "below the window, and not the best");
        bids.add(6_024, 9);
        expect(bids.farLevels() == 2 && bids.best() == 6_024, "above the window, and the best");
        bids.shift(1);
        expect(bids.farLevels() == 2, "now 5,064 to 6,087: 6,024 came in, 5,025 went out");
        expect(bids.best() == 6_024 && bids.sizeAt(5_025) == 100, "nothing was lost");
    }

    /** A price whose distance does not fit in an int: cut before the test, it would be slot 25. */
    static void aFarAwayPriceDoesNotWrapIntoTheWindow() {
        Ladder bids = new Ladder(5_000, 1_024);
        long wild = 5_025 + (1L << 32);
        expect((int) (wild - 5_000) == 25, "cut to an int, it looks like slot 25");
        bids.add(wild, 1);
        expect(bids.sizeAt(5_025) == 0 && bids.sizeAt(wild) == 1, "tested as a long, it is far");
        bids.add(5_025, 4);
        bids.take(wild, 1);
        expect(bids.sizeAt(5_025) == 4 && bids.sizeAt(wild) == 0, "and so it is when it goes");
    }

    static void theMaskTurnsOnePriceIntoAnother() {
        Masked bids = new Masked(1_024);
        bids.add(6_049, 900);
        expect(6_049 - 5_025 == 1_024, "one whole window apart");
        expect(bids.sizeAt(5_025) == 900, "a size at a price that nobody bid");
        Ladder checked = new Ladder(5_000, 1_024);
        checked.add(6_049, 900);
        expect(checked.sizeAt(5_025) == 0, "the checked ladder keeps them apart");
    }

    static void badRequestsAreRefused() {
        refused(() -> new Ladder(0, 100), "a window of 100 slots");
        refused(() -> new Masked(1_000), "a mask of 1,000 slots");
        refused(() -> new Ladder(0, 64).take(5, 1), "more than the level holds");
        refused(() -> new Ladder(0, 64).take(500, 1), "more than a far level holds");
        for (long none : new long[] {0, -3}) {
            refused(() -> new Ladder(0, 64).add(5, none), "a level of " + none);
            refused(() -> new Ladder(0, 64).take(5, none), "a level less " + none);
            refused(() -> new Ladder(0, 64).add(500, none), "a far level of " + none);
            refused(() -> new Ladder(0, 64).take(500, none), "a far level less " + none);
        }
    }

    private static void refused(Runnable bad, String what) {
        try {
            bad.run();
        } catch (IllegalArgumentException e) {
            return;
        }
        throw new AssertionError("not refused: " + what);
    }

    /** A level comes and goes, again and again. */
    static void theLadderAllocatesNothingAndTheMapDoes() {
        int n = 100_000;
        Ladder bids = new Ladder(5_000, 4_096);
        bids.add(5_000, 1);
        TreeMap<Long, Long> map = new TreeMap<>();
        map.put(5_000L, 1L);
        long before = BEAN.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < n; i++) {
            long price = 6_000 + i % 2_000;
            bids.add(price, 5);
            bids.take(price, 5);
        }
        long ladder = BEAN.getCurrentThreadAllocatedBytes() - before;
        expect(ladder < SLACK, "the ladder allocated " + ladder);
        expect(bids.best() == 5_000, "every level has gone again");
        before = BEAN.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < n; i++) {
            long price = 6_000 + i % 2_000;
            map.put(price, 5L);
            map.remove(price);
        }
        long sorted = BEAN.getCurrentThreadAllocatedBytes() - before;
        expect(sorted > 32L * n, "the sorted map allocated " + sorted);
    }

    static void theSumsOfTheSlides() {
        expect(4_096 * 8 * 2 == 65_536, "two sides of 4,096 longs: 64 KB");
        expect(4_000L * 65_536 == 250L << 20, "4,000 instruments: 250 MB");
        expect(2_000_000 * 8 == 16_000_000, "two million slots on one side: 16 MB");
        expect(4_096 / 64 == 64, "4,096 levels are 64 words of bits");
        expect((5_000 + 63) / 64 == 79, "5,000 levels are 79 words");
    }
}
