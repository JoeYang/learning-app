package lowlatency.proof;

/**
 * A model of one idea: the body of a benchmark returns its result, and the harness takes it. It
 * measures nothing, and a loop written by hand around it is not safe from the compiler. Use JMH.
 */
public final class Bench {
  private Bench() {}

  static long sink;

  static long work(int i) {
    return 3L * i + 1;
  }

  // snippet:keep
  static long body(int i) {
    return work(i);
  }

  static void consume(long result) {
    sink += result;
  }
  // end-snippet:keep
}
