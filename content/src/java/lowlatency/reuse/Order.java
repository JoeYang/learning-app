package lowlatency.reuse;

/** A mutable order of the kind a pool hands out: its fields are set again for each use. */
final class Order {
    private long id;
    private long priceTicks;
    private int quantity;

    void set(long id, long priceTicks, int quantity) {
        this.id = id;
        this.priceTicks = priceTicks;
        this.quantity = quantity;
    }

    long id() {
        return id;
    }

    long priceTicks() {
        return priceTicks;
    }

    int quantity() {
        return quantity;
    }
}
