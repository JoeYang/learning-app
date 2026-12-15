package lowlatency.hashmap;

import java.lang.management.ManagementFactory;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Runs every behaviour that the slides of session 14 claim of the code, and the sums of its
 * numbers. A failure throws, so the JVM exits 1. It asserts no time: a time is not stable.
 */
public final class Check {
    private Check() {}

    private static final com.sun.management.ThreadMXBean BEAN =
        (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
    /** More than any one entry, less than the smallest table that a growing map makes here. */
    private static final int A_TABLE = 4_000;

    /** A key whose hash code is given, as an identity hash is: not derived from the name. */
    private record Key(String name, int hash) {
        @Override
        public int hashCode() {
            return hash;
        }
    }

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) {
        expect(BEAN.isThreadAllocatedMemorySupported(), "allocation counting is supported");
        capacityIsNotEntries();
        aNewPutAllocatesANodeAndAKey();
        clearKeepsTheTable();
        orderFollowsTheHash();
        anEnumHashIsAnIdentityHash();
        anEnumMapKeepsTheDeclaredOrder();
        sums();
        System.out.println("hashmap: ok");
    }

    /** The puts, counted from 1, that made a new table, for a map that then holds the orders. */
    private static List<Integer> growthPuts(Map<Long, Order> map, int orders) {
        Long[] keys = new Long[orders];
        for (int i = 0; i < orders; i++) {
            keys[i] = 1_000L + i;
        }
        Order order = new Order(1, Side.BUY, 100);
        long[] bytes = new long[orders];
        for (int i = 0; i < orders; i++) {
            long before = BEAN.getCurrentThreadAllocatedBytes();
            map.put(keys[i], order);
            bytes[i] = BEAN.getCurrentThreadAllocatedBytes() - before;
        }
        List<Integer> grew = new ArrayList<>();
        for (int i = 0; i < orders; i++) {
            if (bytes[i] > A_TABLE) {
                grew.add(i + 1);
            }
        }
        return grew;
    }

    static void capacityIsNotEntries() {
        growthPuts(Maps.grows(), 1_000);
        List<Integer> grows = growthPuts(Maps.grows(), 1_000);
        expect(grows.equals(List.of(1, 769)), "a table at the first put, a bigger one at " + grows);
        List<Integer> ready = growthPuts(Maps.ready(), 1_000);
        expect(ready.equals(List.of(1)), "one table, at the first put: " + ready);
        List<Integer> question = growthPuts(new HashMap<>(2_048), 2_000);
        expect(question.equals(List.of(1, 1_537)), "2,048 slots grow past 1,536: " + question);
    }

    static void aNewPutAllocatesANodeAndAKey() {
        int n = 100_000;
        Map<Long, Order> map = new HashMap<>(1 << 18);
        Order order = new Order(1, Side.BUY, 100);
        map.put(0L, order);
        long before = BEAN.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < n; i++) {
            map.put(1_000L + i, order);
        }
        long each = (BEAN.getCurrentThreadAllocatedBytes() - before) / n;
        expect(each >= 40 && each <= 64, "a node and a boxed key for each new order: " + each);
    }

    /** A cleared map takes as many orders again without a new table, so the table was kept. */
    static void clearKeepsTheTable() {
        Map<Long, Order> map = Maps.grows();
        growthPuts(map, 1_000);
        map.clear();
        expect(map.isEmpty(), "no entry is left");
        expect(growthPuts(map, 1_000).isEmpty(), "and no put made a table again");
    }

    /** The same two names give two orders when their hash codes differ from run to run. */
    static void orderFollowsTheHash() {
        Map<Key, Integer> first = new HashMap<>();
        first.put(new Key("BUY", 1), 0);
        first.put(new Key("SELL", 2), 0);
        Map<Key, Integer> second = new HashMap<>();
        second.put(new Key("BUY", 2), 0);
        second.put(new Key("SELL", 1), 0);
        expect(names(first).equals(List.of("BUY", "SELL")), "one run: " + names(first));
        expect(names(second).equals(List.of("SELL", "BUY")), "another run: " + names(second));
    }

    private static List<String> names(Map<Key, Integer> map) {
        return map.keySet().stream().map(Key::name).toList();
    }

    static void anEnumHashIsAnIdentityHash() {
        for (Side side : Side.values()) {
            expect(side.hashCode() == System.identityHashCode(side), side + " has an identity hash");
        }
    }

    static void anEnumMapKeepsTheDeclaredOrder() {
        List<Order> sent = new ArrayList<>();
        CancelAll desk = new CancelAll(sent::add);
        Map<Side, List<Order>> live = desk.safeMap();
        live.put(Side.SELL, List.of(new Order(2, Side.SELL, 100)));
        live.put(Side.BUY, List.of(new Order(1, Side.BUY, 100)));
        desk.cancelAll(live);
        expect(sent.stream().map(Order::id).toList().equals(List.of(1L, 2L)),
            "buys go first, though the sell was put first: " + sent);
    }

    static void sums() {
        expect(32 + 24 == 56, "a node and a boxed key");
        expect(100_000L * 56 == 5_600_000, "100,000 new orders a second: 5.6 MB");
        expect(1_024 * 3 / 4 == 768 && 2_048 * 3 / 4 == 1_536, "three quarters of the table");
        expect(2_048 * 3 / 4 >= 1_000, "a table of 2,048 holds 1,000 orders");
        expect(19_000 / 20 == 950, "19 ms is 950 budgets of 20 microseconds");
        expect(100_000 * 19 / 1_000 == 1_900, "ticks that arrive in 19 ms");
    }
}
