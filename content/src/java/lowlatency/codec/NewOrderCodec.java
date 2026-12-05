package lowlatency.codec;

import java.nio.ByteBuffer;

/**
 * A new-order message, laid out the way an SBE schema lays one out: the fixed fields first, in a
 * block of known length, and then the variable data, which is read in order. Everything is
 * little-endian, and each field sits at a fixed offset from the start of the block.
 *
 * <p>Version 1 had the fields up to {@code side} (25 bytes). Version 2 added {@code timeInForce}
 * at the end of the block (26 bytes). A field is only ever added at the end of the block, and
 * none is moved or changed, so a reader of either version can read a message of the other.
 *
 * <p>The price is fixed-point: a count of 1/10,000, so 101.25 is 1,012,500.
 */
public final class NewOrderCodec {
    public static final int TEMPLATE_ID = 1;
    public static final int SCHEMA_ID = 7;
    public static final int VERSION = 2;

    public static final int BLOCK_LENGTH_V1 = 25;
    public static final int BLOCK_LENGTH = 26;
    /** The null value of an unsigned 8-bit field, as SBE has it. */
    public static final int TIME_IN_FORCE_NULL = 255;

    // snippet:offsets
    static final int ORDER_ID_AT = 0; // int64
    static final int PRICE_AT = 8; // int64, 1/10,000
    static final int QUANTITY_AT = 16; // int32
    static final int INSTRUMENT_AT = 20; // int32
    static final int SIDE_AT = 24; // uint8
    static final int TIME_IN_FORCE_AT = 25; // uint8, since 2
    // end-snippet:offsets

    private static final int LENGTH_PREFIX = 2;

    private NewOrderCodec() {}

    /** Reads a message. Point it with {@code wrap}, read the fields, then the account. */
    public static final class Decoder {
        private ByteBuffer buffer;
        private int offset;
        private int actingBlockLength;
        private int limit;

        // snippet:decoder-wrap
        public Decoder wrap(ByteBuffer buf, int at, int block) {
            buffer = MessageHeaderCodec.requireLittleEndian(buf);
            offset = at;
            actingBlockLength = block;
            limit = at + block;
            return this;
        }
        // end-snippet:decoder-wrap

        /** Reads the header at {@code offset}, then points at the block that follows it. */
        public Decoder wrapAndApplyHeader(ByteBuffer buffer, int offset,
                MessageHeaderCodec.Decoder header) {
            header.wrap(buffer, offset);
            return wrap(buffer, offset + MessageHeaderCodec.ENCODED_LENGTH,
                header.blockLength());
        }

        // snippet:decoder-fields
        public long orderId() {
            return buffer.getLong(offset + ORDER_ID_AT);
        }

        public long priceE4() {
            return buffer.getLong(offset + PRICE_AT);
        }
        // end-snippet:decoder-fields

        public int quantity() {
            return buffer.getInt(offset + QUANTITY_AT);
        }

        public int instrumentId() {
            return buffer.getInt(offset + INSTRUMENT_AT);
        }

        public int side() {
            return buffer.get(offset + SIDE_AT) & 0xFF;
        }

        // snippet:decoder-version
        public int timeInForce() {
            if (actingBlockLength <= TIME_IN_FORCE_AT) {
                return TIME_IN_FORCE_NULL; // a version 1 message
            }
            return buffer.get(offset + TIME_IN_FORCE_AT) & 0xFF;
        }
        // end-snippet:decoder-version

        public int accountLength() {
            return buffer.getShort(limit) & 0xFFFF;
        }

        // snippet:decoder-var
        public int getAccount(byte[] dst) {
            int length = accountLength();
            buffer.get(limit + LENGTH_PREFIX, dst, 0, length);
            limit += LENGTH_PREFIX + length;
            return length;
        }
        // end-snippet:decoder-var

        /** The offset just after what has been read: the start of the next message, once the account is read. */
        public int limit() {
            return limit;
        }
    }

    /** Writes a message. The fixed fields can be set in any order; the account comes last. */
    public static final class Encoder {
        private ByteBuffer buffer;
        private int offset;
        private int limit;

        public Encoder wrap(ByteBuffer buffer, int offset) {
            this.buffer = MessageHeaderCodec.requireLittleEndian(buffer);
            this.offset = offset;
            this.limit = offset + BLOCK_LENGTH;
            return this;
        }

        /** Writes the header at {@code offset}, then points at the block that follows it. */
        public Encoder wrapAndApplyHeader(ByteBuffer buffer, int offset,
                MessageHeaderCodec.Encoder header) {
            header.wrap(buffer, offset)
                .blockLength(BLOCK_LENGTH)
                .templateId(TEMPLATE_ID)
                .schemaId(SCHEMA_ID)
                .version(VERSION);
            return wrap(buffer, offset + MessageHeaderCodec.ENCODED_LENGTH);
        }

        public Encoder orderId(long value) {
            buffer.putLong(offset + ORDER_ID_AT, value);
            return this;
        }

        public Encoder priceE4(long value) {
            buffer.putLong(offset + PRICE_AT, value);
            return this;
        }

        public Encoder quantity(int value) {
            buffer.putInt(offset + QUANTITY_AT, value);
            return this;
        }

        public Encoder instrumentId(int value) {
            buffer.putInt(offset + INSTRUMENT_AT, value);
            return this;
        }

        public Encoder side(int value) {
            buffer.put(offset + SIDE_AT, (byte) value);
            return this;
        }

        public Encoder timeInForce(int value) {
            buffer.put(offset + TIME_IN_FORCE_AT, (byte) value);
            return this;
        }

        public Encoder putAccount(byte[] src, int length) {
            buffer.putShort(limit, (short) length);
            buffer.put(limit + LENGTH_PREFIX, src, 0, length);
            limit += LENGTH_PREFIX + length;
            return this;
        }

        /** The offset just after the message: where the next one goes. */
        public int limit() {
            return limit;
        }
    }
}
