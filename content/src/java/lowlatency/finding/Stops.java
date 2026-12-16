package lowlatency.finding;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The stops of all threads that the JVM wrote into its safepoint log, so that a slow message can be
 * held against them. The log must carry the clock of nanoTime, alone or beside the time of day:
 * -Xlog:gc,safepoint:file=jvm.log:time,tn
 */
final class Stops {
    /** One stop. Its times are in nanoseconds, on the clock of nanoTime. */
    record Stop(String name, long from, long to) {
        long took() {
            return to - from;
        }
    }

    private static final Stop NONE = new Stop("not a stop of the JVM", 0, 0);

    private static final Pattern LINE = Pattern.compile(
        ".*?\\[(\\d+)ns\\].*Safepoint \"(\\w+)\",.* Total: +(\\d+) ns.*");
    private final List<Stop> stops = new ArrayList<>();

    /** Reads the lines of a log. The time in front of a line is the end of the stop. */
    static Stops read(List<String> log) {
        Stops stops = new Stops();
        for (String line : log) {
            Matcher m = LINE.matcher(line);
            if (m.matches()) {
                long end = Long.parseLong(m.group(1));
                long took = Long.parseLong(m.group(3));
                stops.add(new Stop(m.group(2), end - took, end));
            }
        }
        return stops;
    }

    void add(Stop stop) {
        stops.add(stop);
    }

    int size() {
        return stops.size();
    }

    /**
     * The longest stop between the time when the queue was last empty and the time when the
     * message was done. A message that came in after a stop can still be late because of it: it
     * waited behind the others that had piled up.
     */
    // snippet:cause
    String cause(long idle, long done) {
        Stop worst = NONE;
        for (Stop s : stops)
            if (s.from() - done < 0
                && s.to() - idle > 0
                && s.took()
                    > worst.took())
                worst = s;
        return worst.name();
    }
    // end-snippet:cause
}
