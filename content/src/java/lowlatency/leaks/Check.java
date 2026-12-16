package lowlatency.leaks;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.function.Supplier;
import lowlatency.leaks.Event.Kind;

/** Runs every behaviour that the slides of session 25 claim of the code. It asserts no time. */
public final class Check {
    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) throws Exception {
        if (args.length > 0) {
            System.out.println(switch (args[0]) {
                case "digest" -> digestOfTheDay();
                case "format" -> "%.2f".formatted(45.67) + " " + "limit".toUpperCase();
                case "enum" -> enumOrder(args.length > 1 ? Integer.parseInt(args[1]) : 0);
                default -> setOrder();
            });
            return;
        }
        equalMapsInTwoOrders();
        theStandbyCancelsTheWrongOrder();
        arrivalOrderHasNoHistory();
        aSnapshotInTheMiddleChangesNothing();
        theDigestSeesAnyChange();
        sumsOfDoublesDependOnTheOrder();
        theHostChangesText();
        theSetIsShuffledInEveryRun();
        theDigestIsTheSameInEveryRun();
        theOtherJvmsWouldShowALeak();
        aTimerCancelsWhatIsOpen();
        System.out.println("leaks: ok");
    }

    /** The table of the slide: 2, 17, 33 in a map that has grown, and 17, 33, 2 in a new one. */
    static void equalMapsInTwoOrders() {
        Map<Integer, String> live = new HashMap<>();
        for (int i = 0; i < 200; i++) {
            live.put(i, "x");
        }
        live.keySet().retainAll(Set.of(2, 17, 33));
        Map<Integer, String> restored = new HashMap<>();
        for (int id : live.keySet()) {
            restored.put(id, "x");
        }
        expect(live.equals(restored), "the same orders");
        expect(List.copyOf(live.keySet()).equals(List.of(2, 17, 33)), "live: " + live.keySet());
        expect(List.copyOf(restored.keySet()).equals(List.of(17, 33, 2)), "new: " + restored);
    }

    private static Open day(Open open) {
        for (int id = 0; id < 200; id++) {
            open.add(id);
        }
        for (int id = 0; id < 200; id++) {
            if (id != 2 && id != 17 && id != 33) {
                open.remove(id);
            }
        }
        return open;
    }

    /** The first case: the leader dies after two of its three cancels, and the standby goes on. */
    private static Set<Long> stillOpen(Open leader) {
        long[] first = leader.ids();
        long[] second = leader.restored().ids();
        Set<Long> left = new HashSet<>(List.of(2L, 17L, 33L));
        left.remove(first[0]);
        left.remove(first[1]);
        left.remove(second[2]);
        return left;
    }

    static void theStandbyCancelsTheWrongOrder() {
        Open leader = day(new HashOpen());
        expect(Arrays.equals(leader.ids(), new long[] {2, 17, 33}), "the leader");
        expect(Arrays.equals(leader.restored().ids(), new long[] {17, 33, 2}), "the standby");
        expect(stillOpen(leader).equals(Set.of(33L)), "order 33 stays in the market");
        expect(stillOpen(day(new ArrivalOpen())).isEmpty(), "in arrival order, none does");
    }

    static void arrivalOrderHasNoHistory() {
        Open open = new ArrivalOpen();
        for (long id : new long[] {33, 2, 17, 2, 5}) {
            open.add(id);
        }
        open.remove(5);
        open.remove(99);
        long[] want = {33, 2, 17};
        expect(Arrays.equals(open.ids(), want), "as they came: " + Arrays.toString(open.ids()));
        expect(Arrays.equals(open.restored().ids(), want), "and after a snapshot");
        for (long id = 100; id < 200; id++) {
            open.add(id);
        }
        expect(open.ids().length == 103 && open.ids()[102] == 199, "it grows");
    }

    private static List<Event> log(int size) {
        Random random = new Random(7);
        List<Event> log = new ArrayList<>();
        long id = 0;
        for (int i = 0; i < size; i++) {
            int r = random.nextInt(400);
            Kind kind = r == 0 ? Kind.CANCEL_ALL : r == 1 ? Kind.TIMER
                : r < 220 ? Kind.NEW : Kind.CANCEL;
            log.add(new Event(kind, 1_000L * i, kind == Kind.NEW ? ++id : random.nextLong(id + 1)));
        }
        return log;
    }

    private static long replay(List<Event> log, Supplier<Open> open, int snapshotAt) {
        Engine engine = new Engine(open.get());
        for (int i = 0; i < log.size(); i++) {
            if (i == snapshotAt) {
                engine = engine.restored();
            }
            engine.apply(log.get(i));
        }
        return engine.digest();
    }

    private static long digestOfTheDay() {
        return replay(log(20_000), ArrivalOpen::new, -1);
    }

    static void aSnapshotInTheMiddleChangesNothing() {
        List<Event> log = log(20_000);
        long whole = replay(log, ArrivalOpen::new, -1);
        for (int at : new int[] {0, 1, 5_000, 12_345, 19_999}) {
            expect(replay(log, ArrivalOpen::new, at) == whole, "a snapshot at " + at);
        }
        Set<Long> digests = new HashSet<>();
        digests.add(replay(log, HashOpen::new, -1));
        for (int at = 1_000; at < 20_000; at += 1_000) {
            digests.add(replay(log, HashOpen::new, at));
        }
        expect(digests.size() > 1, "with the hash set, the snapshot shows: the test finds it");
    }

    static void theDigestSeesAnyChange() {
        List<Event> log = new ArrayList<>(log(2_000));
        long good = replay(log, ArrivalOpen::new, -1);
        Event event = log.get(1_500);
        log.set(1_500, new Event(event.kind(), event.time() + 1, event.id()));
        expect(replay(log, ArrivalOpen::new, -1) != good, "one time, off by one");
    }

    static void sumsOfDoublesDependOnTheOrder() {
        expect(0.1 + 0.2 + 0.3 != 0.3 + 0.2 + 0.1, "three doubles, two sums");
        expect(1_000 + 2_000 + 3_000 == 3_000 + 2_000 + 1_000, "ticks have one");
    }

    static void theHostChangesText() {
        Locale turkish = Locale.forLanguageTag("tr");
        expect(!"limit".toUpperCase(turkish).equals("LIMIT"), "a Turkish host");
        expect("limit".toUpperCase(Locale.ROOT).equals("LIMIT"), "a fixed locale");
        expect(String.format(Locale.GERMANY, "%.2f", 45.67).equals("45,67"), "a German host");
    }

    private static String setOrder() {
        return String.join(" ", Set.of("BHP", "RIO", "CBA", "NAB", "ANZ"));
    }

    static void theSetIsShuffledInEveryRun() throws Exception {
        Set<String> orders = new HashSet<>();
        for (int run = 0; run < 8; run++) {
            orders.add(otherJvm("set"));
        }
        expect(orders.size() > 1, "eight runs, one order: " + orders);
    }

    /** The second case: other settings of the host, and the same digest. */
    static void theDigestIsTheSameInEveryRun() throws Exception {
        String want = Long.toString(digestOfTheDay());
        expect(otherJvm("digest").equals(want), "another run");
        expect(otherJvm("digest", "-Duser.language=tr", "-Duser.timezone=Asia/Tokyo")
            .equals(want), "a Turkish host in Tokyo");
        expect(otherJvm("digest", "-Xint").equals(want), "with no compiler");
    }

    /** The same two test runs, on code that does leak: each must show its leak. */
    static void theOtherJvmsWouldShowALeak() throws Exception {
        String here = otherJvm("format", "-Duser.language=en", "-Duser.country=AU");
        String there = otherJvm("format", "-Duser.language=tr", "-Duser.country=TR");
        expect(here.equals("45.67 LIMIT") && !there.equals(here), "host settings: " + there);
        expect(otherJvm("enum").equals(otherJvm("enum")), "the same start, the same order");
        Set<String> orders = new HashSet<>(List.of(otherJvm("enum")));
        for (int more = 1; more <= 4; more++) {
            orders.add(otherJvm("enum " + more));
        }
        expect(orders.size() > 1, "more hash codes at start-up move the enums: " + orders);
    }

    /** The walk over a map with enum keys, after some other objects were hashed first. */
    private static String enumOrder(int more) {
        for (int i = 0; i < more; i++) {
            System.identityHashCode(new Object());
        }
        Map<Thread.State, Integer> map = new HashMap<>();
        for (Thread.State state : Thread.State.values()) {
            map.put(state, 1);
        }
        return map.keySet().toString();
    }

    static void aTimerCancelsWhatIsOpen() {
        Engine engine = new Engine(new ArrivalOpen());
        engine.apply(new Event(Kind.NEW, 1, 7));
        engine.apply(new Event(Kind.NEW, 2, 8));
        long before = engine.digest();
        engine.apply(new Event(Kind.TIMER, 3, 0));
        expect(engine.open().ids().length == 0, "nothing is open after the timer event");
        expect(engine.digest() != before, "and its cancels went out");
    }

    private static String otherJvm(String what, String... flags) throws Exception {
        List<String> command = new ArrayList<>();
        command.add(Path.of(System.getProperty("java.home"), "bin", "java").toString());
        command.addAll(List.of(flags));
        command.addAll(List.of("-cp", System.getProperty("java.class.path"),
            Check.class.getName()));
        command.addAll(List.of(what.split(" ")));
        Process process = new ProcessBuilder(command).start();
        try (InputStream in = process.getInputStream()) {
            String out = new String(in.readAllBytes(), StandardCharsets.UTF_8).strip();
            expect(process.waitFor() == 0 && !out.isEmpty(), "the other JVM ended well: " + out);
            return out;
        }
    }
}
