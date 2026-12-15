package lowlatency.proof;

import java.util.Arrays;

/** A latency check for a build: it fails when the 99.9th percentile of the samples (in microseconds) is over a cap. */
public final class Gate {
  private Gate() {}

  /** The 99.9th percentile by nearest rank: the sample at rank ceil(0.999 * n) when sorted. */
  public static long p999(long[] samples) {
    if (samples.length == 0) {
      throw new IllegalArgumentException("no samples");
    }
    long[] sorted = samples.clone();
    Arrays.sort(sorted);
    int rank = (int) ((sorted.length * 999L + 999) / 1000);
    return sorted[rank - 1];
  }

  /** The mean, which a gate on the mean would use. */
  public static double mean(long[] samples) {
    if (samples.length == 0) {
      throw new IllegalArgumentException("no samples");
    }
    long sum = 0;
    for (long s : samples) {
      sum += s;
    }
    return (double) sum / samples.length;
  }

  // snippet:gate
  public static void gate(
      long[] us, long cap) {
    long p = p999(us);
    if (p > cap) {
      throw new AssertionError(
          p + " > " + cap);
    }
  }
  // end-snippet:gate
}
