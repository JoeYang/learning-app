package lowlatency.codec;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * The header that starts every message, in the style of the SBE standard header: four unsigned
 * 16-bit fields, little-endian, 8 bytes in all. {@code blockLength} is the length of the fixed
 * part of the message that follows, so a reader that does not know a newer field can still step
 * over it.
 *
 * <p>The encoder and the decoder are flyweights: one object that is pointed at a message with
 * {@code wrap}. They hold a buffer and an offset, and nothing else.
 */
public final class MessageHeaderCodec {
    public static final int ENCODED_LENGTH = 8;

    // snippet:layout
    private static final int BLOCK_AT = 0;
    private static final int TEMPLATE_AT = 2;
    private static final int SCHEMA_AT = 4;
    private static final int VERSION_AT = 6;
    // end-snippet:layout

    private MessageHeaderCodec() {}

    /** A buffer is little-endian only if its order says so: the default of a new one is big-endian. */
    static ByteBuffer requireLittleEndian(ByteBuffer buffer) {
        if (buffer.order() != ByteOrder.LITTLE_ENDIAN) {
            throw new IllegalArgumentException(
                "the buffer must be little-endian: call order(ByteOrder.LITTLE_ENDIAN)");
        }
        return buffer;
    }

    /** Reads a header from a buffer. */
    public static final class Decoder {
        private ByteBuffer buffer;
        private int offset;

        public Decoder wrap(ByteBuffer buffer, int offset) {
            this.buffer = requireLittleEndian(buffer);
            this.offset = offset;
            return this;
        }

        // snippet:header-read
        public int blockLength() {
            return buffer.getShort(offset + BLOCK_AT) & 0xFFFF;
        }

        public int templateId() {
            return buffer.getShort(offset + TEMPLATE_AT) & 0xFFFF;
        }
        // end-snippet:header-read

        public int schemaId() {
            return buffer.getShort(offset + SCHEMA_AT) & 0xFFFF;
        }

        public int version() {
            return buffer.getShort(offset + VERSION_AT) & 0xFFFF;
        }
    }

    /** Writes a header into a buffer. */
    public static final class Encoder {
        private ByteBuffer buffer;
        private int offset;

        public Encoder wrap(ByteBuffer buffer, int offset) {
            this.buffer = requireLittleEndian(buffer);
            this.offset = offset;
            return this;
        }

        public Encoder blockLength(int value) {
            buffer.putShort(offset + BLOCK_AT, (short) value);
            return this;
        }

        public Encoder templateId(int value) {
            buffer.putShort(offset + TEMPLATE_AT, (short) value);
            return this;
        }

        public Encoder schemaId(int value) {
            buffer.putShort(offset + SCHEMA_AT, (short) value);
            return this;
        }

        public Encoder version(int value) {
            buffer.putShort(offset + VERSION_AT, (short) value);
            return this;
        }
    }
}
