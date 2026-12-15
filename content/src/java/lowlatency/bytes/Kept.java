package lowlatency.bytes;

import java.lang.foreign.MemorySegment;

/** The case of a flyweight kept on a receive buffer, which the next read fills again. */
final class Kept {
    private Kept() {}

    /** The next read: the next tick lands on the same bytes. */
    static void refill(MemorySegment buf) {
        new TickView().wrap(buf, 0).set(5031, 100, 4001);
    }

    static long keptRead(MemorySegment buf) {
        TickView last = new TickView();
        // snippet:kept
        last.wrap(buf, 0);
        refill(buf);
        return last.price();
        // end-snippet:kept
    }
}
