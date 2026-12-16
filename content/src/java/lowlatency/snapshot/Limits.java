package lowlatency.snapshot;

/**
 * The limits of every instrument, as one finished version. Nothing here is ever written again, so
 * any number of threads may read it. A change makes a new one.
 */
final class Limits {
    private final long version;
    private final long[] maxQty;
    private final long[] maxPrice;

    /** Copies what it is given: the caller may go on writing to its own arrays. */
    Limits(long version, long[] maxQty, long[] maxPrice) {
        if (maxQty.length != maxPrice.length) {
            throw new IllegalArgumentException("one quantity and one price for each instrument");
        }
        this.version = version;
        this.maxQty = maxQty.clone();
        this.maxPrice = maxPrice.clone();
    }

    long version() {
        return version;
    }

    long maxQty(int instrument) {
        return maxQty[instrument];
    }

    long maxPrice(int instrument) {
        return maxPrice[instrument];
    }

    /** The next version: this one, with both limits of one instrument changed. */
    Limits with(int instrument, long qty, long price) {
        Limits next = new Limits(version + 1, maxQty, maxPrice);
        next.maxQty[instrument] = qty;
        next.maxPrice[instrument] = price;
        return next;
    }
}
