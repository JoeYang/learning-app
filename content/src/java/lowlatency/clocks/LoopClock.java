package lowlatency.clocks;

/**
 * One reading of the clock for each pass of an event loop. Every message of the pass gets the same
 * time, which is at most one pass old. Only the loop's own thread uses it.
 */
final class LoopClock {
    private final Ticker ticker;
    private long now;

    LoopClock(Ticker ticker) {
        this.ticker = ticker;
        now = ticker.nanos();
    }

    /** Called once, at the top of each pass. */
    void tick() {
        now = ticker.nanos();
    }

    long now() {
        return now;
    }
}
