package lowlatency.warmup;

import java.util.Random;

/** The messages of a warm-up. Real ones are recorded; the model makes some up from a seed. */
final class Tape {
    static final int SYMBOLS = 64;
    private final int[] kind;
    private final int[] symbol;
    private final long[] price;
    private final long[] qty;

    private Tape(int size) {
        kind = new int[size];
        symbol = new int[size];
        price = new long[size];
        qty = new long[size];
    }

    /** Trades and orders of the kinds given, in equal parts. One order in fifty is too large. */
    static Tape of(int size, long seed, int... kinds) {
        Tape tape = new Tape(size);
        Random random = new Random(seed);
        long[] last = new long[SYMBOLS];
        for (int i = 0; i < size; i++) {
            int s = i < SYMBOLS ? i : random.nextInt(SYMBOLS);
            int k = i < SYMBOLS ? Engine.TRADE : kinds[random.nextInt(kinds.length)];
            if (k == Engine.TRADE) {
                last[s] = last[s] == 0 ? 10_000 : last[s] + random.nextInt(5) - 2;
            }
            tape.kind[i] = k;
            tape.symbol[i] = s;
            tape.price[i] = last[s];
            tape.qty[i] = random.nextInt(50) == 0 ? Engine.MOST * 5 : 1 + random.nextInt(500);
        }
        return tape;
    }

    int size() {
        return kind.length;
    }

    /** How many messages of this kind the tape holds. */
    long count(int wanted) {
        long n = 0;
        for (int k : kind) {
            if (k == wanted) {
                n++;
            }
        }
        return n;
    }

    /** Puts message i on the ring, for the engine named. The tape starts again at its end. */
    boolean put(int i, Ring in, int engine) {
        int at = i % kind.length;
        return in.offer(engine, kind[at], symbol[at], price[at], qty[at]);
    }
}
