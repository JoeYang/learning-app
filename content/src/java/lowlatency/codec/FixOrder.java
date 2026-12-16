package lowlatency.codec;

/**
 * Writes the same order as FIX text, into an array that is used again. The body comes first, at a
 * fixed place; then its length is known, and the front is written backwards before it.
 */
final class FixOrder {
    static final byte END = 1;
    private static final int BODY = 32;
    private static final byte[] FRONT = ascii("8=FIX.4.4\u00019=");
    private static final byte[] TYPE = ascii("35=D\u0001");
    private final byte[] line = new byte[512];
    private int from;
    private int to;

    private static byte[] ascii(String text) {
        return text.getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    }

    /** Where the message starts in the array. */
    int from() {
        return from;
    }

    int length() {
        return to - from;
    }

    byte[] line() {
        return line;
    }

    /** The price is a count of ten-thousandths. */
    void write(long id, long price, int qty, byte[] symbol, char side, byte[] account) {
        to = BODY;
        bytes(TYPE);
        tag(1);
        bytes(account);
        end();
        tag(11);
        digits(id);
        end();
        tag(55);
        bytes(symbol);
        end();
        tag(54);
        line[to++] = (byte) side;
        end();
        tag(38);
        digits(qty);
        end();
        tag(44);
        price(price);
        end();
        front(to - BODY);
        int sum = sum(line, from, to);
        tag(10);
        line[to++] = (byte) ('0' + sum / 100);
        line[to++] = (byte) ('0' + sum / 10 % 10);
        line[to++] = (byte) ('0' + sum % 10);
        end();
    }

    /** The sum of the bytes, cut to one byte. */
    static int sum(byte[] line, int i, int end) {
        int sum = 0;
        for (; i < end; i++)
            sum += line[i];
        return sum & 0xff;
    }

    private void front(int bodyLength) {
        from = BODY;
        line[--from] = END;
        int n = bodyLength;
        do {
            line[--from] = (byte) ('0' + n % 10);
            n /= 10;
        } while (n > 0);
        from -= FRONT.length;
        System.arraycopy(FRONT, 0, line, from, FRONT.length);
    }

    private void bytes(byte[] text) {
        System.arraycopy(text, 0, line, to, text.length);
        to += text.length;
    }

    private void tag(int number) {
        digits(number);
        line[to++] = '=';
    }

    private void end() {
        line[to++] = END;
    }

    private void digits(long n) {
        if (n < 0) {
            throw new IllegalArgumentException("a negative number: " + n);
        }
        int width = 1;
        for (long rest = n / 10; rest > 0; rest /= 10) {
            width++;
        }
        for (int i = to + width - 1; i >= to; i--) {
            line[i] = (byte) ('0' + n % 10);
            n /= 10;
        }
        to += width;
    }

    private void price(long tenThousandths) {
        digits(tenThousandths / 10_000);
        line[to++] = '.';
        long part = tenThousandths % 10_000;
        for (int unit = 1_000; unit > 0; unit /= 10) {
            line[to++] = (byte) ('0' + part / unit % 10);
        }
    }
}
