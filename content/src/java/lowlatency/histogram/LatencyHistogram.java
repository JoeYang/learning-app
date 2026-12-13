package lowlatency.histogram;

/**
 * A model of the idea of a latency histogram, not a library: one counter for each whole
 * microsecond up to a limit, so recording a sample is one increment and allocates nothing.
 */
final class LatencyHistogram {
    private final long[] counts;
    private final int last;
    private long total;
    private long sum;

    LatencyHistogram(int limitMicros) {
        this.last = limitMicros;
        this.counts = new long[limitMicros + 1];
    }

    /** A sample over the limit is counted in the last bucket. */
    void record(int micros) {
        int v = Math.min(micros, last);
        counts[v]++;
        total++;
        sum += v;
    }

    // snippet:percentile
    int percentile(int permille) {
        long rank = Math.ceilDiv(
            total * permille, 1000);
        long seen = 0;
        for (int v = 0; v < last; v++) {
            seen += counts[v];
            if (seen >= rank) return v;
        }
        return last;
    }
    // end-snippet:percentile

    long total() {
        return total;
    }

    /** The mean, to the nearest microsecond. */
    long mean() {
        return Math.round((double) sum / total);
    }

    int max() {
        return percentile(1000);
    }

    /** How many samples took longer than {@code micros}. */
    long countAbove(int micros) {
        long n = 0;
        for (int v = micros + 1; v <= last; v++) {
            n += counts[v];
        }
        return n;
    }
}
