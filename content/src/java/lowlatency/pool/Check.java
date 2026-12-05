package lowlatency.pool;

import java.lang.management.ManagementFactory;

/**
 * Runs every behaviour that the slides of session 1 claim. A failure throws, so the JVM exits 1.
 */
public final class Check {
    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    static void expectThrows(String what, String expected, Runnable action) {
        try {
            action.run();
        } catch (IllegalStateException e) {
            String got = String.valueOf(e.getMessage());
            expect(got.contains(expected), what + ": wrong message " + got);
            return;
        }
        throw new AssertionError(what + ": nothing was thrown");
    }

    private static ObjectPool<PooledOrder> pool(int size) {
        PooledOrder[] all = new PooledOrder[size];
        for (int i = 0; i < size; i++) {
            all[i] = new PooledOrder();
        }
        return new ObjectPool<>(all);
    }

    public static void main(String[] args) {
        resetsOnRelease();
        comesBackLastInFirstOut();
        exhaustionAndLeaks();
        doubleRelease();
        useAfterRelease();
        staleReferenceAfterReacquire();
        noAllocationOnTheHotPath();
        System.out.println("pool: ok");
    }

    static void resetsOnRelease() {
        ObjectPool<PooledOrder> pool = pool(2);
        PooledOrder order = pool.acquire();
        order.set(7, 1050, 300);
        order.attach("a big message");
        pool.release(order);
        PooledOrder again = pool.acquire();
        expect(again == order, "the same object comes back");
        expect(again.id() == 0, "the id was reset");
        expect(again.priceTicks() == 0, "the price was reset");
        expect(again.quantity() == 0, "the quantity was reset");
        expect(again.attachment() == null, "the reference was dropped");
    }

    static void comesBackLastInFirstOut() {
        ObjectPool<PooledOrder> pool = pool(3);
        PooledOrder a = pool.acquire();
        PooledOrder b = pool.acquire();
        pool.release(a);
        pool.release(b);
        expect(pool.acquire() == b, "the last released comes back first");
        expect(pool.acquire() == a, "then the one before it");
    }

    static void exhaustionAndLeaks() {
        ObjectPool<PooledOrder> pool = pool(2);
        PooledOrder first = pool.acquire();
        pool.acquire();
        expect(pool.outstanding() == 2, "two are out");
        expectThrows("an empty pool", "pool exhausted", pool::acquire);
        expectThrows("a leak", "2 objects were never released", pool::requireNoneOutstanding);
        pool.release(first);
        expect(pool.outstanding() == 1, "one is still out");
    }

    static void doubleRelease() {
        ObjectPool<PooledOrder> pool = pool(2);
        PooledOrder order = pool.acquire();
        pool.release(order);
        expectThrows("a double release", "double release", () -> pool.release(order));
        expect(pool.outstanding() == 0, "the double release put nothing in the pool");
    }

    static void useAfterRelease() {
        ObjectPool<PooledOrder> pool = pool(1);
        PooledOrder order = pool.acquire();
        order.set(1, 2, 3);
        pool.release(order);
        expectThrows("a read after release", "use after release", order::id);
        expectThrows("a write after release", "use after release", () -> order.set(9, 9, 9));
    }

    /** The flag cannot see a stale reference once the object has been acquired again. */
    static void staleReferenceAfterReacquire() {
        ObjectPool<PooledOrder> pool = pool(1);
        PooledOrder stale = pool.acquire();
        pool.release(stale);
        PooledOrder owner = pool.acquire();
        owner.set(42, 1, 1);
        expect(stale == owner, "the stale reference is the live object");
        expect(stale.id() == 42, "and the guard cannot tell the two holders apart");
    }

    static void noAllocationOnTheHotPath() {
        com.sun.management.ThreadMXBean bean =
            (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
        expect(bean.isThreadAllocatedMemorySupported(), "allocation counting is supported");
        ObjectPool<PooledOrder> pool = pool(8);
        long sink = 0;
        for (int i = 0; i < 200_000; i++) {
            sink += cycle(pool, i);
        }
        long before = bean.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < 2_000_000; i++) {
            sink += cycle(pool, i);
        }
        long allocated = bean.getCurrentThreadAllocatedBytes() - before;
        expect(sink != 0, "the loop ran");
        expect(allocated < 16 * 1024,
            "2,000,000 acquire and release cycles allocated " + allocated + " bytes");
        expect(pool.outstanding() == 0, "everything was released");
    }

    private static long cycle(ObjectPool<PooledOrder> pool, int i) {
        PooledOrder order = pool.acquire();
        order.set(i, 1000 + (i & 7), 100);
        long result = order.id() + order.priceTicks();
        pool.release(order);
        return result;
    }
}
