package lowlatency.histogram;

/**
 * The correction for coordinated omission, as plain arithmetic on two lists of times, and a
 * model of a test sender that waits for each reply before it sends the next request.
 */
final class Latencies {
    private Latencies() {}

    // snippet:latencies
    static long[] latencies(
        long[] start, long[] done) {
        int n = done.length;
        long[] out = new long[n];
        for (int i = 0; i < n; i++) {
            out[i] = done[i] - start[i];
        }
        return out;
    }
    // end-snippet:latencies

    /** When each reply arrives, if request i is due at due[i] and the system needs service[i]. */
    static long[] doneTimes(long[] due, long[] service, long[] sentOut) {
        long[] done = new long[due.length];
        long free = 0;
        for (int i = 0; i < due.length; i++) {
            sentOut[i] = Math.max(due[i], free);
            done[i] = sentOut[i] + service[i];
            free = done[i];
        }
        return done;
    }
}
