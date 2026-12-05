package lowlatency.journal;

import java.util.ArrayList;
import java.util.List;
import java.util.SplittableRandom;

/**
 * Runs every behaviour that the slides of session 5 claim. A failure throws, so the JVM exits 1.
 */
public final class Check {
    private static final int COMMANDS = 5_000;
    private static final int SNAPSHOT_AT = 3_217;

    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    /** Keeps every event as text, so that a test can compare them. */
    static final class Recorder implements MatchingEngine.Events {
        final List<String> events = new ArrayList<>();

        @Override
        public void onEvent(int kind, long a, long b, long price, long quantity, long time) {
            events.add(kind + ":" + a + ":" + b + ":" + price + ":" + quantity + ":" + time);
        }
    }

    public static void main(String[] args) {
        matchesByPriceThenTime();
        rejectsWhatItShould();
        journalIsFixedSizeAndReadOnly();
        replayGivesTheSameStateAndTheSameEvents();
        aSnapshotPlusTheTailEqualsAFullReplay();
        aChangedCommandChangesTheState();
        refusesAGapInTheSequence();
        System.out.println("journal: ok");
    }

    private static Journal.Command command(long seq, int type, int side, long id, long price, int qty) {
        Journal.Command c = new Journal.Command();
        c.seq = seq;
        c.timeNanos = seq * 1_000L;
        c.type = type;
        c.side = side;
        c.orderId = id;
        c.priceTicks = price;
        c.quantity = qty;
        return c;
    }

    static void matchesByPriceThenTime() {
        MatchingEngine engine = new MatchingEngine();
        Recorder out = new Recorder();
        long seq = 0;
        engine.apply(command(++seq, Journal.NEW_ORDER, Journal.SELL, 1, 100, 10), out);
        engine.apply(command(++seq, Journal.NEW_ORDER, Journal.SELL, 2, 101, 5), out);
        engine.apply(command(++seq, Journal.NEW_ORDER, Journal.SELL, 3, 100, 4), out);
        engine.apply(command(++seq, Journal.NEW_ORDER, Journal.BUY, 4, 101, 16), out);
        // The buy takes the best price first (100), the older order at that price first (1, then 3),
        // and trades at the price of the resting order. Then it takes 2 at 101 and has 3 left.
        List<String> expected = List.of(
            "1:1:0:100:10:1000",
            "1:2:0:101:5:2000",
            "1:3:0:100:4:3000",
            "1:4:0:101:16:4000",
            "2:1:4:100:10:4000",
            "2:3:4:100:4:4000",
            "2:2:4:101:2:4000");
        expect(out.events.equals(expected), "events were " + out.events);
        expect(engine.restingOrders() == 1, "order 2 rests with 3 left");

        out.events.clear();
        engine.apply(command(++seq, Journal.CANCEL, Journal.BUY, 2, 0, 0), out);
        expect(out.events.equals(List.of("3:2:0:101:3:5000")), "cancel shows what was left: " + out.events);
        expect(engine.restingOrders() == 0, "the book is empty");
    }

    static void rejectsWhatItShould() {
        MatchingEngine engine = new MatchingEngine();
        Recorder out = new Recorder();
        engine.apply(command(1, Journal.NEW_ORDER, Journal.BUY, 1, 100, 0), out);
        engine.apply(command(2, Journal.NEW_ORDER, Journal.BUY, 2, 100, 5), out);
        engine.apply(command(3, Journal.NEW_ORDER, Journal.BUY, 2, 100, 5), out);
        engine.apply(command(4, Journal.CANCEL, Journal.BUY, 99, 0, 0), out);
        expect(out.events.get(0).startsWith("4:1:" + MatchingEngine.BAD_QUANTITY), "quantity 0");
        expect(out.events.get(2).startsWith("4:2:" + MatchingEngine.DUPLICATE_ID), "same id twice");
        expect(out.events.get(3).startsWith("4:99:" + MatchingEngine.UNKNOWN_ORDER), "unknown cancel");
        expect(engine.restingOrders() == 1, "only the good order rests");
    }

    static void journalIsFixedSizeAndReadOnly() {
        Journal journal = new Journal(3);
        expect(journal.append(Journal.NEW_ORDER, Journal.BUY, 7, 100, 5, 123) == 1, "first sequence is 1");
        expect(journal.append(Journal.CANCEL, Journal.BUY, 7, 0, 0, 456) == 2, "second is 2");
        Journal.Command c = new Journal.Command();
        journal.read(1, c);
        expect(c.seq == 1 && c.orderId == 7 && c.priceTicks == 100 && c.quantity == 5, "record 1");
        expect(c.timeNanos == 123 && c.type == Journal.NEW_ORDER && c.side == Journal.BUY, "record 1, more");
        journal.read(2, c);
        expect(c.seq == 2 && c.type == Journal.CANCEL && c.timeNanos == 456, "record 2");
        journal.append(Journal.NEW_ORDER, Journal.SELL, 8, 1, 1, 789);
        expect(throwsIllegalState(() -> journal.append(1, 0, 1, 1, 1, 1)), "a full journal refuses");
        expect(journal.size() == 3, "three records");
        expect(Journal.RECORD_BYTES == 48, "records are 48 bytes");
        expect(throwsIllegalArgument(() -> journal.read(0, c)), "there is no record 0");
        expect(throwsIllegalArgument(() -> journal.read(4, c)), "there is no record past the end");
        int[] seen = {0};
        journal.replay(3, command -> {
            expect(command.seq == 3 && command.orderId == 8, "replay from 3 starts at 3");
            seen[0]++;
        });
        journal.replay(4, command -> seen[0] += 100);
        expect(seen[0] == 1, "replay from the end gives nothing");
        expect(journal.size() == 3, "replay changes nothing");
    }

