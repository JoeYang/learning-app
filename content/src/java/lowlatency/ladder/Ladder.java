package lowlatency.ladder;

/**
 * The bids of one instrument as an array: the price, less a base, is the slot. Prices are whole
 * ticks. One bit for each slot says that the level is live. Prices outside the window go to a
 * sorted map. It belongs to one thread.
 */
final class Ladder {
    /** No price: the book is empty. */
    static final long NONE = Long.MIN_VALUE;

    private final int slots;
    private final long[] size;
    private final long[] live;
    private final Far far = new Far();
    private long base;
    /** The highest live slot, or -1. */
    private int top = -1;

    /** The number of slots must be a multiple of 64, the bits of one word. */
    Ladder(long base, int slots) {
        if (slots <= 0 || slots % 64 != 0) {
            throw new IllegalArgumentException(slots + " slots are no whole number of words");
        }
        this.base = base;
        this.slots = slots;
        size = new long[slots];
        live = new long[slots / 64];
    }

    // snippet:add
    void add(long price, long qty) {
        positive(qty);
        long i = price - base;
        if (i < 0 || i >= slots) {
            far.add(price, qty);
            return;
        }
        size[(int) i] += qty;
        mark((int) i);
    }
    // end-snippet:add

    /** A level of nothing would be live, and could be the best price. */
    static void positive(long qty) {
        if (qty <= 0) {
            throw new IllegalArgumentException("no quantity: " + qty);
        }
    }

    private void mark(int i) {
        live[i >> 6] |= 1L << i;
        if (i > top) {
            top = i;
        }
    }

    /** Takes quantity off a level. The level is gone when nothing is left on it. */
    void take(long price, long qty) {
        positive(qty);
        long i = price - base;
        if (i < 0 || i >= slots) {
            far.take(price, qty);
            return;
        }
        int slot = (int) i;
        if (qty > size[slot]) {
            throw new IllegalArgumentException("only " + size[slot] + " at " + price);
        }
        size[slot] -= qty;
        if (size[slot] == 0) {
            live[slot >> 6] &= ~(1L << slot);
            if (slot == top) {
                top = below(slot);
            }
        }
    }

    /** The next live slot under this one, or -1. Each word holds 64 slots. */
    // snippet:below
    int below(int i) {
        int w = i >> 6;
        long bits = live[w];
        bits &= (1L << i) - 1;
        while (bits == 0 && --w >= 0)
            bits = live[w];
        if (bits == 0)
            return -1;
        return w * 64 + highest(bits);
    }
    // end-snippet:below

    /** The place of the highest bit that is set. */
    private static int highest(long bits) {
        return 63 - Long.numberOfLeadingZeros(bits);
    }

    /** The same search with no bits: it reads every slot on the way. */
    int scanBelow(int i) {
        int s = i - 1;
        while (s >= 0 && size[s] == 0) {
            s--;
        }
        return s;
    }

    long sizeAt(long price) {
        long i = price - base;
        return i < 0 || i >= slots ? far.sizeAt(price) : size[(int) i];
    }

    /** The best bid. A price above the window beats the ladder, and one below it comes last. */
    long best() {
        long farBest = far.best();
        if (top < 0 || farBest >= base + slots) {
            return farBest;
        }
        return base + top;
    }

    /** Whether the best bid is one of the ladder's own levels. */
    boolean bestIsInside() {
        return top >= 0 && far.best() < base + slots;
    }

    /** Levels that sit outside the window. */
    int farLevels() {
        return far.levels();
    }

    /** Moves the window up by some words of 64 slots, or down if negative. Not for every tick. */
    void shift(int words) {
        long from = base;
        base += words * 64L;
        for (int i = words > 0 ? 0 : slots - 1; i >= 0 && i < slots; i += words > 0 ? 1 : -1) {
            long moved = size[i];
            if (moved != 0) {
                size[i] = 0;
                live[i >> 6] &= ~(1L << i);
                add(from + i, moved);
            }
        }
        top = -1;
        for (int w = live.length - 1; w >= 0 && top < 0; w--) {
            if (live[w] != 0) {
                top = w * 64 + highest(live[w]);
            }
        }
        far.moveInto(this, base, base + slots);
    }
}
