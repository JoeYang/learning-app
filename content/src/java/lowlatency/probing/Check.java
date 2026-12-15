package lowlatency.probing;

import java.util.HashMap;
import java.util.Map;
import java.util.SplittableRandom;

/**
 * Runs every behaviour that the slides of session 16 claim of the code, and counts the slots that
 * a lookup reads. A failure throws, so the JVM exits 1. It counts; it never times.
 */
public final class Check {
    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    private static void near(double want, double got, double by, String what) {
        expect(Math.abs(want - got) <= by, what + ": wanted about " + want + ", got " + got);
    }

    public static void main(String[] args) {
        findsWalksAndMisses();
        refusesWhatItCannotHold();
        blankingLosesAnOrder();
        removeMatchesAStandardMap();
        slotsReadByLoad();
        idsWithEqualLowBits();
        sums();
        System.out.println("probing: ok");
    }

    static void findsWalksAndMisses() {
        LongMap<String> map = new LongMap<>(8, LongMap.Mixing.NONE);
        map.put(1, "a");
        map.put(9, "b");
        map.put(1, "c");
        expect("c".equals(map.get(1)) && "b".equals(map.get(9)), "a put overwrites and walks");
        expect(map.slotsRead(1) == 1 && map.slotsRead(9) == 2, "9 sits one slot further");
        expect(map.get(17) == null && map.slotsRead(17) == 3, "a miss walks to an empty slot");
        expect(map.size() == 2, "two orders");
    }

    static void refusesWhatItCannotHold() {
        LongMap<String> map = new LongMap<>(2, LongMap.Mixing.NONE);
        map.put(1, "a");
        throwsOn(() -> map.put(2, "b"), "a full map");
        throwsOn(() -> map.put(1, null), "a null value");
        throwsOn(() -> new LongMap<String>(1_000, LongMap.Mixing.NONE), "1,000 slots");
        expect("a".equals(map.get(1)) && map.size() == 1, "and nothing changed");
    }

    private static void throwsOn(Runnable work, String what) {
        try {
            work.run();
        } catch (IllegalStateException | IllegalArgumentException e) {
            return;
        }
        throw new AssertionError(what + " was accepted");
    }

    static void blankingLosesAnOrder() {
        LongMap<String> broken = new LongMap<>(8, LongMap.Mixing.NONE);
        expect(LostOrder.lookup(broken) == null, "order 9 is lost");
        expect(broken.size() == 1, "though the map still counts it");
        LongMap<String> map = new LongMap<>(8, LongMap.Mixing.NONE);
        map.put(1, "buy 300");
        map.put(9, "sell 100");
        map.remove(1);
        expect("sell 100".equals(map.get(9)), "a shift keeps order 9");
        expect(map.slotsRead(9) == 1, "and moved it back to its first slot");
    }

    /** Churn on few slots, so that runs wrap and cross: every answer equals a standard map's. */
    static void removeMatchesAStandardMap() {
        SplittableRandom random = new SplittableRandom(14);
        for (LongMap.Mixing mixing : LongMap.Mixing.values()) {
            LongMap<Integer> map = new LongMap<>(64, mixing);
            Map<Long, Integer> want = new HashMap<>();
            for (int step = 0; step < 200_000; step++) {
                long key = random.nextInt(200);
                if (want.size() < 55 && random.nextBoolean()) {
                    map.put(key, step);
                    want.put(key, step);
                } else {
                    map.remove(key);
                    want.remove(key);
                }
                long probe = random.nextInt(200);
                Integer expected = want.get(probe);
                Integer got = map.get(probe);
                expect(expected == null ? got == null : expected.equals(got), "key " + probe);
                expect(map.size() == want.size(), "the sizes agree");
            }
        }
    }

    /** The table of the slide: slots read by a hit and by a miss, at four loads. */
    static void slotsReadByLoad() {
        double[][] rows = {{0.50, 1.5, 2.5}, {0.65, 1.9, 4.6}, {0.75, 2.5, 8.5}, {0.90, 5.5, 50}};
        int capacity = 1 << 20;
        for (double[] row : rows) {
            SplittableRandom random = new SplittableRandom(7);
            LongMap<String> map = new LongMap<>(capacity, LongMap.Mixing.MIXED);
            int n = (int) (capacity * row[0]);
            long[] keys = new long[n];
            for (int i = 0; i < n; i++) {
                keys[i] = random.nextLong();
                map.put(keys[i], "x");
            }
            long hits = 0;
            long misses = 0;
            for (int i = 0; i < n; i++) {
                hits += map.slotsRead(keys[i]);
                misses += map.slotsRead(random.nextLong());
            }
            near(row[1], hits / (double) n, 0.1 * row[1], "a hit at load " + row[0]);
            near(row[2], misses / (double) n, 0.1 * row[2], "a miss at load " + row[0]);
        }
    }

    /** The case: 500 ids, each a multiple of 1,024, in a table of 1,024 slots. */
    static void idsWithEqualLowBits() {
        expect(worst(LongMap.Mixing.NONE) == 500, "unmixed, the last one walks past all others");
        near(250.5, mean(LongMap.Mixing.NONE), 0.001, "unmixed, the mean");
        expect(mean(LongMap.Mixing.MIXED) < 1.5, "mixed, the mean: " + mean(LongMap.Mixing.MIXED));
    }

    private static LongMap<String> patterned(LongMap.Mixing mixing) {
        LongMap<String> map = new LongMap<>(1_024, mixing);
        for (long i = 1; i <= 500; i++) {
            map.put(i * 1_024, "x");
        }
        return map;
    }

    private static double mean(LongMap.Mixing mixing) {
        LongMap<String> map = patterned(mixing);
        long total = 0;
        for (long i = 1; i <= 500; i++) {
            total += map.slotsRead(i * 1_024);
        }
        return total / 500.0;
    }

    private static int worst(LongMap.Mixing mixing) {
        LongMap<String> map = patterned(mixing);
        int worst = 0;
        for (long i = 1; i <= 500; i++) {
            worst = Math.max(worst, map.slotsRead(i * 1_024));
        }
        return worst;
    }

    static void sums() {
        expect((int) (1_024 * 0.65f) == 665, "1,024 slots at 0.65 hold 665: the next one grows it");
        expect(1_024 % 8 == 0 && (1 & 7) == (9 & 7), "1 and 9 share a slot of 8");
    }
}
