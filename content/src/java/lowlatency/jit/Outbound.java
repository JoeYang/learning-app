package lowlatency.jit;

/**
 * A model of the last stage before the wire. The desk hands it every order, in warm-up as in live
 * trading; only this stage knows whether an order may go out. So the desk's hot path has no
 * branch that warm-up never takes.
 */
final class Outbound {
  private final int[] queue = new int[64];
  private int waiting;
  private boolean live = true;
  private long sent;

  void offer(int side) {
    if (waiting == queue.length) {
      throw new IllegalStateException("outbound queue full");
    }
    queue[waiting++] = side;
  }

  /** Sends what waits, or throws it away in a dry run. */
  void flush() {
    if (live) {
      sent += waiting;
    }
    waiting = 0;
  }

  /**
   * Starts a dry run. Orders that wait already are real, so they go out first. This flush also runs
   * the live branch once: without it, the first live order would hit an uncommon trap here.
   */
  void mute() {
    flush();
    live = false;
  }

  /** Ends a dry run. An order that a failed warm-up left behind must never reach the wire. */
  void open() {
    flush();
    live = true;
  }

  boolean isLive() {
    return live;
  }

  long sent() {
    return sent;
  }
}
