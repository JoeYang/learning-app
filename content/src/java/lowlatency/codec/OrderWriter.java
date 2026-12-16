package lowlatency.codec;

import static lowlatency.codec.Layout.HEADER;
import static lowlatency.codec.Layout.INT;
import static lowlatency.codec.Layout.LONG;
import static lowlatency.codec.Layout.SHORT;

import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;

/** Writes a new order into memory that is used again and again. Nothing clears that memory. */
final class OrderWriter {
    static final int TEMPLATE_ID = 2;
    static final int SCHEMA_ID = 7;
    private MemorySegment seg;
    private long start;
    private long block;
    private long next;

    /** Starts a message of version 1, with every optional field marked as not sent. */
    OrderWriter begin(MemorySegment s, long at) {
        beginOver(s, at);
        return minQty(Layout.NONE);
    }

    /** The mistake of the second case: it leaves in place whatever the last message wrote. */
    OrderWriter beginOver(MemorySegment s, long at) {
        return header(s, at, Layout.BLOCK_1, 1);
    }

    /** Starts a message as a sender of version 0 does. */
    OrderWriter beginOld(MemorySegment s, long at) {
        return header(s, at, Layout.BLOCK_0, 0);
    }

    private OrderWriter header(MemorySegment s, long at, int length, int version) {
        seg = s;
        start = at;
        block = at + HEADER;
        next = block + length;
        s.set(SHORT, at + Layout.LENGTH, (short) length);
        s.set(SHORT, at + Layout.TEMPLATE, (short) TEMPLATE_ID);
        s.set(SHORT, at + Layout.SCHEMA, (short) SCHEMA_ID);
        s.set(SHORT, at + Layout.VERSION, (short) version);
        return this;
    }

    OrderWriter id(long id) {
        seg.set(LONG, block + Layout.ID, id);
        return this;
    }

    OrderWriter price(long ticks) {
        seg.set(LONG, block + Layout.PRICE, ticks);
        return this;
    }

    OrderWriter qty(int qty) {
        seg.set(INT, block + Layout.QTY, qty);
        return this;
    }

    OrderWriter symbol(int number) {
        seg.set(INT, block + Layout.SYMBOL, number);
        return this;
    }

    OrderWriter side(char side) {
        seg.set(ValueLayout.JAVA_BYTE, block + Layout.SIDE, (byte) side);
        return this;
    }

    /** New in version 1. */
    OrderWriter minQty(int qty) {
        seg.set(INT, block + Layout.MIN_QTY, qty);
        return this;
    }

    /** The account, then the note: in that order, and both, even when one is empty. */
    OrderWriter text(byte[] text) {
        if (text.length > 0xffff) {
            throw new IllegalArgumentException("a text of " + text.length + " bytes");
        }
        seg.set(SHORT, next, (short) text.length);
        MemorySegment.copy(text, 0, seg, ValueLayout.JAVA_BYTE, next + 2, text.length);
        next += 2 + text.length;
        return this;
    }

    /** The bytes of the whole message. */
    int size() {
        return (int) (next - start);
    }
}
