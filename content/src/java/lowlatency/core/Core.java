package lowlatency.core;

/**
 * The business logic of a model engine. Its state depends on the events it was given, in order,
 * and on nothing else: no clock, no random number, no other thread.
 */
public final class Core {
  public static final int TICK = 1; // value: the price, in ticks
  public static final int FILL = 2; // value: shares bought, or sold when negative
  public static final int BEAT = 3; // the clock, as an event
  static final long STALE_NS = 5_000_000;

  private long last;
  private long price;
  private long position;
  private long tickAt;
  private boolean stale;

  /** Applies the next event; an event out of order is refused and changes nothing. */
  public void apply(Event e) {
    if (e.seq() != last + 1) {
      throw new IllegalStateException("expected " + (last + 1) + ", got " + e.seq());
    }
    last = e.seq();
    switch (e.type()) {
      case TICK -> tick(e);
      case FILL -> position += e.value();
      case BEAT -> beat(e);
    }
  }

  private void tick(Event e) {
    price = e.value();
    tickAt = e.timeNanos();
    stale = false;
  }

  // snippet:beat
  private void beat(Event e) {
    long age = e.timeNanos() - tickAt;
    stale = age > STALE_NS;
  }
  // end-snippet:beat

  /** The decision: quote only while the last tick is fresh. */
  public boolean mayQuote() {
    return price != 0 && !stale;
  }

  public long position() {
    return position;
  }

  public long last() {
    return last;
  }

  // snippet:replay
  public static Core replay(Log log) {
    Core core = new Core();
    for (Event e : log.events()) {
      core.apply(e);
    }
    return core;
  }
  // end-snippet:replay

  /** The whole state, and a check value over it, for a snapshot. */
  public long[] snapshot() {
    long[] s = {last, price, position, tickAt, stale ? 1 : 0, 0};
    s[5] = checksum(s);
    return s;
  }

  /** The check value of a snapshot: a sum over its first five fields. */
  static long checksum(long[] s) {
    long h = 17;
    for (int i = 0; i < 5; i++) {
      h = h * 31 + s[i];
    }
    return h;
  }

  /** Refuses a snapshot that has the wrong length, a bad flag or number, or a wrong check value. */
  public static Core restore(long[] s) {
    if (s.length != 6 || s[0] < 0 || s[4] < 0 || s[4] > 1 || s[5] != checksum(s)) {
      throw new IllegalArgumentException("damaged snapshot");
    }
    Core core = new Core();
    core.last = s[0];
    core.price = s[1];
    core.position = s[2];
    core.tickAt = s[3];
    core.stale = s[4] == 1;
    return core;
  }

  /** One number for the whole state, so that a test can compare two cores. */
  public long digest() {
    return snapshot()[5];
  }
}
