package lowlatency.warmup;

/**
 * Runs every behaviour that the slides of session 20 claim of the code. What the compiler does
 * with it cannot be tested from Java, and no time is asserted: the slides give the measurements.
 */
public final class Check {
    private Check() {}

    private static final Tape MIX =
        Tape.of(4_000, 1, Engine.TRADE, Engine.BUY, Engine.SELL);
    private static final Tape NO_SELLS = Tape.of(4_000, 1, Engine.TRADE, Engine.BUY);
    private static final long[] ORDER = new long[Ring.WORDS];

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) throws Exception {
        theEngineHoldsItsLimits();
        ordersReachTheRing();
        aFullRingRefuses();
        theWarmUpLeavesTheLiveEngineAlone();
        theWarmUpWaitsForTheLastOrder();
        theLiveEngineWouldKeepTheMarks();
        noWarmUpOnceLoggedOn();
        aTapeWithoutSellsIsRefused();
        aMockSeesTheSameOrders();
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

    /** The whole of it: a loop on its own thread, a live and a spare engine, and the warm-up. */
    static void theWarmUpLeavesTheLiveEngineAlone() throws Exception {
        Ring in = new Ring();
        Ring liveOut = new Ring();
        Ring spareOut = new Ring();
        Engine live = new Engine(new Wire(liveOut), Tape.SYMBOLS);
        Wire spareWire = new Wire(spareOut);
        Engine spare = new Engine(spareWire, Tape.SYMBOLS);
        Loop loop = new Loop(in, live, spare);
        Thread thread = Thread.ofPlatform().daemon().start(loop);

        long sent = new WarmUp(in, spareOut, loop).run(MIX, false);
        expect(sent > WarmUp.ENOUGH, "the orders came out at the other end: " + sent);
        expect(spareOut.waiting() == 0, "and none is left");
        expect(spareWire.refused() == 0, "its ring was emptied in time, so none was refused");
        expect(liveOut.waiting() == 0, "no order went out on the live side");
        for (int s = 0; s < Tape.SYMBOLS; s++) {
            expect(live.position(s) == 0, "and no position is left on the live engine");
        }

        // The same loop now takes live messages.
        expect(in.offer(Loop.LIVE, Engine.TRADE, 0, 10_000, 1), "a live trade");
        expect(in.offer(Loop.LIVE, Engine.BUY, 0, 10_000, 5), "a live order");
        long end = System.nanoTime() + 10_000_000_000L;
        while (!liveOut.take(ORDER)) {
            expect(System.nanoTime() - end < 0, "the live order went out");
        }
        expect(ORDER[3] == 5, "as it came in");
        expect(spareOut.waiting() == 0, "on the live side only");
        loop.stop();
        thread.join(10_000);
        expect(!thread.isAlive() && live.position(0) == 5, "one live position");
    }

    /** The last order is held back for a moment, while the ring of messages may look empty. */
    static void theWarmUpWaitsForTheLastOrder() throws Exception {
        Mock all = new Mock();
        Engine plain = new Engine(all, Tape.SYMBOLS);
        for (int r = 0; r < WarmUp.rounds(MIX); r++) {
            replay(MIX, plain);
        }
        Ring in = new Ring();
        Ring out = new Ring();
        Wire wire = new Wire(out);
        long[] sent = new long[1];
        Gateway slow = (symbol, side, price, qty) -> {
            if (++sent[0] == all.count) {
                long end = System.nanoTime() + 50_000_000;
                while (System.nanoTime() - end < 0) {
                    Thread.onSpinWait();
                }
            }
            wire.send(symbol, side, price, qty);
        };
        Loop loop = new Loop(in, engine(new Ring()), new Engine(slow, Tape.SYMBOLS));
        Thread thread = Thread.ofPlatform().daemon().start(loop);
        long counted = new WarmUp(in, out, loop).run(MIX, false);
        expect(counted == all.count, "every order came out: " + counted + " of " + all.count);
        loop.stop();
        thread.join(10_000);
    }

    /** The question on the position: what happens if the live engine is the one that is warmed. */
    static void theLiveEngineWouldKeepTheMarks() {
        Ring ring = new Ring();
        Engine live = new Engine(new Wire(ring), Tape.SYMBOLS);
        replay(MIX, live);
        long marks = 0;
        for (int s = 0; s < Tape.SYMBOLS; s++) {
            marks += Math.abs(live.position(s));
        }
        expect(marks > 0 && ring.waiting() > 0, "positions and orders that nobody traded");
    }

    private static void replay(Tape tape, Engine engine) {
        Ring ring = new Ring();
        for (int i = 0; i < tape.size(); i++) {
            expect(tape.put(i, ring, 0) && ring.take(ORDER), "through a ring");
            engine.on((int) ORDER[1], (int) ORDER[2], ORDER[3], ORDER[4]);
        }
    }

    static void noWarmUpOnceLoggedOn() {
        Ring in = new Ring();
        Loop loop = new Loop(in, engine(new Ring()), engine(new Ring()));
        try {
            new WarmUp(in, new Ring(), loop).run(MIX, true);
        } catch (IllegalStateException e) {
            expect(in.waiting() == 0, "not one message went in");
            return;
        }
        throw new AssertionError("a warm-up ran in a live session");
    }

    static void aTapeWithoutSellsIsRefused() {
        expect(WarmUp.rounds(MIX) * MIX.count(Engine.SELL) >= WarmUp.ENOUGH, "often enough");
        expect(WarmUp.rounds(MIX) * MIX.count(Engine.TRADE) >= WarmUp.ENOUGH, "of each kind");
        Tape large = Tape.of(100_000, 1, Engine.TRADE, Engine.BUY, Engine.SELL);
        expect(WarmUp.rounds(large) == 1, "a long tape runs once");
        try {
            WarmUp.rounds(NO_SELLS);
        } catch (IllegalArgumentException e) {
            return;
        }
        throw new AssertionError("a tape with no sells was accepted");
    }

    /** The first case: the mock does its work, which is why nobody notices. */
    static void aMockSeesTheSameOrders() {
        Mock mock = new Mock();
        Ring ring = new Ring();
        Wire wire = new Wire(ring);
        replay(MIX, new Engine(mock, Tape.SYMBOLS));
        replay(MIX, new Engine(wire, Tape.SYMBOLS));
        expect(mock.count == ring.waiting() + wire.refused(), "the same number of orders");
        expect(mock.count > 0, "and there were some");
    }
}
