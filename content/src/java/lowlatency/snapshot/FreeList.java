package lowlatency.snapshot;

import java.util.concurrent.atomic.AtomicLong;

/**
 * The free slots of a pool that several threads share: a stack of slot numbers. The head is one
 * long. With `counted`, its upper half counts the changes, so a head that went away and came back
 * is not the same head. Without it, the stack has the fault of the second case.
 */
final class FreeList {
    static final int NONE = -1;
    private final int[] next;
    private final AtomicLong head;
    private final long step;

    FreeList(int slots, boolean counted) {
        next = new int[slots];
        for (int i = 0; i < slots; i++) {
            next[i] = i + 1 < slots ? i + 1 : NONE;
        }
        head = new AtomicLong(slots == 0 ? NONE & 0xffffffffL : 0);
        step = counted ? 1L << 32 : 0;
    }

    /** Takes a free slot, or NONE. */
    int take() {
        return take(() -> {});
    }

    /** As take, with a pause between the look at the stack and the swap. */
    int take(Runnable pause) {
        while (true) {
            long seen = head.get();
            int slot = (int) seen;
            if (slot == NONE) {
                return NONE;
            }
            int after = next[slot];
            pause.run();
            if (head.compareAndSet(seen, packed(seen, after))) {
                return slot;
            }
        }
    }

    void give(int slot) {
        while (true) {
            long seen = head.get();
            next[slot] = (int) seen;
            if (head.compareAndSet(seen, packed(seen, slot))) {
                return;
            }
        }
    }

    /** The slot in the lower half, and one more change in the upper. */
    private long packed(long seen, int slot) {
        return (seen & ~0xffffffffL) + step | slot & 0xffffffffL;
    }
}
