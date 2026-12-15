package lowlatency.waiting;

import java.util.concurrent.atomic.AtomicInteger;
import lowlatency.waiting.Idle.Step;

/** Runs every behaviour that the slides of session 8 claim. A failure throws. */
public final class Check {
  private static final long DEADLINE_NANOS = 20_000_000_000L;

  private Check() {}

  static void expect(boolean ok, String message) {
    if (!ok) {
      throw new AssertionError(message);
    }
  }

  public static void main(String[] args) throws InterruptedException {
    spinsThenYieldsThenParks();
    workStartsItAgainAtTheTop();
    thePhasesCanBeLeftOut();
    badLimitsAreRefused();
    aWaitingThreadWakesWhenWorkArrives();
    System.out.println("waiting: ok");
  }

  /** Three spins, two yields, then every pass parks. */
  static void spinsThenYieldsThenParks() {
    Idle idle = new Idle(3, 2);
    Step[] expected = {
      Step.SPIN, Step.SPIN, Step.SPIN, Step.YIELD, Step.YIELD, Step.PARK, Step.PARK, Step.PARK
    };
    for (int pass = 0; pass < expected.length; pass++) {
      expect(idle.pause() == expected[pass], "pass " + pass + " should " + expected[pass]);
    }
  }

  /** A poll that found work puts the thread back at the top: it spins again. */
  static void workStartsItAgainAtTheTop() {
    Idle idle = new Idle(2, 1);
    for (int pass = 0; pass < 6; pass++) {
      idle.pause();
    }
    idle.reset();
    expect(idle.pause() == Step.SPIN, "after work it spins first");
    expect(idle.pause() == Step.SPIN, "and spins again");
    expect(idle.pause() == Step.YIELD, "then yields");
    expect(idle.pause() == Step.PARK, "then parks");
  }

  /** A strategy with no spins starts at yield; one with neither parks at once. */
  static void thePhasesCanBeLeftOut() {
    Idle noSpin = new Idle(0, 2);
    expect(noSpin.pause() == Step.YIELD, "no spins: yield first");
    Idle onlyPark = new Idle(0, 0);
    expect(onlyPark.pause() == Step.PARK, "no spins and no yields: park");
  }

  static void badLimitsAreRefused() {
    for (int[] limits : new int[][] {{-1, 0}, {0, -1}}) {
      try {
        new Idle(limits[0], limits[1]);
      } catch (IllegalArgumentException e) {
        continue;
      }
      throw new AssertionError("negative limits were accepted");
    }
  }

  /**
   * A worker waits with the strategy until main hands it work. Main gives the work only after the
   * worker has parked at least once, so every step of the strategy has run for real.
   */
  static void aWaitingThreadWakesWhenWorkArrives() throws InterruptedException {
    AtomicInteger work = new AtomicInteger();
    AtomicInteger parks = new AtomicInteger();
    AtomicInteger done = new AtomicInteger();
    Thread worker =
        new Thread(
            () -> {
              Idle idle = new Idle(100, 100);
              while (work.get() == 0) {
                if (idle.pause() == Step.PARK) {
                  parks.incrementAndGet();
                }
              }
              done.set(work.get());
            },
            "worker");
    worker.start();
    long deadline = System.nanoTime() + DEADLINE_NANOS;
    while (parks.get() == 0) {
      expect(System.nanoTime() < deadline, "the worker never reached the park step");
      Thread.onSpinWait();
    }
    work.set(42);
    worker.join(DEADLINE_NANOS / 1_000_000);
    expect(!worker.isAlive(), "the worker did not wake");
    expect(done.get() == 42, "the worker saw the work");
  }
}
