package lowlatency.clocks;

/**
 * A wall clock that never jumps. It reads the real one now and then, and in between it adds what
 * the monotonic clock says has passed. It jumps only when it is told to take the real time again,
 * and then it says how far the two were apart.
 */
final class SteadyWall {
    private static final int TRIES = 10;
    /** Two readings this near to each other, in nanoseconds, are good enough. */
    private static final long CLOSE = 1_000;
    private final Ticker wall;
    private final Ticker monotonic;
    private long anchorWall;
    private long anchorMonotonic;

    SteadyWall(Ticker wall, Ticker monotonic) {
        this.wall = wall;
        this.monotonic = monotonic;
        take();
    }

    // snippet:now
    long now() {
        return anchorWall
            + (monotonic.nanos()
                - anchorMonotonic);
    }
    // end-snippet:now

    /**
     * Takes the real time again, and returns how far the two were apart. This clock jumps by that
     * much, backwards too, so a caller decides when, and takes no duration across it.
     */
    long anchor() {
        long wallBefore = anchorWall;
        long monotonicBefore = anchorMonotonic;
        take();
        return anchorWall - wallBefore - (anchorMonotonic - monotonicBefore);
    }

    /**
     * Reads the wall clock between two readings of the other clock. If the thread loses its core in
     * between, they lie far apart, and it tries again. It keeps the closest of a few tries.
     */
    private void take() {
        long closest = Long.MAX_VALUE;
        for (int i = 0; i < TRIES && closest > CLOSE; i++) {
            long before = monotonic.nanos();
            long real = wall.nanos();
            long gap = monotonic.nanos() - before;
            if (gap < closest) {
                closest = gap;
                anchorWall = real;
                anchorMonotonic = before + gap / 2;
            }
        }
    }
}
