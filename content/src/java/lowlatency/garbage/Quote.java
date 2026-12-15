package lowlatency.garbage;

/** What a tick leaves behind: made new for each tick, or one slot that is overwritten. */
final class Quote {
    long px;
    long qty;

    Quote() {}

    Quote(long px, long qty) {
        this.px = px;
        this.qty = qty;
    }

    void set(long px, long qty) {
        this.px = px;
        this.qty = qty;
    }
}
