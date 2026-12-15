package lowlatency.garbage;

/** A model of the hot path in two forms: one leaves garbage on each tick, the other none. */
final class TickPath {
    private Quote last;
    private final Quote slot = new Quote();

    // snippet:paths
    long garbage(long px, long qty) {
        last = new Quote(px, qty);
        return last.px + last.qty;
    }

    long steady(long px, long qty) {
        slot.set(px, qty);
        return slot.px + slot.qty;
    }
    // end-snippet:paths
}
