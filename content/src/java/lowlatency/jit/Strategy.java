package lowlatency.jit;

/** What a strategy does with a price: buy, sell or hold. Three classes implement it. */
public interface Strategy {
  int BUY = 1;
  int SELL = -1;
  int HOLD = 0;

  int decide(long price);

  /** Buys above its reference price and sells below it. */
  record Momentum(long ref) implements Strategy {
    @Override
    public int decide(long price) {
      return price > ref ? BUY : price < ref ? SELL : HOLD;
    }
  }

  /** The opposite of Momentum: sells above its reference and buys below it. */
  record Reversion(long ref) implements Strategy {
    @Override
    public int decide(long price) {
      return price > ref ? SELL : price < ref ? BUY : HOLD;
    }
  }

  /** Never trades. */
  record Passive() implements Strategy {
    @Override
    public int decide(long price) {
      return HOLD;
    }
  }
}
