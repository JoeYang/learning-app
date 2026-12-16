package lowlatency.warmup;

/** The real gateway class. The live engine and the spare one use it, each with its own ring. */
final class Wire implements Gateway {
    private final Ring out;
    private long refused;

    Wire(Ring out) {
        this.out = out;
    }

    @Override
    public void send(int symbol, int side, long price, long qty) {
        if (!out.offer(symbol, side, price, qty, 0)) {
            refused++;
        }
    }

    /** The orders that met a full ring. A live engine would slow down or raise an alarm. */
    long refused() {
        return refused;
    }
}
