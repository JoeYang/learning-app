package lowlatency.warmup;

import java.util.concurrent.atomic.AtomicLong;

/**
 * A ring between two threads, as in session 7: one puts, one takes, and a full ring refuses. The
 * model has two kinds: messages on their way to the event loop, and orders on their way out.
 */
final class Ring {
    static final int SLOTS = 1_024;
    static final int WORDS = 5;
    private final long[] words = new long[SLOTS * WORDS];
    private final AtomicLong tail = new AtomicLong();
    private final AtomicLong head = new AtomicLong();

    /** Returns false, and changes nothing, when the ring is full. */
    boolean offer(long a, long b, long c, long d, long e) {
        long t = tail.getPlain();
        if (t - head.getAcquire() == SLOTS) {
            return false;
        }
        int at = (int) (t & SLOTS - 1) * WORDS;
        words[at] = a;
        words[at + 1] = b;
        words[at + 2] = c;
        words[at + 3] = d;
        words[at + 4] = e;
        tail.setRelease(t + 1);
        return true;
    }

    /** Copies the oldest one into `to` and takes it out, or returns false when there is none. */
    boolean take(long[] to) {
        long h = head.getPlain();
        if (h == tail.getAcquire()) {
            return false;
        }
        System.arraycopy(words, (int) (h & SLOTS - 1) * WORDS, to, 0, WORDS);
        head.setRelease(h + 1);
        return true;
    }

    /** How many are waiting. Exact only while neither side is at work. */
    long waiting() {
        return tail.getAcquire() - head.getAcquire();
    }
}
