package lowlatency.probing;

/**
 * A model of an open-addressing map from order id to order: the entries sit in two arrays, and a
 * lookup walks forward from its first slot. A null value marks an empty slot. It never grows. A
 * real one is a library's work.
 */
final class LongMap<V> {
    /** How an id picks its first slot. */
    enum Mixing {
        /** The low bits of the id, as they are. */
        NONE,
        /** The id is scrambled first, so that every bit of it counts. */
        MIXED
    }

    private final long[] keys;
    private final V[] values;
    private final int mask;
    private final Mixing mixing;
    private int size;

    /** The capacity must be a power of two. One slot stays empty, so a walk always ends. */
    @SuppressWarnings("unchecked")
    LongMap(int capacity, Mixing mixing) {
        if (capacity < 2 || Integer.bitCount(capacity) != 1) {
            throw new IllegalArgumentException("capacity " + capacity + " is no power of two");
        }
        keys = new long[capacity];
        values = (V[]) new Object[capacity];
        mask = capacity - 1;
        this.mixing = mixing;
    }

    private int slot(long key) {
        if (mixing == Mixing.NONE) {
            return (int) key & mask;
        }
        return (int) ((key * 0x9E3779B97F4A7C15L) >>> 32) & mask;
    }

    // snippet:get
    V get(long key) {
        int i = slot(key);
        while (values[i] != null) {
            if (keys[i] == key)
                return values[i];
            i = (i + 1) & mask;
        }
        return null;  // an empty slot
    }
    // end-snippet:get

    void put(long key, V value) {
        if (value == null) {
            throw new IllegalArgumentException("null marks an empty slot");
        }
        int i = find(key);
        if (values[i] == null) {
            if (size + 1 == keys.length) {
                throw new IllegalStateException("map full");
            }
            size++;
        }
        keys[i] = key;
        values[i] = value;
    }

    /** The slot of the key, or the empty slot where its walk ends. */
    private int find(long key) {
        int i = slot(key);
        while (values[i] != null && keys[i] != key) {
            i = (i + 1) & mask;
        }
        return i;
    }

    /** How many slots a lookup of this key reads. */
    int slotsRead(long key) {
        return ((find(key) - slot(key)) & mask) + 1;
    }

    /** The mistake of the case: it empties the slot and moves nothing. */
    void blank(long key) {
        int i = find(key);
        if (values[i] != null) {
            values[i] = null;
            size--;
        }
    }

    /** Removes the key and shifts later entries of the run back, so that no walk meets a hole. */
    void remove(long key) {
        int hole = find(key);
        if (values[hole] == null) {
            return;
        }
        values[hole] = null;
        size--;
        for (int i = (hole + 1) & mask; values[i] != null; i = (i + 1) & mask) {
            // The entry may move back to the hole only if its own first slot is not after the hole.
            int walked = (i - slot(keys[i])) & mask;
            int toHole = (i - hole) & mask;
            if (walked >= toHole) {
                keys[hole] = keys[i];
                values[hole] = values[i];
                values[i] = null;
                hole = i;
            }
        }
    }

    int size() {
        return size;
    }
}
