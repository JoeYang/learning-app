package lowlatency.pauses;

import java.util.concurrent.atomic.AtomicLong;

/**
 * A model of a log for the hot thread: it copies into memory and does no I/O; a drain writes. One
 * thread logs and one other thread drains, as in the ring of session 7: each counter has one
 * writer, and a record is in its slots before the counter says so.
 */
public final class HotLog {
  /** Where the drain writes: a file, a socket. Only the draining thread calls it. */
  public interface Sink {
    void write(long a, long b);
  }

  private final long[] slots;
  private final int records;
  /** How many records were copied in. Only the logging thread writes it. */
  private final AtomicLong logged = new AtomicLong();
  /** How many records were written out. Only the draining thread writes it. */
  private final AtomicLong drained = new AtomicLong();
  /** Belongs to the logging thread. */
  private long dropped;

  public HotLog(int records) {
    this.records = records;
    slots = new long[records * 2];
  }

  /** Copies one record in. False means the log was full: the record is dropped and counted. */
  public boolean log(long a, long b) {
    long next = logged.getPlain();
    if (next - drained.getAcquire() == records) {
      dropped++;
      return false;
    }
    int at = (int) (next % records) * 2;
    slots[at] = a;
    slots[at + 1] = b;
    logged.setRelease(next + 1);
    return true;
  }

  /** Writes every record that waits to the sink, in order, and frees its slots. Returns how many. */
  public int drain(Sink sink) {
    long from = drained.getPlain();
    long to = logged.getAcquire();
    for (long next = from; next < to; next++) {
      int at = (int) (next % records) * 2;
      sink.write(slots[at], slots[at + 1]);
      drained.setRelease(next + 1);
    }
    return (int) (to - from);
  }

  /** How many records were dropped, as the logging thread counts them. */
  public long dropped() {
    return dropped;
  }
}
