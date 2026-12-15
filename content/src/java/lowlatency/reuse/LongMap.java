package lowlatency.reuse;

/**
 * A model of a map with primitive keys: keys and values sit in arrays, so a put makes no entry
 * object and boxes nothing. It never grows and never removes. A real one is a library's work.
 */
final class LongMap {
    static final long MISSING = Long.MIN_VALUE;

    private final long[] keys;
    private final long[] values;
    private final boolean[] used;
    private final int mask;
    private int size;

    /** The capacity must be a power of two. One slot stays empty, so a lookup always ends. */
    LongMap(int capacity) {
        keys = new long[capacity];
        values = new long[capacity];
        used = new boolean[capacity];
        mask = capacity - 1;
    }

    void put(long key, long value) {
        int i = slot(key);
        while (used[i] && keys[i] != key) {
            i = (i + 1) & mask;
        }
        if (!used[i]) {
            if (size + 1 == keys.length) {
                throw new IllegalStateException("map full");
            }
            used[i] = true;
            keys[i] = key;
            size++;
        }
        values[i] = value;
    }

    long get(long key) {
        int i = slot(key);
        while (used[i]) {
            if (keys[i] == key) {
                return values[i];
            }
            i = (i + 1) & mask;
        }
        return MISSING;
    }

    private int slot(long key) {
        return (int) ((key * 0x9E3779B97F4A7C15L) >>> 40) & mask;
    }
}
