package lowlatency.warmup;

/**
 * The warm-up before the open. It stands at both ends of the live event loop: it puts messages in,
 * marked for the spare engine, and throws away the orders that the spare engine sends.
 */
final class WarmUp {
    /** The calls of each kind that we ask for, with room above the 5,000 of the compiler. */
    static final int ENOUGH = 20_000;
    private static final int SPARE = Loop.SPARE;

    private final Ring in;
    private final Ring out;
    private final Loop loop;
    private final long[] order = new long[Ring.WORDS];

    WarmUp(Ring in, Ring outOfTheSpare, Loop loop) {
        this.in = in;
        out = outOfTheSpare;
        this.loop = loop;
    }

    /**
     * Runs the tape until every kind of message has gone through often enough, and returns the
     * number of orders that came out, which were thrown away.
     */
    long run(Tape tape, boolean loggedOn) {
        if (loggedOn) {
            throw new IllegalStateException("a session is live: no warm-up");
        }
        int count = Math.multiplyExact(rounds(tape), tape.size());
        long last = loop.handled() + count;
        long sent = feed(tape, count);
        boolean finished = false;
        while (!finished || out.waiting() > 0) {
            finished = loop.handled() >= last;
            if (out.take(order)) {
                sent++;
            }
        }
        return sent;
    }

    // snippet:feed
    long feed(Tape tape, int count) {
        long sent = 0;
        for (int i = 0; i < count;) {
            if (tape.put(i, in, SPARE))
                i++;
            if (out.take(order))
                sent++;
        }
        return sent;
    }
    // end-snippet:feed

    /** How often the tape must run. It refuses a tape on which a kind is missing. */
    static int rounds(Tape tape) {
        int rounds = 1;
        for (int kind : new int[] {Engine.TRADE, Engine.BUY, Engine.SELL}) {
            long n = tape.count(kind);
            if (n == 0) {
                throw new IllegalArgumentException("the tape has no message of kind " + kind);
            }
            rounds = Math.max(rounds, (int) Math.ceilDiv(ENOUGH, n));
        }
        return rounds;
    }
}
