package lowlatency.journal;

import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.util.TreeMap;

/**
 * A small price-time order book. Each side is a sorted map from price to a queue of orders, so
 * the best price is the first key, and the oldest order at a price is the head of its queue.
 * Iteration is always in that order, whatever the history, so two books that hold the same
 * orders are walked the same way.
 *
 * <p>This book allocates (boxed keys, queues). A production book would use arrays and linked
 * lists that are made once. Here the point is that the order of everything is defined.
 */
public final class OrderBook {
    /** A resting order. {@code quantity} is what is left of it. */
    public static final class Order {
        public final long id;
        public final long priceTicks;
        public final boolean buy;
        public final long enteredNanos;
        public long quantity;

        public Order(long id, long priceTicks, boolean buy, long quantity, long enteredNanos) {
            this.id = id;
            this.priceTicks = priceTicks;
            this.buy = buy;
            this.quantity = quantity;
            this.enteredNanos = enteredNanos;
        }
    }

    private final TreeMap<Long, ArrayDeque<Order>> bids = new TreeMap<>(Comparator.reverseOrder());
    private final TreeMap<Long, ArrayDeque<Order>> asks = new TreeMap<>();
    /** Looked up by id and never iterated: the order of a hash map is not part of the state. */
    private final Map<Long, Order> byId = new HashMap<>();

    private TreeMap<Long, ArrayDeque<Order>> side(boolean buy) {
        return buy ? bids : asks;
    }

    /** Puts an order at the back of the queue for its price. */
    public void add(Order order) {
        side(order.buy).computeIfAbsent(order.priceTicks, price -> new ArrayDeque<>()).addLast(order);
        byId.put(order.id, order);
    }

    public Order find(long id) {
        return byId.get(id);
    }

    public void remove(Order order) {
        TreeMap<Long, ArrayDeque<Order>> levels = side(order.buy);
        ArrayDeque<Order> queue = levels.get(order.priceTicks);
        queue.remove(order);
        if (queue.isEmpty()) {
            levels.remove(order.priceTicks);
        }
        byId.remove(order.id);
    }

    /** The best resting order on one side: the highest bid, or the lowest ask, and the oldest at that price. */
    public Order best(boolean buy) {
        TreeMap<Long, ArrayDeque<Order>> levels = side(buy);
        return levels.isEmpty() ? null : levels.firstEntry().getValue().peekFirst();
    }

    public int size() {
        return byId.size();
    }

    /** Every resting order, bids from the best price down, then asks from the best price up, oldest first. */
    public void forEachInOrder(java.util.function.Consumer<Order> action) {
        for (ArrayDeque<Order> queue : bids.values()) {
            queue.forEach(action);
        }
        for (ArrayDeque<Order> queue : asks.values()) {
            queue.forEach(action);
        }
    }
}
