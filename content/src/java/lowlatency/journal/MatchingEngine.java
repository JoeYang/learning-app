package lowlatency.journal;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import lowlatency.journal.Journal.Command;
import lowlatency.journal.OrderBook.Order;

/**
 * A single-threaded matching engine with price-time priority. Commands come in from the journal
 * and events go out. The state is a function of the commands applied, and nothing else:
 *
 * <ul>
 *   <li>one thread calls it;
 *   <li>time is the {@code timeNanos} of the command, never the clock;
 *   <li>every collection is walked in a defined order, and there is no randomness;
 *   <li>a command is applied only when its sequence follows the last one.
 * </ul>
 */
public final class MatchingEngine {
    public static final int ACCEPTED = 1;
    public static final int TRADE = 2;
    public static final int CANCELLED = 3;
    public static final int REJECTED = 4;

    public static final int BAD_QUANTITY = 1;
    public static final int DUPLICATE_ID = 2;
    public static final int UNKNOWN_ORDER = 3;

    /**
     * Where events go. ACCEPTED: a is the order id. TRADE: a is the resting (maker) order, b the
     * incoming (taker) order. CANCELLED: a is the order id and quantity what was left. REJECTED: a
     * is the order id and b the reason.
     */
    public interface Events {
        void onEvent(int kind, long a, long b, long priceTicks, long quantity, long timeNanos);
    }

    /** An {@link Events} that keeps only a running digest of what it was told. */
    public static final class Digest implements Events {
        private long value = 1125899906842597L;
        private long count;

        @Override
        public void onEvent(int kind, long a, long b, long priceTicks, long quantity, long timeNanos) {
            value = mix(value, kind);
            value = mix(value, a);
            value = mix(value, b);
            value = mix(value, priceTicks);
            value = mix(value, quantity);
            value = mix(value, timeNanos);
            count++;
        }

        public long value() {
            return value;
        }

        public long count() {
            return count;
        }
    }

    static long mix(long h, long v) {
        long x = (h ^ v) * 0x9E3779B97F4A7C15L;
        return x ^ (x >>> 29);
    }

    /** A snapshot is a header (last sequence, last time, count) and then one fixed record for each order. */
    private static final int HEADER = 8 + 8 + 4;
    private static final int ORDER = 8 + 8 + 1 + 8 + 8;

    private final OrderBook book = new OrderBook();
    private long lastSeq;
    private long lastTimeNanos;

    public long lastSeq() {
        return lastSeq;
    }

    public void apply(Command c, Events out) {
        // snippet:apply
        if (c.seq != lastSeq + 1) {
            throw new IllegalStateException("gap at " + c.seq);
        }
        lastSeq = c.seq;
        lastTimeNanos = c.timeNanos;
        switch (c.type) {
            case Journal.NEW_ORDER -> newOrder(c, out);
            case Journal.CANCEL -> cancel(c, out);
            default -> throw new IllegalStateException(
                "command type " + c.type);
        }
        // end-snippet:apply
    }

    private void newOrder(Command c, Events out) {
        if (c.quantity <= 0) {
            out.onEvent(REJECTED, c.orderId, BAD_QUANTITY, 0, 0, lastTimeNanos);
            return;
        }
        if (book.find(c.orderId) != null) {
            out.onEvent(REJECTED, c.orderId, DUPLICATE_ID, 0, 0, lastTimeNanos);
            return;
        }
        out.onEvent(ACCEPTED, c.orderId, 0, c.priceTicks, c.quantity, lastTimeNanos);
        boolean buy = c.side == Journal.BUY;
        Order taker =
            new Order(c.orderId, c.priceTicks, buy, c.quantity, lastTimeNanos);
        match(taker, out);
        if (taker.quantity > 0) {
            book.add(taker);
        }
    }

    private void match(Order taker, Events out) {
        while (taker.quantity > 0) {
            // snippet:match
            Order maker = book.best(!taker.buy);
            if (maker == null || !crosses(taker, maker)) {
                return;
            }
            long qty = Math.min(taker.quantity, maker.quantity);
            taker.quantity -= qty;
            maker.quantity -= qty;
            out.onEvent(TRADE, maker.id, taker.id,
                maker.priceTicks, qty, lastTimeNanos);
            if (maker.quantity == 0) {
                book.remove(maker);
            }
            // end-snippet:match
        }
    }

    private static boolean crosses(Order taker, Order maker) {
        return taker.buy
            ? taker.priceTicks >= maker.priceTicks
            : taker.priceTicks <= maker.priceTicks;
    }

    private void cancel(Command c, Events out) {
        Order order = book.find(c.orderId);
        if (order == null) {
            out.onEvent(REJECTED, c.orderId, UNKNOWN_ORDER, 0, 0, lastTimeNanos);
            return;
        }
        book.remove(order);
        out.onEvent(CANCELLED, order.id, 0, order.priceTicks, order.quantity, lastTimeNanos);
    }

    /** A digest of the whole state: the last sequence and time, and every resting order in book order. */
    public long stateDigest() {
        long[] h = {mix(mix(1125899906842597L, lastSeq), lastTimeNanos)};
        book.forEachInOrder(o -> {
            h[0] = mix(h[0], o.id);
            h[0] = mix(h[0], o.priceTicks);
            h[0] = mix(h[0], o.buy ? 1 : 0);
            h[0] = mix(h[0], o.quantity);
            h[0] = mix(h[0], o.enteredNanos);
        });
        return h[0];
    }

    public int restingOrders() {
        return book.size();
    }

    // snippet:snapshot
    public byte[] snapshot() {
        int size = HEADER + book.size() * ORDER;
        ByteBuffer buf = ByteBuffer.allocate(size)
            .order(ByteOrder.LITTLE_ENDIAN);
        buf.putLong(lastSeq).putLong(lastTimeNanos);
        buf.putInt(book.size());
        book.forEachInOrder(o -> buf
            .putLong(o.id).putLong(o.priceTicks)
            .put((byte) (o.buy ? 1 : 0))
            .putLong(o.quantity).putLong(o.enteredNanos));
        return buf.array();
    }
    // end-snippet:snapshot

    public static MatchingEngine restore(byte[] bytes) {
        // snippet:restore
        ByteBuffer buf = ByteBuffer.wrap(bytes)
            .order(ByteOrder.LITTLE_ENDIAN);
        MatchingEngine engine = new MatchingEngine();
        engine.lastSeq = buf.getLong();
        engine.lastTimeNanos = buf.getLong();
        int n = buf.getInt();
        if (buf.remaining() != n * ORDER) {
            throw new IllegalArgumentException("bad snapshot");
        }
        for (; n > 0; n--) {
            engine.book.add(readOrder(buf));
        }
        // end-snippet:restore
        return engine;
    }

    private static Order readOrder(ByteBuffer buf) {
        long id = buf.getLong();
        long price = buf.getLong();
        boolean buy = buf.get() == 1;
        long quantity = buf.getLong();
        long entered = buf.getLong();
        return new Order(id, price, buy, quantity, entered);
    }
}
