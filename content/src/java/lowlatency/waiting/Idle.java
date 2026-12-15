package lowlatency.waiting;

import java.util.concurrent.locks.LockSupport;

/**
 * How one thread waits when its poll finds no work: first spin, then yield, then park. Empty
 * passes are counted; past each limit the thread moves one step down; a pass that found work
 * starts again at the top. One thread owns an instance.
 */
final class Idle {
  /** What one pass did. */
  enum Step {
    SPIN,
    YIELD,
    PARK
  }

  private static final long PARK_NANOS = 1_000L;

  private final long spinLimit;
  private final long yieldLimit;
  private long idle;

  Idle(int spins, int yields) {
    if (spins < 0 || yields < 0) {
      throw new IllegalArgumentException("negative: " + spins + ", " + yields);
    }
    spinLimit = spins;
    yieldLimit = (long) spins + yields;
  }

  // snippet:pause
  Step pause() {
    idle++;
    if (idle <= spinLimit) {
      Thread.onSpinWait();
      return Step.SPIN;
    } else if (idle <= yieldLimit) {
      Thread.yield();
      return Step.YIELD;
    }
    LockSupport.parkNanos(PARK_NANOS);
    return Step.PARK;
  }
  // end-snippet:pause

  /** A poll found work: start again at the top. */
  void reset() {
    idle = 0;
  }
}
