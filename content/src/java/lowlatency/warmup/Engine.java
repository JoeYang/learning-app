package lowlatency.warmup;

/**
 * A small model of the path from a message to an order. A trade moves the last price. An order is
 * held to a size limit and a price band, moves the position, and goes to the gateway.
 */
final class Engine {
    static final int TRADE = 0;
    static final int BUY = 1;
    static final int SELL = 2;
    static final long MOST = 1_000;
    static final long BAND = 50;

    private final Gateway gateway;
    private final long[] last;
    private final long[] position;
    private long refused;

    Engine(Gateway gateway, int symbols) {
        this.gateway = gateway;
        last = new long[symbols];
        position = new long[symbols];
    }

    /** One message, with its price in ticks. */
    void on(int kind, int symbol, long price, long qty) {
        if (kind == TRADE) {
            last[symbol] = price;
        } else if (qty <= 0 || qty > MOST) {
            refused++;
        } else if (kind == BUY) {
            buy(symbol, price, qty);
        } else {
            sell(symbol, price, qty);
        }
    }

    private void buy(int symbol, long price, long qty) {
        if (price > last[symbol] + BAND) {
            refused++;
            return;
        }
        position[symbol] += qty;
        gateway.send(symbol, BUY, price, qty);
    }

    private void sell(int symbol, long price, long qty) {
        if (price < last[symbol] - BAND) {
            refused++;
            return;
        }
        position[symbol] -= qty;
        gateway.send(symbol, SELL, price, qty);
    }

    long position(int symbol) {
        return position[symbol];
    }

    long refused() {
        return refused;
    }
}
