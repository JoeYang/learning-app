package lowlatency.histogram;

import java.lang.management.ManagementFactory;

/**
 * Runs every behaviour that the slides of session 1 claim. A failure throws, so the JVM exits 1.
 */
public final class Check {
    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    static LatencyHistogram of(int limit, int[][] valueAndCount) {
        LatencyHistogram h = new LatencyHistogram(limit);
        for (int[] vc : valueAndCount) {
            for (int i = 0; i < vc[1]; i++) {
                h.record(vc[0]);
            }
        }
        return h;
    }

    public static void main(String[] args) {
        theMeanHidesTheTail();
        averageTwentyWorstTwoThousand();
        aPercentileIsReadFromTheCounts();
        recordingAllocatesNothing();
        stageTailsDoNotAdd();
        theStallMeasuredTwoWays();
        System.out.println("histogram: ok");
    }

    /** Session 1, principle: 999 orders at 10 microseconds and one at 2,000 have a mean of 12. */
    static void theMeanHidesTheTail() {
        LatencyHistogram h = of(4095, new int[][] {{10, 999}, {2000, 1}});
        expect(h.mean() == 12, "the mean is 12, not " + h.mean());
        expect(h.max() == 2000, "the worst order took 2,000");
        expect(h.max() == 200 * h.percentile(500), "200 times the median");
    }

    /** Case 1: a mean of about 20, and a tail that the mean does not show. */
    static void averageTwentyWorstTwoThousand() {
        int[][] orders = {{16, 989}, {100, 9}, {1000, 1}, {2000, 1}};
        LatencyHistogram h = of(4095, orders);
        expect(h.total() == 1000, "1,000 orders");
        expect(h.mean() == 20, "the mean is 20, not " + h.mean());
        expect(h.percentile(500) == 16, "p50 is 16");
        expect(h.percentile(990) == 100, "p99 is 100");
        expect(h.percentile(999) == 1000, "p99.9 is 1,000");
        expect(h.max() == 2000, "the worst is 2,000");
        expect(h.percentile(999) == 50 * 20, "p99.9 is 50 times the budget of 20");
    }

    /** The histogram slide and the question: a percentile is the first value that reaches the rank. */
    static void aPercentileIsReadFromTheCounts() {
        int[][] counts = {{1, 600}, {2, 300}, {5, 90}, {50, 9}, {900, 1}};
        LatencyHistogram h = of(4095, counts);
        expect(h.total() == 1000, "1,000 samples");
        expect(h.percentile(500) == 1, "p50 is 1");
        expect(h.percentile(900) == 2, "p90 is 2");
        expect(h.percentile(990) == 5, "p99 is 5");
        expect(h.percentile(999) == 50, "p99.9 is 50");
        expect(h.max() == 900, "the worst is 900");
        LatencyHistogram clamped = of(100, new int[][] {{5000, 1}});
        expect(clamped.max() == 100, "a sample over the limit is counted in the last bucket");
    }

    static void recordingAllocatesNothing() {
        com.sun.management.ThreadMXBean bean =
            (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
        expect(bean.isThreadAllocatedMemorySupported(), "allocation counting is supported");
        LatencyHistogram h = new LatencyHistogram(4095);
        for (int i = 0; i < 200_000; i++) {
            h.record(i & 1023);
        }
        long before = bean.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < 2_000_000; i++) {
            h.record(i & 1023);
        }
        long allocated = bean.getCurrentThreadAllocatedBytes() - before;
        expect(allocated < 16 * 1024, "2,000,000 samples allocated " + allocated + " bytes");
        expect(h.total() == 2_200_000L, "every sample was counted");
    }

    /** Budget slide: the stages add to 20, but percentiles of stages do not add. */
    static void stageTailsDoNotAdd() {
        int[] stages = {2, 1, 2, 5, 1, 3, 3, 3};
        int sum = 0;
        for (int s : stages) {
            sum += s;
        }
        expect(sum == 20, "the eight stage budgets add to 20");
        LatencyHistogram a = new LatencyHistogram(4095);
        LatencyHistogram b = new LatencyHistogram(4095);
        LatencyHistogram both = new LatencyHistogram(4095);
        for (int order = 0; order < 1000; order++) {
            int x = order == 0 ? 100 : 1;
            int y = order == 1 ? 100 : 1;
            a.record(x);
            b.record(y);
            both.record(x + y);
        }
        expect(a.percentile(999) == 1 && b.percentile(999) == 1, "each stage is clean at p99.9");
        expect(both.percentile(999) == 101, "the path is not: p99.9 is 101");
        expect(both.countAbove(2) == 2, "two orders in 1,000 were slow");
    }

    /** Case 3: a sender that waits for each reply hides a stall of 1,000 microseconds. */
    static void theStallMeasuredTwoWays() {
        int ticks = 100;
        long[] due = new long[ticks];
        long[] service = new long[ticks];
        for (int i = 0; i < ticks; i++) {
            due[i] = 100L * i;
            service[i] = i == 3 ? 1020 : 20;
        }
        long[] sent = new long[ticks];
        long[] done = Latencies.doneTimes(due, service, sent);
        expect(sent[3] == 300 && done[3] == 1320, "tick 3 starts on time and ends at 1,320");
        expect(sent[4] == 1320, "tick 4 waits for tick 3's reply, so it goes out late");
        for (int i = 4; i <= 15; i++) {
            expect(sent[i] > due[i], "tick " + i + " goes out late");
        }
        expect(sent[16] == due[16], "tick 16 goes out on time again");
        LatencyHistogram fromSend = new LatencyHistogram(4095);
        LatencyHistogram fromDue = new LatencyHistogram(4095);
        for (long v : Latencies.latencies(sent, done)) {
            fromSend.record((int) v);
        }
        for (long v : Latencies.latencies(due, done)) {
            fromDue.record((int) v);
        }
        expect(fromSend.percentile(990) == 20, "from the send time, p99 is 20");
        expect(fromSend.countAbove(20) == 1, "from the send time, one tick was slow");
        expect(fromDue.percentile(990) == 940, "from the due time, p99 is 940");
        expect(fromDue.countAbove(20) == 13, "from the due time, 13 ticks were slow");
        expect(fromDue.max() == 1020 && fromSend.max() == 1020, "both see the worst, 1,020");
        expect(fromDue.percentile(500) == 20, "the median is still 20");
    }
}
