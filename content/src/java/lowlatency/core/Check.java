package lowlatency.core;

import java.util.Arrays;
import java.util.SplittableRandom;
import java.util.function.LongSupplier;

/** Runs every behaviour that the slides of session 12 claim. A failure throws, so the JVM exits 1. */
public final class Check {
  private static final int EVENTS = 2_000;
  private static final int SNAPSHOT_AT = 1_234;

  private Check() {}

  static void expect(boolean ok, String message) {
    if (!ok) {
      throw new AssertionError(message);
    }
  }

  public static void main(String[] args) {
    replayGivesTheSameState();
    aDifferentLogGivesADifferentState();
    anEventOutOfOrderIsRefused();
    timeComesFromTheEvent();
    aSnapshotPlusTheTailEqualsAFullReplay();
    aDamagedSnapshotIsRefused();
    aClockInTheLogicBreaksReplay();
    theLogIsAppendOnly();
    System.out.println("core: ok");
  }

  /** Events from a seeded generator: the randomness is in the test input, never in the core. */
  static Log log(int events, long seed) {
    SplittableRandom random = new SplittableRandom(seed);
    Log log = new Log();
    long time = 1_000_000;
    for (int i = 0; i < events; i++) {
      time += 1 + random.nextInt(4_000_000);
      int type = Core.TICK + random.nextInt(3);
      long value = type == Core.TICK ? 100 + random.nextInt(20)
          : type == Core.FILL ? random.nextInt(201) - 100 : 0;
      log.append(time, type, value);
    }
    return log;
  }

  /** Principle: the same inputs in the same order give the same state, on every replay. */
  static void replayGivesTheSameState() {
    Log log = log(EVENTS, 42);
    Core a = Core.replay(log);
    Core b = Core.replay(log);
    expect(a.last() == EVENTS, "every event was applied");
    expect(a.digest() == b.digest(), "the same state");
    expect(a.position() == b.position(), "the same position");
    expect(a.mayQuote() == b.mayQuote(), "the same decision");
  }

  static void aDifferentLogGivesADifferentState() {
    expect(Core.replay(log(EVENTS, 42)).digest() != Core.replay(log(EVENTS, 43)).digest(),
        "different input, different state");
  }

  /** Rules, one stream: event 3 after event 1 is refused, and so is event 1 twice. */
  static void anEventOutOfOrderIsRefused() {
    Core core = new Core();
    core.apply(new Event(1, 10, Core.FILL, 5));
    long before = core.digest();
    for (long seq : new long[] {3, 1, 1_002}) {
      try {
        core.apply(new Event(seq, 20, Core.FILL, 7));
      } catch (IllegalStateException e) {
        expect(e.getMessage().contains("expected 2"), "the message names the gap: " + e.getMessage());
        continue;
      }
      throw new AssertionError("event " + seq + " should be refused");
    }
    expect(core.digest() == before, "a refused event changed nothing");
    core.apply(new Event(2, 20, Core.FILL, 7));
    expect(core.position() == 12, "event 2 is applied");
  }

  /** Rules, no clocks: staleness is the time between events, and the events carry the time. */
  static void timeComesFromTheEvent() {
    Core core = new Core();
    expect(!core.mayQuote(), "no tick yet, no quote");
    core.apply(new Event(1, 1_000, Core.TICK, 100));
    expect(core.mayQuote(), "a fresh tick");
    core.apply(new Event(2, 1_000 + Core.STALE_NS, Core.BEAT, 0));
    expect(core.mayQuote(), "exactly at the limit is not stale");
    core.apply(new Event(3, 1_001 + Core.STALE_NS, Core.BEAT, 0));
    expect(!core.mayQuote(), "one nanosecond over is stale");
    core.apply(new Event(4, 2_000 + Core.STALE_NS, Core.TICK, 101));
    expect(core.mayQuote(), "a new tick makes it fresh");
  }

