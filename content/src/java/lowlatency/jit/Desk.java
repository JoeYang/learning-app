package lowlatency.jit;

/** A model of the path from tick to order: it decides, and hands each order to the last stage. */
public final class Desk {
  private final Strategy[] bySymbol;
  private final Profile profile = new Profile();
  private final Outbound out = new Outbound();

  public Desk(Strategy[] bySymbol) {
    this.bySymbol = bySymbol.clone();
  }

  /** The entry point of live traffic, and of warm-up: the same path, branch for branch. */
  public int on(Tick tick) {
    Strategy s = bySymbol[tick.symbol()];
    profile.record(s);
    int side = s.decide(tick.price());
    if (side != Strategy.HOLD) {
      out.offer(side);
    }
    return side;
  }

  Outbound out() {
    return out;
  }

  public Profile profile() {
    return profile;
  }

  // snippet:warm
  void warm(Tick[] tape) {
    out.mute();
    try {
      for (Tick t : tape) {
        on(t);
        out.flush();
      }
    } finally {
      out.open();
    }
  }
  // end-snippet:warm
}
