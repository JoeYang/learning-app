package lowlatency.codec;

import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;
import java.nio.ByteOrder;

/**
 * The layout of our new order, in the shape that SBE gives a message: a header of four numbers, a
 * block of fixed fields, then texts, each with its length in front. Version 1 added a field at the
 * end of the block.
 */
final class Layout {
    private Layout() {}

    static final int LENGTH = 0;
    static final int TEMPLATE = 2;
    static final int SCHEMA = 4;
    static final int VERSION = 6;
    static final int HEADER = 8;

    static final int ID = 0;
    static final int PRICE = 8;
    static final int QTY = 16;
    static final int SYMBOL = 20;
    static final int SIDE = 24;
    /** The length of the block in version 0, and where version 1 put its new field. */
    static final int MIN_QTY = 25;
    static final int BLOCK_0 = 25;
    static final int BLOCK_1 = 29;

    /** The value that says: this field was not sent. */
    static final int NONE = Integer.MIN_VALUE;

    static final ValueLayout.OfLong LONG =
        ValueLayout.JAVA_LONG_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);
    static final ValueLayout.OfInt INT =
        ValueLayout.JAVA_INT_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);
    static final ValueLayout.OfShort SHORT =
        ValueLayout.JAVA_SHORT_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);

    static int u16(MemorySegment seg, long at) {
        return seg.get(SHORT, at) & 0xffff;
    }
}