  /** Rules, snapshots: the snapshot at event 1,234 plus the events after it is the full replay. */
  static void aSnapshotPlusTheTailEqualsAFullReplay() {
    Log log = log(EVENTS, 42);
    Core full = Core.replay(log);
    Core early = new Core();
    for (Event e : log.events().subList(0, SNAPSHOT_AT)) {
      early.apply(e);
    }
    long[] snapshot = early.snapshot();
    Core restored = Core.restore(snapshot);
    expect(restored.last() == SNAPSHOT_AT, "the snapshot is at " + SNAPSHOT_AT);
    expect(restored.digest() == early.digest(), "the restored state is the saved state");
    for (Event e : log.events().subList((int) restored.last(), EVENTS)) {
      restored.apply(e);
    }
    expect(restored.digest() == full.digest(), "snapshot plus tail gives the full state");
    expect(restored.last() == EVENTS, "it reached the end");
  }

  static void refused(long[] snapshot, String what) {
    try {
      Core.restore(snapshot);
    } catch (IllegalArgumentException e) {
      return;
    }
    throw new AssertionError("a damaged snapshot was accepted: " + what);
  }

  /** Rules, snapshots: a snapshot with any one value changed, or a bad shape, is refused. */
  static void aDamagedSnapshotIsRefused() {
    Core core = Core.replay(log(100, 7));
    long[] good = core.snapshot();
    expect(Core.restore(good).digest() == core.digest(), "an intact snapshot is accepted");
    for (int i = 0; i < 5; i++) {
      long[] bad = good.clone();
      bad[i] += 1;
      refused(bad, "field " + i + " changed by one");
    }
    long[] sum = good.clone();
    sum[5] += 1;
    refused(sum, "the check value changed");
    refused(Arrays.copyOf(good, 5), "no check value");
    refused(new long[0], "empty");
    long[] negative = {-1, 0, 0, 0, 0, 0};
    negative[5] = Core.checksum(negative);
    refused(negative, "a negative event number, with a matching check value");
    long[] flag = {1, 0, 0, 0, 2, 0};
    flag[5] = Core.checksum(flag);
    refused(flag, "a stale flag of 2, with a matching check value");
  }

  /** A core that reads a clock inside its logic: the same log, a different state. */
  static final class ClockCore {
    private final LongSupplier clock;
    private boolean stale;
    private long tickAt;

    ClockCore(LongSupplier clock) {
      this.clock = clock;
    }

    void apply(Event e) {
      if (e.type() == Core.TICK) {
        tickAt = clock.getAsLong();
        stale = false;
      } else if (e.type() == Core.BEAT) {
        stale = clock.getAsLong() - tickAt > Core.STALE_NS;
      }
    }
  }

  /** A clock that moves by a step each time it is read, from its own origin, as a second JVM's does. */
  static LongSupplier clock(long origin, long step) {
    long[] now = {origin};
    return () -> now[0] += step;
  }

  static void aClockInTheLogicBreaksReplay() {
    Log log = new Log();
    log.append(1_000, Core.TICK, 100);
    log.append(2_000, Core.BEAT, 0);
    ClockCore slow = new ClockCore(clock(0, 1_000_000));
    ClockCore quick = new ClockCore(clock(777, 10_000_000));
    for (Event e : log.events()) {
      slow.apply(e);
      quick.apply(e);
    }
    expect(!slow.stale && quick.stale, "the same log, two different decisions");
    expect(slow.tickAt != quick.tickAt, "and two different states");
    Core core = Core.replay(log);
    expect(core.mayQuote(), "the core, which takes time from the events, decides the same every time");
  }

  static void theLogIsAppendOnly() {
    Log log = new Log();
    expect(log.append(10, Core.TICK, 100).seq() == 1, "the first number is 1");
    expect(log.append(20, Core.FILL, 5).seq() == 2, "the second is 2");
    try {
      log.events().add(new Event(3, 30, Core.FILL, 1));
      throw new AssertionError("a reader changed the log");
    } catch (UnsupportedOperationException e) {
      expect(log.events().size() == 2, "the log is unchanged");
    }
    try {
      log.append(30, 9, 0);
      throw new AssertionError("an unknown type was accepted");
    } catch (IllegalArgumentException e) {
      expect(log.events().size() == 2, "a bad event is not appended");
    }
  }
}
