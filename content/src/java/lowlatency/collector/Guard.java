package lowlatency.collector;

import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.util.List;

/** What a process can say about its own collector: which one it got, and how often it ran. */
final class Guard {
    private Guard() {}

    static List<GarbageCollectorMXBean> beans() {
        return ManagementFactory.getGarbageCollectorMXBeans();
    }

    // snippet:require
    static void require(String name) {
        for (var gc : beans())
            if (gc.getName()
                    .startsWith(name))
                return;
        throw new IllegalStateException(
            "this JVM does not run "
                + name);
    }
    // end-snippet:require

    /** The collections since the start. On an engine it must not move between open and close. */
    static long collections() {
        long n = 0;
        for (var gc : beans()) {
            n += Math.max(0, gc.getCollectionCount());
        }
        return n;
    }
}
