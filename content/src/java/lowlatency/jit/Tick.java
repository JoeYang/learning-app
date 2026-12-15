package lowlatency.jit;

/** One market-data tick: a symbol, as an index, and a price in whole ticks. */
public record Tick(int symbol, long price) {}
