package lowlatency.bytes;

/** A tick built as an object: the copy that a flyweight lets a reader do without. */
record Tick(long price, int quantity, int instrument) {
    static Tick read(TickView view) {
        return new Tick(view.price(), view.quantity(), view.instrument());
    }
}
