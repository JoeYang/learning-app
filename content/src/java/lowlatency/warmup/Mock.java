package lowlatency.warmup;

/** The mistake of the first case: a second class at the hot call, used only by the warm-up. */
final class Mock implements Gateway {
    long count;

    @Override
    public void send(int symbol, int side, long price, long qty) {
        count++;
    }
}
