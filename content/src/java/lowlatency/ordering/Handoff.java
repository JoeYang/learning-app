package lowlatency.ordering;

import java.util.concurrent.atomic.AtomicInteger;

/**
 * One order handed from a writer thread to a reader thread. The price and quantity are plain
 * fields: the ordered write of the flag is what makes them visible to the reader. Used once: a
 * second send would write the plain fields while the reader may be reading them, a data race.
 */
final class Handoff {
  private long price;
  private long quantity;
  private final AtomicInteger ready = new AtomicInteger();

  // snippet:handoff
  void send(long px, long qty) {
    price = px;
    quantity = qty;
    ready.setRelease(1);
  }

  long notional() {
    if (ready.getAcquire() == 0) {
      return -1;
    }
    return price * quantity;
  }
  // end-snippet:handoff
}
