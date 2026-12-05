package lowlatency.codec;

import java.lang.management.ManagementFactory;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

/**
 * Runs every behaviour that the slides of session 2 claim. A failure throws, so the JVM exits 1.
 */
public final class Check {
    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    private static ByteBuffer buffer(int size) {
        return ByteBuffer.allocateDirect(size).order(ByteOrder.LITTLE_ENDIAN);
    }

    private static byte[] bytes(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }

    /** Writes one message, header first, and answers where the next one goes. */
    private static int encode(ByteBuffer buf, int at, long id, long price, int qty, int side,
            int tif, String account) {
        MessageHeaderCodec.Encoder header = new MessageHeaderCodec.Encoder();
        NewOrderCodec.Encoder order = new NewOrderCodec.Encoder();
        byte[] name = bytes(account);
        order.wrapAndApplyHeader(buf, at, header)
            .orderId(id).priceE4(price).quantity(qty).instrumentId(4001).side(side)
            .timeInForce(tif)
            .putAccount(name, name.length);
        return order.limit();
    }

    public static void main(String[] args) {
        roundTripsMessagesBackToBack();
        littleEndianOnTheWire();
        refusesABigEndianBuffer();
        newReaderOnOldMessage();
        oldReaderOnNewMessage();
        staleView();
        noAllocationWhileReading();
        System.out.println("codec: ok");
    }

    static void roundTripsMessagesBackToBack() {
        ByteBuffer buf = buffer(1024);
        int second = encode(buf, 0, 1001, 1_012_500, 300, 0, 1, "ACME");
        int third = encode(buf, second, 1002, 1_012_600, 50, 1, 2, "FUND-7");
        int end = encode(buf, third, 1003, 999_900, 1, 0, 0, "X");
        expect(second == 8 + 26 + 2 + 4, "first message length " + second);
        expect(end == third + 8 + 26 + 2 + 1, "third message ends where it should");

        MessageHeaderCodec.Decoder header = new MessageHeaderCodec.Decoder();
        NewOrderCodec.Decoder order = new NewOrderCodec.Decoder();
        byte[] dst = new byte[64];
        long[] ids = {1001, 1002, 1003};
        long[] prices = {1_012_500, 1_012_600, 999_900};
        int[] quantities = {300, 50, 1};
        String[] accounts = {"ACME", "FUND-7", "X"};
        int at = 0;
        for (int i = 0; i < 3; i++) {
            order.wrapAndApplyHeader(buf, at, header);
            expect(header.templateId() == NewOrderCodec.TEMPLATE_ID, "template id");
            expect(header.schemaId() == NewOrderCodec.SCHEMA_ID, "schema id");
            expect(header.version() == NewOrderCodec.VERSION, "version");
            expect(header.blockLength() == NewOrderCodec.BLOCK_LENGTH, "block length");
            expect(order.orderId() == ids[i], "order id " + i);
            expect(order.priceE4() == prices[i], "price " + i);
            expect(order.quantity() == quantities[i], "quantity " + i);
            expect(order.instrumentId() == 4001, "instrument " + i);
            expect(order.side() == (i == 1 ? 1 : 0), "side " + i);
            expect(order.timeInForce() == (i == 2 ? 0 : i + 1), "time in force " + i);
            int length = order.getAccount(dst);
            expect(new String(dst, 0, length, StandardCharsets.US_ASCII).equals(accounts[i]),
                "account " + i);
            at = order.limit();
        }
        expect(at == end, "reading ended where writing ended");
    }

    static void littleEndianOnTheWire() {
        ByteBuffer buf = buffer(64);
        encode(buf, 0, 0x0102030405060708L, 1, 1, 0, 0, "A");
        int blockAt = MessageHeaderCodec.ENCODED_LENGTH;
        expect(buf.get(blockAt) == 0x08, "the low byte of the id comes first");
        expect(buf.get(blockAt + 7) == 0x01, "the high byte of the id comes last");
        expect((buf.get(0) & 0xFF) == NewOrderCodec.BLOCK_LENGTH, "block length, low byte first");
        expect(buf.get(1) == 0, "block length, high byte second");
    }

    static void refusesABigEndianBuffer() {
        ByteBuffer big = ByteBuffer.allocate(64);
        try {
            new NewOrderCodec.Decoder().wrap(big, 0, NewOrderCodec.BLOCK_LENGTH);
        } catch (IllegalArgumentException e) {
            expect(e.getMessage().contains("little-endian"), "the message names the order");
            return;
        }
        throw new AssertionError("a big-endian buffer was accepted");
    }

