package lowlatency.warmup;

import java.util.concurrent.atomic.AtomicLong;

/**
 * The event loop. There is one, and it runs all day: in the warm-up as in live trading it takes the
 * next message from the same ring, and hands it to the engine that the message names.
 */
final class Loop implements Runnable {
    static final int LIVE = 0;
    static final int SPARE = 1;
    private final Ring in;
    private final Engine[] engines;
    private final long[] msg = new long[Ring.WORDS];
    private final AtomicLong handled = new AtomicLong();
    private volatile boolean stopped;

    Loop(Ring in, Engine live, Engine spare) {
        this.in = in;
        engines = new Engine[] {live, spare};
    }

    @Override
    public void run() {
        while (!stopped) {
            if (in.take(msg)) {
                engines[(int) msg[0]]
                    .on((int) msg[1], (int) msg[2], msg[3], msg[4]);
                handled.setRelease(handled.getPlain() + 1);
            } else {
                Thread.onSpinWait();
            }
        }
    }

    /** The messages that are done with. An empty ring does not say so: the last may be at work. */
    long handled() {
        return handled.getAcquire();
    }

    void stop() {
        stopped = true;
    }
}
