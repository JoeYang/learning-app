package lowlatency.symbols;

/** Reads numbers from the bytes of a message where they lie. A bad field gives BAD, no throw. */
final class Digits {
    /** Not a number, or too long. */
    static final long BAD = -1;
    /** Every number of this many digits fits in a long. */
    private static final int MOST = 18;

    private Digits() {}

    /** A whole number with no sign. */
    static long whole(byte[] b, int from, int to) {
        if (from >= to || to - from > MOST) {
            return BAD;
        }
        long v = 0;
        for (int i = from; i < to; i++) {
            int d = b[i] - '0';
            if (d < 0 || d > 9) {
                return BAD;
            }
            v = v * 10 + d;
        }
        return v;
    }

    /**
     * A price with no sign, as a count of ten-thousandths: 45.67 is 456,700. It may have any
     * number of decimals, but a digit after the fourth must be zero, or the price is refused.
     */
    static long price4(byte[] b, int from, int to) {
        int dot = from;
        while (dot < to && b[dot] != '.') {
            dot++;
        }
        long units = whole(b, from, dot);
        if (units == BAD || dot - from > MOST - 4) {
            return BAD;
        }
        long v = units;
        for (int place = 1; place <= 4; place++) {
            int d = dot + place < to ? b[dot + place] - '0' : 0;
            if (d < 0 || d > 9) {
                return BAD;
            }
            v = v * 10 + d;
        }
        for (int i = dot + 5; i < to; i++) {
            if (b[i] != '0') {
                return BAD;
            }
        }
        return v;
    }
}
