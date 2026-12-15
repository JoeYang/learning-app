package lowlatency.hidden;

import java.lang.management.ManagementFactory;

/** The test that a handler allocates nothing: the thread's own count of bytes, around many calls. */
final class Proof {
    private static final com.sun.management.ThreadMXBean BEAN =
        (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
    private static final int N = 100_000;

    static long allocated() {
        return BEAN.getCurrentThreadAllocatedBytes();
    }

    /** The first order id is the caller's: ids up to 127 come from the cache of boxed numbers. */
    // snippet:proof
    long bytes(Handler h, long id) {
        run(h, id);  // warm up
        long before = allocated();
        run(h, id);
        return allocated() - before;
    }

    void run(Handler h, long id) {
        for (int i = 0; i < N; i++)
            h.onOrder(i & 1, id + i);
    }
    // end-snippet:proof

    /** The same test on one small id, sent again and again: what a careless test would do. */
    long bytesOfOneId(Handler h, long id) {
        long before = allocated();
        for (int i = 0; i < N; i++) {
            h.onOrder(i & 1, id);
        }
        return allocated() - before;
    }

    /** The bytes of the first messages in a fresh program, which no compiler has touched yet. */
    long firstBytes(Handler h, long id, int messages) {
        h.onOrder(0, id);  // classes are loaded on first use, and lambdas linked
        long before = allocated();
        for (int i = 1; i <= messages; i++) {
            h.onOrder(i & 1, id + i);
        }
        return allocated() - before;
    }

    static int calls() {
        return N;
    }
}
