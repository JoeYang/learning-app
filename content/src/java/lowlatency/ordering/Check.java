package lowlatency.ordering;

/** Runs every behaviour that the slides of session 6 claim. A failure throws. */
public final class Check {
  private static final long DEADLINE_NANOS = 10_000_000_000L;

  private Check() {}

  static void expect(boolean ok, String message) {
    if (!ok) {
      throw new AssertionError(message);
    }
  }

  public static void main(String[] args) throws InterruptedException {
    nothingIsSeenBeforeTheSend();
    theReaderSeesWholeOrders();
    theWorkerSeesTheStopFlag();
    System.out.println("ordering: ok");
  }

  /** One thread, step by step: the flag is the only thing that makes the order readable. */
  static void nothingIsSeenBeforeTheSend() {
    Handoff handoff = new Handoff();
    expect(handoff.notional() == -1, "nothing to read before the send");
    handoff.send(50, 3);
    expect(handoff.notional() == 150, "the order is read whole after the send");
    expect(handoff.notional() == 150, "and it stays readable");
  }

  /**
   * A writer thread sends; the reader polls. Once it sees the flag it must see the order. A smoke
   * test: it also passes without the release and acquire on x86, so the guarantee is the JLS's
   * and Doug Lea's, not this test's.
   */
  static void theReaderSeesWholeOrders() throws InterruptedException {
    for (int round = 1; round <= 500; round++) {
      Handoff handoff = new Handoff();
      long price = round;
      Thread writer = new Thread(() -> handoff.send(price, 7), "writer");
      writer.start();
      long deadline = System.nanoTime() + DEADLINE_NANOS;
      long seen = handoff.notional();
      while (seen == -1) {
        expect(System.nanoTime() < deadline, "the reader never saw the send in round " + round);
        Thread.onSpinWait();
        seen = handoff.notional();
      }
      expect(seen == price * 7, "a half-written order was read in round " + round);
      writer.join();
    }
  }

  /**
   * The worker loops on a volatile flag. Main stops it, and the worker ends. A smoke test: it
   * also passes without volatile, because the compiler's choice cannot be forced here.
   */
  static void theWorkerSeesTheStopFlag() throws InterruptedException {
    StopFlag worker = new StopFlag();
    Thread thread = new Thread(worker, "worker");
    thread.start();
    worker.halt();
    thread.join(DEADLINE_NANOS / 1_000_000);
    expect(!thread.isAlive(), "the worker did not see the stop flag");
  }
}
