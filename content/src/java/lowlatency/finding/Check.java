package lowlatency.finding;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

/** Runs every behaviour that the slides of session 27 claim of the code. It asserts no time. */
public final class Check {
    private Check() {}

    private static final String NONE = "not a stop of the JVM";
    /** Two stops as Java 25 writes them, one with the time of day, and a line of another kind. */
    private static final List<String> LOG = List.of(
        "[5000ns] GC(7) Pause Young (Normal) (G1 Evacuation Pause) 374M->72M(540M) 2.0ms",
        "[5000ns] Safepoint \"G1CollectForAllocation\", Time since last: 900 ns, Reaching "
            + "safepoint: 100 ns, At safepoint: 1800 ns, Leaving safepoint: 100 ns, "
            + "Total: 2000 ns, Threads: 1 runnable, 12 total",
        "[2026-12-17T10:00:00.123+1100][9000ns] Safepoint \"Cleanup\", Time since last: 3500 ns, "
            + "Reaching safepoint: 10 ns, At safepoint: 480 ns, Leaving safepoint: 10 ns, "
            + "Total:    500 ns, Threads: 0 runnable, 12 total");

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) throws Exception {
        if (args.length > 0) {
            stopOnce();
            return;
        }
        aSlowMessageIsHeldAgainstTheLog();
        aMessageBehindTheBacklogIsExplainedToo();
        theLongestStopIsNamed();
        aClockThatWrapsChangesNothing();
        theLogOfARealStopIsRead();
        System.out.println("finding: ok");
    }

    static void aSlowMessageIsHeldAgainstTheLog() {
        Stops stops = Stops.read(LOG);
        expect(stops.size() == 2, "two stops; the line of the collector is another kind");
        expect(stops.cause(2_900, 5_200).equals("G1CollectForAllocation"), "around the stop");
        expect(stops.cause(3_500, 3_600).equals("G1CollectForAllocation"), "inside it");
        expect(stops.cause(1_000, 3_001).equals("G1CollectForAllocation"), "into its start");
        expect(stops.cause(4_999, 6_000).equals("G1CollectForAllocation"), "out of its end");
        expect(stops.cause(1_000, 3_000).equals(NONE), "done when it began");
        expect(stops.cause(5_000, 8_500).equals(NONE), "between the two");
        expect(stops.cause(8_600, 8_700).equals("Cleanup"), "the second");
        expect(Stops.read(List.of()).cause(0, 1).equals(NONE), "an empty log");
    }

    /** A stop from 0 to 2 ms. A message due at 2.1 ms waits behind the others until 3.3. */
    static void aMessageBehindTheBacklogIsExplainedToo() {
        Stops stops = new Stops();
        stops.add(new Stops.Stop("G1CollectForAllocation", 0, 2_000_000));
        expect(stops.cause(2_100_000, 3_300_000).equals(NONE), "from when it was due: no stop");
        String cause = stops.cause(-500, 3_300_000);
        expect(cause.equals("G1CollectForAllocation"), "from when the queue was last empty");
    }

    static void theLongestStopIsNamed() {
        Stops stops = new Stops();
        stops.add(new Stops.Stop("Short", 1_000, 2_000));
        stops.add(new Stops.Stop("Long", 5_000, 2_005_000));
        stops.add(new Stops.Stop("ShortToo", 2_010_000, 2_012_000));
        expect(stops.cause(0, 3_000_000).equals("Long"), "and not the first or the last");
        expect(stops.cause(0, 4_000).equals("Short"), "the only one there");
    }

    /** nanoTime may wrap, as session 26 said: the comparison subtracts first. */
    static void aClockThatWrapsChangesNothing() {
        long end = Long.MIN_VALUE + 100;
        Stops stops = new Stops();
        stops.add(new Stops.Stop("Wrapped", end - 200, end));
        expect(stops.cause(Long.MAX_VALUE - 20, end - 50).equals("Wrapped"), "across the edge");
        expect(stops.cause(end, end + 10).equals(NONE), "after it");
    }

    /** Another JVM logs its stops on the clock of nanoTime, and says when it was stopped. */
    static void theLogOfARealStopIsRead() throws Exception {
        Path log = Files.createTempFile("stops", ".log");
        try {
            Process process = new ProcessBuilder(
                Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                "-Xlog:gc,safepoint:file=" + log + ":time,tn",
                "-cp", System.getProperty("java.class.path"),
                Check.class.getName(), "stop").start();
            String out;
            try (InputStream in = process.getInputStream()) {
                out = new String(in.readAllBytes(), StandardCharsets.UTF_8).strip();
            }
            expect(process.waitFor() == 0, "the other JVM ended well: " + out);
            String[] times = out.split(" ");
            Stops stops = Stops.read(Files.readAllLines(log));
            expect(stops.size() > 0, "it was stopped: " + stops.size());
            String cause = stops.cause(Long.parseLong(times[0]), Long.parseLong(times[1]));
            expect(!cause.equals(NONE), "the stop is found where the program felt it");
        } finally {
            Files.delete(log);
        }
    }

    private static void stopOnce() {
        long from = System.nanoTime();
        System.gc();
        System.out.println(from + " " + System.nanoTime());
    }
}