    /** A version 1 message is 25 bytes of block. The new decoder reads it, and sees no time in force. */
    static void newReaderOnOldMessage() {
        ByteBuffer buf = buffer(128);
        MessageHeaderCodec.Encoder header = new MessageHeaderCodec.Encoder();
        header.wrap(buf, 0).blockLength(NewOrderCodec.BLOCK_LENGTH_V1)
            .templateId(NewOrderCodec.TEMPLATE_ID).schemaId(NewOrderCodec.SCHEMA_ID).version(1);
        int block = MessageHeaderCodec.ENCODED_LENGTH;
        buf.putLong(block + NewOrderCodec.ORDER_ID_AT, 77);
        buf.putLong(block + NewOrderCodec.PRICE_AT, 5_000);
        buf.putInt(block + NewOrderCodec.QUANTITY_AT, 9);
        buf.putInt(block + NewOrderCodec.INSTRUMENT_AT, 4001);
        buf.put(block + NewOrderCodec.SIDE_AT, (byte) 1);
        int accountAt = block + NewOrderCodec.BLOCK_LENGTH_V1;
        buf.putShort(accountAt, (short) 3);
        buf.put(accountAt + 2, bytes("OLD"), 0, 3);

        MessageHeaderCodec.Decoder h = new MessageHeaderCodec.Decoder();
        NewOrderCodec.Decoder order = new NewOrderCodec.Decoder().wrapAndApplyHeader(buf, 0, h);
        expect(order.orderId() == 77 && order.quantity() == 9 && order.side() == 1, "the old fields");
        expect(order.timeInForce() == NewOrderCodec.TIME_IN_FORCE_NULL, "the new field is null");
        byte[] dst = new byte[8];
        int length = order.getAccount(dst);
        expect(new String(dst, 0, length, StandardCharsets.US_ASCII).equals("OLD"),
            "the account is found after the shorter block");
    }

    /** A version 1 reader knows 25 bytes. It reads those, and steps over the rest by the header's block length. */
    static void oldReaderOnNewMessage() {
        ByteBuffer buf = buffer(128);
        int end = encode(buf, 0, 88, 6_000, 4, 0, 2, "NEWER");
        MessageHeaderCodec.Decoder header = new MessageHeaderCodec.Decoder().wrap(buf, 0);
        int block = MessageHeaderCodec.ENCODED_LENGTH;
        expect(header.blockLength() == NewOrderCodec.BLOCK_LENGTH, "the header says 26");
        expect(buf.getLong(block + NewOrderCodec.ORDER_ID_AT) == 88, "the id, at its offset");
        expect(buf.getInt(block + NewOrderCodec.QUANTITY_AT) == 4, "the quantity, at its offset");
        int accountAt = block + header.blockLength();
        int length = buf.getShort(accountAt) & 0xFFFF;
        expect(length == 5, "the length of the account");
        expect(accountAt + 2 + length == end, "the next message starts where it should");
        int wrongAt = block + NewOrderCodec.BLOCK_LENGTH_V1;
        expect((buf.getShort(wrongAt) & 0xFFFF) != 5, "a reader that guessed 25 would read rubbish");
    }

    /** A flyweight is a view. When the bytes change, or it is pointed elsewhere, what it reads changes. */
    static void staleView() {
        ByteBuffer buf = buffer(256);
        int second = encode(buf, 0, 1, 100, 10, 0, 0, "A");
        encode(buf, second, 2, 200, 20, 1, 0, "B");

        MessageHeaderCodec.Decoder header = new MessageHeaderCodec.Decoder();
        NewOrderCodec.Decoder view = new NewOrderCodec.Decoder().wrapAndApplyHeader(buf, 0, header);
        long copied = view.orderId();
        expect(copied == 1, "the first message");

        encode(buf, 0, 9, 900, 90, 0, 0, "A");
        expect(view.orderId() == 9, "the view now shows the new bytes in the same place");
        expect(copied == 1, "a copied value does not change");

        view.wrapAndApplyHeader(buf, second, header);
        expect(view.orderId() == 2, "pointed at the next message, it shows that one");
    }

    static void noAllocationWhileReading() {
        com.sun.management.ThreadMXBean bean =
            (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
        ByteBuffer buf = buffer(256);
        int end = encode(buf, 0, 5, 100, 10, 0, 1, "ACME");
        MessageHeaderCodec.Decoder header = new MessageHeaderCodec.Decoder();
        NewOrderCodec.Decoder order = new NewOrderCodec.Decoder();
        byte[] dst = new byte[16];
        long sink = 0;
        for (int i = 0; i < 200_000; i++) {
            sink += readOnce(buf, header, order, dst);
        }
        long before = bean.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < 2_000_000; i++) {
            sink += readOnce(buf, header, order, dst);
        }
        long allocated = bean.getCurrentThreadAllocatedBytes() - before;
        expect(sink != 0 && end > 0, "the loop ran");
        expect(allocated < 16 * 1024, "2,000,000 decodes allocated " + allocated + " bytes");
    }

    private static long readOnce(ByteBuffer buf, MessageHeaderCodec.Decoder header,
            NewOrderCodec.Decoder order, byte[] dst) {
        order.wrapAndApplyHeader(buf, 0, header);
        return order.orderId() + order.priceE4() + order.quantity() + order.getAccount(dst);
    }
}
