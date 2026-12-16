package lowlatency.collector;

/** The sums of session 21: how much heap a collector that works beside the program needs. */
final class Room {
    private Room() {}

    /** The bytes that a program allocates while one cycle runs. Only the next cycle frees them. */
    static long duringCycle(long bytesPerSecond, double cycleSeconds) {
        if (bytesPerSecond < 0 || !(cycleSeconds >= 0)) {
            throw new IllegalArgumentException("a rate and a time of zero or more");
        }
        return (long) Math.ceil(bytesPerSecond * cycleSeconds);
    }

    /**
     * Whether the heap holds the live objects, what came during the last cycle, and what comes
     * during this one. If not, the thread that allocates is made to wait.
     */
    static boolean fits(long heap, long live, long peakBytesPerSecond, double cycleSeconds) {
        return live + 2 * duringCycle(peakBytesPerSecond, cycleSeconds) <= heap;
    }
}
