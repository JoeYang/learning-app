package lowlatency.jit;

import lowlatency.jit.Profile.Shape;

/**
 * Runs every behaviour that the slides of session 9 claim of the code. A failure throws, so the
 * JVM exits 1. What the JIT compiler does with the code cannot be tested from Java: the slides
 * give those facts with their sources, and this file tests only what the code itself does.
 */
public final class Check {
  private Check() {}

  static void expect(boolean ok, String message) {
    if (!ok) {
      throw new AssertionError(message);
    }
  }

  public static void main(String[] args) {
    strategiesDecide();
    oneSharedSiteGivesTheRightTotals();
    aChangedGuessNeverChangesTheAnswer();
    theProfileModelCountsClasses();
    warmUpSendsNothingAndLeavesNoTrace();
    warmUpOnlyTrainsWhatItReplays();
    aFailedWarmUpDoesNotLeaveTheDeskInDryRun();
    anOrderThatWaitsBeforeWarmUpStillGoesOut();
    theOutboundStageNeverSendsAWarmUpOrder();
    System.out.println("jit: ok");
  }

  static final long[] PRICES = {90, 100, 100, 110, 120};
  static final Site SITE = new Site();

  static void strategiesDecide() {
    Strategy momentum = new Strategy.Momentum(100);
    Strategy reversion = new Strategy.Reversion(100);
    Strategy passive = new Strategy.Passive();
    expect(momentum.decide(101) == Strategy.BUY, "momentum buys above its reference");
    expect(momentum.decide(99) == Strategy.SELL, "momentum sells below it");
    expect(momentum.decide(100) == Strategy.HOLD, "momentum holds at it");
    expect(reversion.decide(101) == Strategy.SELL, "reversion sells above");
    expect(reversion.decide(99) == Strategy.BUY, "reversion buys below");
    expect(passive.decide(101) == Strategy.HOLD && passive.decide(1) == Strategy.HOLD, "passive never trades");
  }

  static void oneSharedSiteGivesTheRightTotals() {
    // 90 sells, two holds, then 110 and 120 buy: momentum nets +1, reversion -1, passive 0.
    expect(SITE.run(new Strategy.Momentum(100), PRICES) == 1, "momentum total");
    expect(SITE.run(new Strategy.Reversion(100), PRICES) == -1, "reversion total");
    expect(SITE.run(new Strategy.Passive(), PRICES) == 0, "passive total");
    expect(SITE.run(new Strategy.Momentum(100), new long[0]) == 0, "no prices, no decisions");
  }

  static void aChangedGuessNeverChangesTheAnswer() {
    // Train the site on one class for a long time, then change the mix: speed may change, the answer may not.
    Strategy[] mix = {new Strategy.Momentum(100), new Strategy.Reversion(100), new Strategy.Passive()};
    long[] expected = {1, -1, 0};
    for (int round = 0; round < 3; round++) {
      for (int i = 0; i < 20_000; i++) {
        expect(SITE.run(mix[0], PRICES) == expected[0], "trained class, round " + i);
      }
      for (int i = 0; i < mix.length; i++) {
        expect(SITE.run(mix[i], PRICES) == expected[i], "after the mix changed: " + mix[i]);
      }
    }
  }

  static void theProfileModelCountsClasses() {
    Profile p = new Profile();
    expect(p.shape() == Shape.NONE, "nothing seen yet");
    for (int i = 0; i < 100; i++) {
      p.record(new Strategy.Momentum(i));
    }
    expect(p.shape() == Shape.ONE, "one class, however many objects");
    expect(p.dominant(90), "one class takes every call");
    p.record(new Strategy.Passive());
    expect(p.shape() == Shape.TWO, "two classes");
    p.record(new Strategy.Reversion(1));
    expect(p.shape() == Shape.MANY, "three classes");
    expect(p.dominant(90), "100 of 102 calls is 98 percent: one class still wins");
    for (int i = 0; i < 100; i++) {
      p.record(new Strategy.Passive());
    }
    expect(!p.dominant(90), "now two classes share the calls and none takes nine in ten");
  }

  static Tick[] tape(int[] symbols, int n) {
    Tick[] t = new Tick[n];
    for (int i = 0; i < n; i++) {
      t[i] = new Tick(symbols[i % symbols.length], 90 + i % 3 * 10);
    }
    return t;
  }

  static Desk desk() {
    return new Desk(new Strategy[] {
      new Strategy.Momentum(100), new Strategy.Reversion(100), new Strategy.Passive()});
  }

  static void warmUpSendsNothingAndLeavesNoTrace() {
    Desk d = desk();
    d.warm(tape(new int[] {0, 1, 2}, 3_000));
    expect(d.out().sent() == 0, "warm-up sent no order");
    expect(d.out().isLive(), "dry run is over");
    d.on(new Tick(0, 110));
    d.out().flush();
    expect(d.out().sent() == 1, "a live order counts");
    d.on(new Tick(2, 110));
    d.out().flush();
    expect(d.out().sent() == 1, "passive sends nothing");
  }

  static void warmUpOnlyTrainsWhatItReplays() {
    Desk narrow = desk();
    narrow.warm(tape(new int[] {0}, 3_000));
    expect(narrow.profile().shape() == Shape.ONE, "a tape of one symbol trains one class");
    for (Tick t : tape(new int[] {0, 1, 2}, 30)) {
      narrow.on(t);
    }
    expect(narrow.profile().shape() == Shape.MANY, "live traffic then shows three");

    Desk wide = desk();
    wide.warm(tape(new int[] {0, 1, 2}, 3_000));
    expect(wide.profile().shape() == Shape.MANY, "a tape with the live mix trains the live shape");
    expect(!wide.profile().dominant(90), "no class takes nine in ten");
  }

  static void aFailedWarmUpDoesNotLeaveTheDeskInDryRun() {
    Desk d = desk();
    boolean threw = false;
    try {
      d.warm(new Tick[] {new Tick(0, 110), new Tick(9, 110)});
    } catch (ArrayIndexOutOfBoundsException e) {
      threw = true;
    }
    expect(threw, "a symbol that does not exist fails the warm-up");
    expect(d.out().isLive(), "and the desk is live again, so no real order is silently dropped");
    d.on(new Tick(0, 110));
    d.out().flush();
    expect(d.out().sent() == 1, "a live order counts after the failure");
  }

  static void anOrderThatWaitsBeforeWarmUpStillGoesOut() {
    Desk d = desk();
    d.on(new Tick(0, 110));
    d.warm(tape(new int[] {0}, 30));
    expect(d.out().sent() == 1, "the real order went out, and no warm-up order did");
  }

  static void theOutboundStageNeverSendsAWarmUpOrder() {
    Outbound out = new Outbound();
    out.mute();
    out.offer(Strategy.BUY);
    out.open();
    out.flush();
    expect(out.sent() == 0, "an order left behind by a warm-up is thrown away");
    for (int i = 0; i < 64; i++) {
      out.offer(Strategy.SELL);
    }
    try {
      out.offer(Strategy.SELL);
    } catch (IllegalStateException e) {
      out.flush();
      expect(out.sent() == 64, "a full stage refuses loudly and loses nothing");
      return;
    }
    throw new AssertionError("a full stage took another order");
  }
}
