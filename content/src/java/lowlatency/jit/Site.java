package lowlatency.jit;

/** A helper whose one call site is shared by every caller. */
public final class Site {
  // snippet:site
  long run(Strategy s, long[] px) {
    long sum = 0;
    for (long p : px) {
      sum += s.decide(p);
    }
    return sum;
  }
  // end-snippet:site
}
