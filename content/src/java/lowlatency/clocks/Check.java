package lowlatency.clocks;

import java.time.Clock;
import java.time.Instant;

/** Runs every behaviour that the slides of session 26 claim of the code. It asserts no time. */
public final class Check {
    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    /** A clock that the test sets by hand. */
    private static final class Hand implements Ticker {
        long now;
        int reads;

        Hand(long now) {
            this.now = now;
        }

        @Override
        public long nanos() {
            reads++;
            return now;
        }
    }

    public static void main(String[] args) {
        aDeadlinePassesOnce();
        aDeadlineSurvivesTheWrap();
        onePassOneTime();
        theSteadyClockNeverJumps();
        aPauseBetweenTheTwoReadingsIsNoticed();
        aPauseIsNotADifference();
        aDelayCanBeNegative();
        theRoundTripNeedsNoSync();
        oneLongHoldsTheWallClock();
        theRealClocksFit();
        System.out.println("clocks: ok");
    }

    static void aDeadlinePassesOnce() {
        for (long start : new long[] {0, 1_000, -5_000, Long.MIN_VALUE}) {
            Hand hand = new Hand(start);
            Deadline deadline = new Deadline(hand, 10);
            expect(!deadline.passed(), "not at the start");
            hand.now = start + 9;
            expect(!deadline.passed(), "not a nanosecond early");
            hand.now = start + 10;
            expect(deadline.passed(), "at the limit");
        }
        try {
            new Deadline(new Hand(0), -1);
        } catch (IllegalArgumentException e) {
            return;
        }
        throw new AssertionError("a limit below zero");
    }

    static void aDeadlineSurvivesTheWrap() {
        Hand hand = new Hand(Long.MAX_VALUE - 4);
        Deadline deadline = new Deadline(hand, 10);
        expect(deadline.passedWrongly(), "compared directly, it has passed before it began");
        expect(!deadline.passed(), "subtracted first, it has not");
        hand.now += 9;
        expect(hand.now < 0 && !deadline.passed(), "nor after the value has wrapped");
        hand.now += 1;
        expect(deadline.passed(), "and then it has");
    }

    static void onePassOneTime() {
        Hand hand = new Hand(100);
        LoopClock clock = new LoopClock(hand);
        int before = hand.reads;
        for (int pass = 1; pass <= 3; pass++) {
            hand.now = 100 * pass;
            clock.tick();
            for (int message = 0; message < 5; message++) {
                hand.now += 10;
                expect(clock.now() == 100 * pass, "each message of the pass gets one time");
            }
        }
        expect(hand.reads - before == 3, "three passes, three readings");
    }

    /** The second case: somebody sets the wall clock back by an hour. */
    static void theSteadyClockNeverJumps() {
        long hour = 3_600_000_000_000L;
        Hand wall = new Hand(50 * hour);
        Hand monotonic = new Hand(7);
        SteadyWall steady = new SteadyWall(wall, monotonic);
        expect(steady.now() == 50 * hour, "it starts at the real time");
        wall.now += 1_000;
        monotonic.now += 1_000;
        expect(steady.now() == wall.now, "and goes along with it");
        long before = steady.now();
        wall.now -= hour;
        monotonic.now += 1_000;
        expect(wall.now - before < 0, "the wall clock says: less than nothing has passed");
        expect(steady.now() - before == 1_000, "the steady one: a thousand");
        expect(steady.anchor() == -hour - 1_000, "and it tells how far the two are apart");
        expect(steady.now() == wall.now && steady.anchor() == 0, "then it follows the real one");
    }

    /** Time goes on while the clocks are read: 5 ms in the first try, and 100 ns in the next. */
    static void aPauseBetweenTheTwoReadingsIsNoticed() {
        long[] time = {0};
        int[] reads = {0};
        Ticker monotonic = () -> time[0];
        Ticker wall = () -> {
            time[0] += ++reads[0] == 1 ? 5_000_000 : 100;
            return 1_000_000_000L + time[0];
        };
        SteadyWall steady = new SteadyWall(wall, monotonic);
        long apart = 1_000_000_000L + time[0] - steady.now();
        expect(reads[0] == 2, "it tried again: " + reads[0]);
        expect(Math.abs(apart) <= 50, "and is right to half of the gap: " + apart);
        Ticker slow = () -> {
            time[0] += ++reads[0] % 7 == 0 ? 2_000 : 9_000;
            return time[0];
        };
        reads[0] = 0;
        steady = new SteadyWall(slow, monotonic);
        expect(reads[0] == 10, "it gives up after ten");
        expect(Math.abs(time[0] - steady.now()) <= 2_000, "with the closest of them");
    }

    /** The thread loses its core for 5 ms, just after it has read the wall clock. */
    static void aPauseIsNotADifference() {
        long[] time = {0};
        int[] reads = {0};
        Ticker wall = () -> {
            long real = 1_000_000_000L + time[0];
            time[0] += ++reads[0] == 1 ? 5_000_000 : 100;
            return real;
        };
        SteadyWall steady = new SteadyWall(wall, () -> time[0]);
        reads[0] = 0;
        long apart = steady.anchor();
        expect(Math.abs(apart) <= 100, "the two did not drift apart: " + apart);
    }

    /** The first case: 20 microseconds on the way, and our clock 70 behind theirs. */
    static void aDelayCanBeNegative() {
        long theirs = 1_000_000_000;
        long ours = theirs - 70_000;
        expect(Hop.oneWay(theirs, ours + 20_000) == -50_000, "minus 50 microseconds");
        expect(Hop.oneWay(theirs, theirs + 20_000) == 20_000, "20 with equal clocks");
    }

    static void theRoundTripNeedsNoSync() {
        for (long ahead : new long[] {0, -70_000, 5_000_000_000L}) {
            long sent = 1_000;
            long theyGot = sent + 20_000 + ahead;
            long theySent = theyGot + 300;
            long received = sent + 20_000 + 300 + 25_000;
            expect(Hop.roundTrip(sent, theyGot, theySent, received) == 45_000, "20 and 25");
        }
    }

    static void oneLongHoldsTheWallClock() {
        Instant last = Instant.ofEpochSecond(0, Long.MAX_VALUE);
        expect(last.toString().startsWith("2262-04-11"), "until April 2262: " + last);
    }

    static void theRealClocksFit() {
        SteadyWall steady = new SteadyWall(Check::wallNanos, System::nanoTime);
        Deadline soon = new Deadline(System::nanoTime, 1_000_000);
        long last = steady.now();
        while (!soon.passed()) {
            long now = steady.now();
            expect(now - last >= 0, "it never goes back");
            last = now;
        }
    }

    private static long wallNanos() {
        Instant now = Clock.systemUTC().instant();
        return now.getEpochSecond() * 1_000_000_000L + now.getNano();
    }
}
