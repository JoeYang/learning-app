package lowlatency.bytes;

import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;
import java.nio.ByteOrder;

/**
 * A flyweight over a tick message of 16 bytes, little-endian. One object is pointed at a message
 * with {@code wrap}: it holds a segment and an offset and nothing else, so reading a field makes
 * no object. The segment may be on the heap or off it.
 */
final class TickView {
    static final int SIZE = 16;

    private static final ValueLayout.OfLong LONG =
        ValueLayout.JAVA_LONG_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);
    private static final ValueLayout.OfInt INT =
        ValueLayout.JAVA_INT_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);

    private MemorySegment seg;
    private long at;

    TickView wrap(MemorySegment seg, long at) {
        this.seg = seg;
        this.at = at;
        return this;
    }

    // snippet:read
    static final int PX = 0;
    static final int QTY = 8;
    static final int INST = 12;

    long price() {
        return seg.get(LONG, at + PX);
    }
    // end-snippet:read

    int quantity() {
        return seg.get(INT, at + QTY);
    }

    int instrument() {
        return seg.get(INT, at + INST);
    }

    TickView set(long price, int quantity, int instrument) {
        seg.set(LONG, at + PX, price);
        seg.set(INT, at + QTY, quantity);
        seg.set(INT, at + INST, instrument);
        return this;
    }
}
