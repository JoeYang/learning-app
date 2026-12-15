package lowlatency.ladder;

/** The mistake of the case: the price is masked into the window, so no price is ever outside it. */
final class Masked {
    private final long[] size;

    /** The number of slots must be a power of two. */
    Masked(int slots) {
        if (Integer.bitCount(slots) != 1) {
            throw new IllegalArgumentException(slots + " is no power of two");
        }
        size = new long[slots];
    }

    void add(long price, long qty) {
        size[(int) price & (size.length - 1)] += qty;
    }

    long sizeAt(long price) {
        return size[(int) price & (size.length - 1)];
    }
}
