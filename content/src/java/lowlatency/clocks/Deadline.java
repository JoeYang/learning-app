package lowlatency.clocks;

/** A time limit on a monotonic clock, whose values may be negative and may wrap round. */
final class Deadline {
    private final Ticker ticker;
    private final long start;
    private final long limit;

    Deadline(Ticker ticker, long limit) {
        if (limit < 0) {
            throw new IllegalArgumentException("a limit of " + limit + " ns");
        }
        this.ticker = ticker;
        this.limit = limit;
        start = ticker.nanos();
    }

    // snippet:passed
    boolean passed() {
        long now = ticker.nanos();
        return now - start >= limit;
    }
    // end-snippet:passed

    /** The mistake: near the largest long, start + limit wraps round to a negative number. */
    boolean passedWrongly() {
        return ticker.nanos() >= start + limit;
    }
}