    private static boolean throwsIllegalState(Runnable action) {
        try {
            action.run();
        } catch (IllegalStateException e) {
            return true;
        }
        return false;
    }

    private static boolean throwsIllegalArgument(Runnable action) {
        try {
            action.run();
        } catch (IllegalArgumentException e) {
            return true;
        }
        return false;
    }

    /** Commands from a seeded generator. The randomness is in the test input, never in the engine. */
    static Journal journal(int commands, long seed) {
        Journal journal = new Journal(commands);
        SplittableRandom random = new SplittableRandom(seed);
        long nextId = 1;
        for (int i = 0; i < commands; i++) {
            long time = 1_000_000L + i * 250L;
            if (i > 10 && random.nextInt(100) < 25) {
                long victim = 1 + random.nextLong(nextId);
                journal.append(Journal.CANCEL, Journal.BUY, victim, 0, 0, time);
            } else {
                int side = random.nextInt(2);
                long price = 95 + random.nextInt(11);
                int quantity = 1 + random.nextInt(50);
                journal.append(Journal.NEW_ORDER, side, nextId++, price, quantity, time);
            }
        }
        return journal;
    }

    static MatchingEngine replayAll(Journal journal, MatchingEngine.Events out) {
        MatchingEngine engine = new MatchingEngine();
        journal.replay(1, command -> engine.apply(command, out));
        return engine;
    }

    static void replayGivesTheSameStateAndTheSameEvents() {
        Journal journal = journal(COMMANDS, 42);
        MatchingEngine.Digest first = new MatchingEngine.Digest();
        MatchingEngine.Digest second = new MatchingEngine.Digest();
        MatchingEngine a = replayAll(journal, first);
        MatchingEngine b = replayAll(journal, second);
        expect(first.count() > COMMANDS, "there were events: " + first.count());
        expect(a.stateDigest() == b.stateDigest(), "the same state");
        expect(first.value() == second.value(), "the same events");
        expect(a.lastSeq() == COMMANDS, "every command was applied");
        expect(a.restingOrders() > 0, "the book is not empty at the end");
    }

    static void aSnapshotPlusTheTailEqualsAFullReplay() {
        Journal journal = journal(COMMANDS, 42);

        // The full run, which keeps a separate digest for the commands after the snapshot point.
        MatchingEngine full = new MatchingEngine();
        MatchingEngine.Digest head = new MatchingEngine.Digest();
        MatchingEngine.Digest fullTail = new MatchingEngine.Digest();
        journal.replay(1, command ->
            full.apply(command, command.seq <= SNAPSHOT_AT ? head : fullTail));

        // A second engine stops at the snapshot point and writes a snapshot.
        MatchingEngine early = new MatchingEngine();
        journal.replay(1, command -> {
            if (command.seq <= SNAPSHOT_AT) {
                early.apply(command, new MatchingEngine.Digest());
            }
        });
        byte[] snapshot = early.snapshot();
        expect(early.lastSeq() == SNAPSHOT_AT, "the snapshot is at " + SNAPSHOT_AT);

        // A third engine starts from the snapshot, and replays only the tail.
        MatchingEngine restored = MatchingEngine.restore(snapshot);
        expect(restored.stateDigest() == early.stateDigest(), "the restored state is the saved state");
        MatchingEngine.Digest restoredTail = new MatchingEngine.Digest();
        journal.replay(restored.lastSeq() + 1, command -> restored.apply(command, restoredTail));

        expect(restored.stateDigest() == full.stateDigest(), "snapshot plus tail gives the full state");
        expect(restoredTail.value() == fullTail.value(), "and the same events after the snapshot");
        expect(restoredTail.count() == fullTail.count(), "and as many of them");
        expect(restored.lastSeq() == COMMANDS, "it reached the end");
        expect(throwsIllegalArgument(() -> MatchingEngine.restore(new byte[] {1, 2, 3, 4, 5, 6, 7, 8,
            9, 10, 11, 12, 13, 14, 15, 16, 0, 0, 0, 1})), "a damaged snapshot is refused");
    }

    static void aChangedCommandChangesTheState() {
        Journal original = journal(COMMANDS, 42);
        Journal other = journal(COMMANDS, 43);
        MatchingEngine.Digest a = new MatchingEngine.Digest();
        MatchingEngine.Digest b = new MatchingEngine.Digest();
        MatchingEngine one = replayAll(original, a);
        MatchingEngine two = replayAll(other, b);
        expect(one.stateDigest() != two.stateDigest(), "different input, different state");
        expect(a.value() != b.value(), "different input, different events");
    }

    static void refusesAGapInTheSequence() {
        MatchingEngine engine = new MatchingEngine();
        Recorder out = new Recorder();
        engine.apply(command(1, Journal.NEW_ORDER, Journal.BUY, 1, 100, 1), out);
        expect(throwsIllegalState(() -> engine.apply(command(3, Journal.NEW_ORDER, Journal.BUY, 2, 100, 1), out)),
            "sequence 3 after 1 is refused");
        expect(throwsIllegalState(() -> engine.apply(command(1, Journal.NEW_ORDER, Journal.BUY, 2, 100, 1), out)),
            "sequence 1 twice is refused");
    }
}
