package lowlatency.size;

import java.lang.management.ManagementFactory;
import java.util.function.Supplier;

/** Weighs an object with the JDK alone: the thread's own count of bytes, around many of them. */
final class Sizes {
    private static final com.sun.management.ThreadMXBean BEAN =
        (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
    private static final int N = 10_000;
    /** Every object is kept, so that the compiler cannot remove it. */
    private final Object[] kept = new Object[N];

    static long allocated() {
        return BEAN.getCurrentThreadAllocatedBytes();
    }

    /** Asks the supplier twice for each round: the first round pays for loading the class. */
    double of(Supplier<?> make) {
        bytes(make);
        return bytes(make);
    }

    // snippet:bytes
    double bytes(Supplier<?> make) {
        long before = allocated();
        for (int i = 0; i < N; i++)
            kept[i] = make.get();
        long after = allocated();
        return (after - before)
            / (double) N;
    }
    // end-snippet:bytes
}
