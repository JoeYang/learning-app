package lowlatency.warmup;

/**
 * Runs every behaviour that the slides of session 20 claim of the code. What the compiler does
 * with it cannot be tested from Java, and no time is asserted: the slides give the measurements.
 */
public final class Check {
    private Check() {}

    private static final long[] ORDER = new long[Ring.WORDS];

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) {
        theEngineHoldsItsLimits();
        ordersReachTheRing();
        aFullRingRefuses();
        System.out.println("warmup: ok");
    }

    private static Engine engine(Ring ring) {
        Engine engine = new Engine(new Wire(ring), 2);
        engine.on(Engine.TRADE, 0, 10_000, 1);
        return engine;
    }

    static void theEngineHoldsItsLimits() {
        Ring ring = new Ring();
        Engine engine = engine(ring);
        engine.on(Engine.BUY, 0, 10_050, 1_000);
        engine.on(Engine.SELL, 0, 9_950, 400);
        expect(ring.waiting() == 2 && engine.position(0) == 600, "both limits are inside");
        engine.on(Engine.BUY, 0, 10_051, 1);
        engine.on(Engine.SELL, 0, 9_949, 1);
        engine.on(Engine.BUY, 0, 10_000, 1_001);
        engine.on(Engine.SELL, 0, 10_000, 0);
        expect(engine.refused() == 4, "one step past each limit is refused");
        expect(ring.waiting() == 2 && engine.position(0) == 600, "and changes nothing");
        expect(engine.position(1) == 0, "the other instrument has no position");
    }

    static void ordersReachTheRing() {
        Ring ring = new Ring();
        Engine engine = engine(ring);
        engine.on(Engine.SELL, 0, 9_990, 7);
        expect(ring.take(ORDER), "one order");
        long[] want = {0, Engine.SELL, 9_990, 7};
        for (int word = 0; word < want.length; word++) {
            expect(ORDER[word] == want[word], "word " + word + " of the order");
        }
        expect(!ring.take(ORDER), "and no other");
    }

    static void aFullRingRefuses() {
        Ring ring = new Ring();
        Wire wire = new Wire(ring);
        for (int i = 0; i < Ring.SLOTS + 3; i++) {
            wire.send(0, Engine.BUY, i, 1);
        }
        expect(ring.waiting() == Ring.SLOTS && wire.refused() == 3, "three are refused");
        for (int round = 0; round < 3; round++) {
            for (int i = 0; i < Ring.SLOTS; i++) {
                expect(ring.take(ORDER) && ORDER[2] == i, "nothing is overwritten: " + i);
                expect(ring.offer(0, 0, i, 0, 0), "a free slot is used again");
            }
        }
    }
}
