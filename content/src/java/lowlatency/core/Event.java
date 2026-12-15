package lowlatency.core;

/**
 * One input of the core. Its time is stamped by whoever wrote the log, so the logic never asks a
 * clock for it.
 */
public record Event(long seq, long timeNanos, int type, long value) {
  public Event {
    if (seq < 1 || type < Core.TICK || type > Core.BEAT) {
      throw new IllegalArgumentException("bad event " + seq + " of type " + type);
    }
  }
}
