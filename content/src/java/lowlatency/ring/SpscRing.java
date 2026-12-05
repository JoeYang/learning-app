package lowlatency.ring;

/**
 * A single-producer, single-consumer ring of pre-allocated slots, in the style of the Disruptor.
 *
 * <p>Each sequence has one writer: the producer writes {@code published}, and the consumer writes
 * {@code consumed}. So neither needs a compare-and-swap. A slot is written with plain stores, and
 * then made visible with one release store of its sequence; the other side reads that sequence
 * with an acquire load, and so sees every plain store that came before it.
 *
 * <p>The ring holds a power of two slots, so a sequence becomes a slot index with one AND. The
 * sequences only ever grow, and the same slot is used again every {@code size} sequences.
 */
public final class SpscRing {
    /** One slot. It is made once, and written over for ever. */
    public static final class Event {
        public long sequence;
        public long value;
    }

    /** What the consumer does with a slot. */
    public interface Handler {
        void onEvent(Event event);
    }

    private final Event[] slots;
    private final int mask;
    private final Sequence published = new Sequence();
    private final Sequence consumed = new Sequence();
    /** Producer only: the last sequence claimed, and the last value of {@code consumed} it has seen. */
    private final PaddedCursor producer = new PaddedCursor();
    /** Consumer only: the last sequence consumed, and the last value of {@code published} it has seen. */
    private final PaddedCursor consumer = new PaddedCursor();

    public SpscRing(int size) {
        if (size < 2 || Integer.bitCount(size) != 1) {
            throw new IllegalArgumentException("the size must be a power of two: " + size);
        }
        this.slots = new Event[size];
        for (int i = 0; i < size; i++) {
            slots[i] = new Event();
        }
        this.mask = size - 1;
    }

    public int size() {
        return slots.length;
    }

    /** The slot of a sequence. */
    public Event slot(long sequence) {
        return slots[(int) sequence & mask];
    }

    // snippet:claim
    public long tryClaim(int count) {
        if (count < 1 || count > slots.length) {
            throw new IllegalArgumentException("bad " + count);
        }
        long next = producer.position + count;
        long wrapPoint = next - slots.length;
        if (wrapPoint > producer.seen) {
            producer.seen = consumed.getAcquire();
            if (wrapPoint > producer.seen) {
                return -1; // full: a lap behind
            }
        }
        producer.position = next;
        return next;
    }
    // end-snippet:claim

    // snippet:publish
    public void publish(long highest) {
        published.setRelease(highest);
    }
    // end-snippet:publish

    public int consume(Handler handler) {
        // snippet:consume
        long next = consumer.position + 1;
        if (next > consumer.seen) {
            consumer.seen = published.getAcquire();
            if (next > consumer.seen) {
                return 0;
            }
        }
        long highest = consumer.seen;
        for (long s = next; s <= highest; s++) {
            handler.onEvent(slot(s));
        }
        consumer.position = highest;
        consumed.setRelease(highest);
        // end-snippet:consume
        return (int) (highest - next + 1);
    }
}

/** Two plain longs that one thread owns, with padding on both sides. */
final class PaddedCursor extends CursorRightPadding {}

class CursorLeftPadding {
    protected long p01, p02, p03, p04, p05, p06, p07, p08,
        p09, p10, p11, p12, p13, p14, p15;
}

class CursorFields extends CursorLeftPadding {
    long position = -1L;
    long seen = -1L;
}

class CursorRightPadding extends CursorFields {
    protected long q01, q02, q03, q04, q05, q06, q07, q08,
        q09, q10, q11, q12, q13, q14, q15;
}
