package lowlatency.reuse;

import java.nio.charset.StandardCharsets;

/**
 * A log line two ways: {@code slow} builds a new String for each tick, {@code fast} writes the
 * same text into a byte array that is made once. Numbers are not negative.
 */
final class TickLog {
    private final byte[] buf = new byte[64];
    private int at;

    // snippet:log
    String slow(long id, long px) {
        return "tick " + id + " " + px;
    }

    TickLog fast(long id, long px) {
        at = 0;
        text("tick ").number(id);
        text(" ").number(px);
        return this;
    }
    // end-snippet:log

    TickLog text(String s) {
        for (int i = 0; i < s.length(); i++) {
            buf[at++] = (byte) s.charAt(i);
        }
        return this;
    }

    TickLog number(long value) {
        int digits = 1;
        for (long rest = value; rest >= 10; rest /= 10) {
            digits++;
        }
        long v = value;
        for (int i = at + digits - 1; i >= at; i--) {
            buf[i] = (byte) ('0' + v % 10);
            v /= 10;
        }
        at += digits;
        return this;
    }

    /** The line as a String. It allocates, so only a check or a slow reader calls it. */
    String line() {
        return new String(buf, 0, at, StandardCharsets.US_ASCII);
    }
}
