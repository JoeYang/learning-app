package lowlatency.codec;

import static lowlatency.codec.Layout.HEADER;
import static lowlatency.codec.Layout.INT;
import static lowlatency.codec.Layout.LENGTH;
import static lowlatency.codec.Layout.LONG;
import static lowlatency.codec.Layout.MIN_QTY;
import static lowlatency.codec.Layout.NONE;
import static lowlatency.codec.Layout.VERSION;
import static lowlatency.codec.Layout.u16;

import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;

/**
 * Reads a new order where it lies. The fixed fields may be read in any order. The texts follow one
 * cursor: the account first, then the note, each once. With `checked`, another order throws;
 * without it the reader returns the bytes of another field, as a codec with no checks does.
 */
final class OrderReader {
    private final boolean checked;
    private MemorySegment seg;
    private long block;
    private int version;
    private long next;
    private int texts;

    OrderReader(boolean checked) {
        this.checked = checked;
    }

    // snippet:wrap
    void wrap(MemorySegment s,
            long at) {
        seg = s;
        block = at + HEADER;
        version = u16(s, at + VERSION);
        next = block
            + u16(s, at + LENGTH);
        texts = 0;
    }
    // end-snippet:wrap

    /** The mistake of the first case: it trusts its own constants, and not the header. */
    void wrapWithOwn(MemorySegment s, long at, int ownLength, int ownVersion) {
        wrap(s, at);
        version = ownVersion;
        next = block + ownLength;
    }

    long id() {
        return seg.get(LONG, block + Layout.ID);
    }

    long price() {
        return seg.get(LONG, block + Layout.PRICE);
    }

    int qty() {
        return seg.get(INT, block + Layout.QTY);
    }

    int symbol() {
        return seg.get(INT, block + Layout.SYMBOL);
    }

    char side() {
        return (char) seg.get(ValueLayout.JAVA_BYTE, block + Layout.SIDE);
    }

    // snippet:minQty
    int minQty() {
        return version < 1
            ? NONE
            : seg.get(INT,
                block + MIN_QTY);
    }
    // end-snippet:minQty

    /** Copies the account into `to`, and returns its length. */
    int account(byte[] to) {
        return text(0, to);
    }

    /** Copies the note into `to`, and returns its length. It comes after the account. */
    int note(byte[] to) {
        return text(1, to);
    }

    private int text(int field, byte[] to) {
        if (checked && field != texts) {
            throw new IllegalStateException("text " + field + " out of order, after " + texts);
        }
        texts++;
        int length = u16(seg, next);
        MemorySegment.copy(seg, ValueLayout.JAVA_BYTE, next + 2, to, 0, length);
        next += 2 + length;
        return length;
    }
}
