package lowlatency.reuse;

/**
 * A pool for one thread, so it takes no lock. The orders are made once, in the constructor.
 * An empty pool throws: it means that an order was never given back, or that the pool is too small.
 */
final class OrderPool {
    private final Order[] free;
    private int top;

    OrderPool(int size) {
        free = new Order[size];
        for (int i = 0; i < size; i++) {
            free[i] = new Order();
        }
        top = size;
    }

    Order acquire() {
        if (top == 0) {
            throw new IllegalStateException("pool empty");
        }
        return free[--top];
    }

    void release(Order order) {
        free[top++] = order;
    }

    /** How many orders are out: taken and not yet given back. */
    int outstanding() {
        return free.length - top;
    }
}
