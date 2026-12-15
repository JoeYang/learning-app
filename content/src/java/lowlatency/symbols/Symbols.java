package lowlatency.symbols;

import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Gives each symbol a small number, once, before the open. After that a symbol in a message is
 * found from its bytes, with no String. It is never changed while messages flow.
 */
final class Symbols {
    /** No such symbol. */
    static final int UNKNOWN = -1;
    /** Not a key: more than eight letters, or none. No ASCII text packs to it. */
    static final long NO_KEY = -1;

    private final long[] keys;
    private final int[] numbers;
    private final int mask;

    /** The symbols of the day. Symbol n of the list gets the number n. */
    Symbols(List<String> today) {
        int slots = Integer.highestOneBit(Math.max(today.size(), 1)) * 4;
        keys = new long[slots];
        numbers = new int[slots];
        mask = slots - 1;
        for (int n = 0; n < today.size(); n++) {
            byte[] text = today.get(n).getBytes(StandardCharsets.US_ASCII);
            long key = key(text, 0, text.length);
            if (key == NO_KEY || today.get(n).chars().anyMatch(c -> c > 127)) {
                throw new IllegalArgumentException("no key for symbol " + today.get(n));
            }
            int i = slot(key);
            if (keys[i] != 0) {
                throw new IllegalArgumentException("twice: " + today.get(n));
            }
            keys[i] = key;
            numbers[i] = n;
        }
    }

    // snippet:pack
    static long pack(
            byte[] b, int i, int end) {
        if (end - i > 8)
            return NO_KEY;
        long v = 0;
        for (; i < end; i++)
            v = v << 8 | b[i] & 0xff;
        return v;
    }
    // end-snippet:pack

    /**
     * The key of a symbol that may be padded with spaces on the right. The first letter must be a
     * real one: a zero byte in front would leave the key of another symbol, or of an empty slot.
     */
    static long key(byte[] b, int from, int to) {
        int end = to;
        while (end > from && b[end - 1] == ' ') {
            end--;
        }
        return end == from || b[from] <= ' ' ? NO_KEY : pack(b, from, end);
    }

    /** The number of the symbol in these bytes, or UNKNOWN. It makes no object. */
    int number(byte[] b, int from, int to) {
        long key = key(b, from, to);
        if (key == NO_KEY) {
            return UNKNOWN;
        }
        int i = slot(key);
        return keys[i] == key ? numbers[i] : UNKNOWN;
    }

    /** The slot of the key, or the empty slot where its walk ends. */
    private int slot(long key) {
        int i = (int) ((key * 0x9E3779B97F4A7C15L) >>> 32) & mask;
        while (keys[i] != 0 && keys[i] != key) {
            i = (i + 1) & mask;
        }
        return i;
    }
}
