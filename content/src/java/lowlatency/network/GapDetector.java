package lowlatency.network;

/**
 * Watches the sequence numbers of a feed and counts the messages that are missing before a packet.
 * A model: a real receiver also keeps the open gaps, and asks the sender to send them again.
 */
public final class GapDetector {
  private long next = 1;

  /** The number that the next message should carry. */
  public long next() {
    return next;
  }

  private static void require(long first, int n) {
    if (first < 1 || n < 0) {
      throw new IllegalArgumentException("packet " + first + ", " + n + " messages");
    }
  }

  /**
   * One packet: the number of its first message, and how many messages it holds. A heartbeat is a
   * packet with no messages, whose number is the next one that the sender will use. Answers how
   * many messages are missing before this packet.
   */
  // snippet:gap
  // heartbeat: n is 0, first is next
  long onPacket(long first, int n) {
    require(first, n);
    long gap = first - next;
    next = Math.max(next, first + n);
    return Math.max(0, gap);
  }
  // end-snippet:gap
}
