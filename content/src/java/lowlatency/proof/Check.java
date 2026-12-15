package lowlatency.proof;

import java.util.Arrays;

/** Runs every behaviour that the slides of session 13 claim. A failure throws, so the JVM exits 1. */
public final class Check {
  private Check() {}

  static void expect(boolean ok, String message) {
    if (!ok) {
      throw new AssertionError(message);
    }
  }

  public static void main(String[] args) {
    theTailIsReadAtRank999();
    theCapItselfPasses();
    theGateComparesWithTheCapNotWithTheLastRun();
    aRegressionTheMeanDoesNotSee();
    oneSlowSampleInAThousandIsNotSeen();
    theInputIsNotChanged();
    noSamplesAreRefused();
    theResultIsTaken();
    System.out.println("proof: ok");
  }

  /** Samples in microseconds: 998 of them at 10, and the two slowest at the given value. */
  static long[] thousand(long slow) {
    long[] samples = new long[1000];
    Arrays.fill(samples, 10);
    samples[500] = slow;
    samples[999] = slow;
    return samples;
  }

  static void theTailIsReadAtRank999() {
    long[] before = thousand(16);
    expect(Gate.p999(before) == 16, "p99.9 of the first run is 16");
    expect(Math.abs(Gate.mean(before) - 10.012) < 1e-9, "its mean is 10.012");
    Gate.gate(before, 20);
  }

  /** Rules, the gate: p99.9 equal to the cap is not over it, and one over the cap is. */
  static void theCapItselfPasses() {
    Gate.gate(thousand(20), 20);
    try {
      Gate.gate(thousand(21), 20);
    } catch (AssertionError e) {
      return;
    }
    throw new AssertionError("21 over a cap of 20 should fail");
  }

  /** Question: p99.9 moves from 18 to 19 under a cap of 20: the gate passes, as it looks only at the cap. */
  static void theGateComparesWithTheCapNotWithTheLastRun() {
    Gate.gate(thousand(18), 20);
    Gate.gate(thousand(19), 20);
  }

  /** Cases: the mean goes from 10.01 to 10.06 and p99.9 from 16 to 40, over the cap of 20. */
  static void aRegressionTheMeanDoesNotSee() {
    long[] after = thousand(40);
    expect(Math.abs(Gate.mean(after) - 10.06) < 1e-9, "the mean is 10.06");
    expect(Gate.mean(after) < 20, "a gate on the mean passes");
    expect(Gate.p999(after) == 40, "p99.9 is 40");
    try {
      Gate.gate(after, 20);
    } catch (AssertionError e) {
      expect("40 > 20".equals(e.getMessage()), "the message says why: " + e.getMessage());
      return;
    }
    throw new AssertionError("a gate on p99.9 should fail");
  }

  /** Rules: of 1,000 samples, p99.9 is the second slowest, so one outlier alone is not seen. */
  static void oneSlowSampleInAThousandIsNotSeen() {
    long[] samples = new long[1000];
    Arrays.fill(samples, 10);
    samples[321] = 40;
    expect(Gate.p999(samples) == 10, "the slowest sample is above p99.9");
    samples[654] = 40;
    expect(Gate.p999(samples) == 40, "two slow samples are seen");
  }

  static void theInputIsNotChanged() {
    long[] samples = {30, 10, 20};
    long[] copy = samples.clone();
    Gate.p999(samples);
    expect(Arrays.equals(samples, copy), "the caller's order is kept");
  }

  static void noSamplesAreRefused() {
    try {
      Gate.p999(new long[0]);
    } catch (IllegalArgumentException e) {
      try {
        Gate.mean(new long[0]);
      } catch (IllegalArgumentException again) {
        return;
      }
    }
    throw new AssertionError("an empty run is not a pass");
  }

  /** Rules, the compiler: the body returns its result and the harness takes it, so the total is known. */
  static void theResultIsTaken() {
    Bench.sink = 0;
    expect(Bench.body(0) == 1 && Bench.body(10) == 31, "the body returns what work gives");
    for (int i = 0; i < 1000; i++) {
      Bench.consume(Bench.body(i));
    }
    expect(Bench.sink == 1_499_500, "the total of 3 i + 1 for i below 1,000");
  }
}
