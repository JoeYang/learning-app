package lowlatency.journal;

import java.io.IOException;
import java.io.InputStream;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Runs every behaviour that the slides of session 24 claim of the code. It asserts no time. */
public final class Check {
    private Check() {}

    private static final int SIZE = 64 * 1_024;

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) throws Exception {
        if (args.length == 2 && args[0].equals("write-and-die")) {
            writeAndDie(Path.of(args[1]));
        }
        Path dir = Files.createTempDirectory("journal");
        try {
            whatGoesInComesOut(dir.resolve("a"));
            aFullSegmentRefuses(dir.resolve("b"));
            replayStopsAtTheFirstBadRecord(dir.resolve("c"));
            aRestartGoesOnAfterTheLastWholeRecord(dir.resolve("d"));
            aBatchIsSafeAfterItsForce(dir.resolve("e"));
            aFailedForceMakesNothingSafe(dir.resolve("e2"));
            theLengthGoesInLast(dir.resolve("e3"));
            fillWritesItAllAndThenForces();
            aFullDiskIsReported(dir.resolve("e4"));
            aNewSegmentNeverReplacesAnOldOne(dir.resolve("f"));
            aDeadProcessLosesNothing(dir.resolve("g"));
        } finally {
            try (var files = Files.list(dir)) {
                for (Path file : files.toList()) {
                    Files.delete(file);
                }
            }
            Files.delete(dir);
        }
        System.out.println("journal: ok");
    }

    private static byte[] bytes(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }

    private static boolean append(Segment segment, String text) {
        return segment.append(bytes(text), text.length());
    }

    private static List<String> read(Segment segment) {
        List<String> all = new ArrayList<>();
        segment.replay(body -> all.add(new String(body, StandardCharsets.US_ASCII)));
        return all;
    }

    static void whatGoesInComesOut(Path path) throws IOException {
        try (Segment segment = Segment.prepare(path, SIZE)) {
            expect(read(segment).isEmpty(), "a new segment holds nothing");
            List<String> want = new ArrayList<>();
            for (int i = 0; i < 500; i++) {
                want.add("message " + "x".repeat(i % 40) + i);
                expect(append(segment, want.get(i)), "there is room");
            }
            expect(read(segment).equals(want), "every record, in order, and no other");
        }
    }

    static void aFullSegmentRefuses(Path path) throws IOException {
        try (Segment segment = Segment.prepare(path, 64)) {
            expect(append(segment, "12345678") && append(segment, "12345678"), "16 bytes each");
            expect(append(segment, "x".repeat(24)), "the last one fits to the byte");
            expect(segment.position() == 64 && !append(segment, "x"), "then no more");
            expect(read(segment).size() == 3, "and what is there stays");
        }
        try (Segment segment = Segment.prepare(path.resolveSibling("b2"), 64)) {
            expect(!append(segment, "x".repeat(57)), "one byte too many");
            expect(segment.position() == 0 && read(segment).isEmpty(), "a refusal writes nothing");
            for (int n : new int[] {0, -1}) {
                try {
                    segment.append(new byte[1], n);
                } catch (IllegalArgumentException e) {
                    continue;
                }
                throw new AssertionError("a record of " + n + " bytes");
            }
        }
    }

    /** What a power cut can leave behind: a length whose bytes never reached the disk. */
    static void replayStopsAtTheFirstBadRecord(Path path) throws IOException {
        try (Segment segment = Segment.prepare(path, SIZE)) {
            for (int i = 0; i < 3; i++) {
                append(segment, "message " + i);
            }
        }
        byte[] good = Files.readAllBytes(path);
        int second = 24;
        for (int damage : new int[] {second + 8, second + 4, second + 15}) {
            byte[] bad = good.clone();
            bad[damage] ^= 1;
            expect(replayed(path, bad).equals(List.of("message 0")), "stops before " + damage);
        }
        byte[] long1 = good.clone();
        long1[second + 2] = 127;
        expect(replayed(path, long1).equals(List.of("message 0")), "a length past the end");
        byte[] negative = good.clone();
        negative[second + 3] = -1;
        expect(replayed(path, negative).equals(List.of("message 0")), "a length below zero");
        expect(replayed(path, good).size() == 3, "undamaged, all three");
    }

    private static List<String> replayed(Path path, byte[] content) throws IOException {
        Files.write(path, content, StandardOpenOption.TRUNCATE_EXISTING);
        List<String> all = new ArrayList<>();
        Segment.reopen(path, b -> all.add(new String(b, StandardCharsets.US_ASCII))).close();
        return all;
    }

    static void aRestartGoesOnAfterTheLastWholeRecord(Path path) throws IOException {
        try (Segment segment = Segment.prepare(path, SIZE)) {
            for (int i = 0; i < 4; i++) {
                append(segment, "message " + i);
            }
        }
        byte[] torn = Files.readAllBytes(path);
        torn[2 * 24 + 8] ^= 1;
        Files.write(path, torn, StandardOpenOption.TRUNCATE_EXISTING);
        List<String> before = new ArrayList<>();
        try (Segment segment =
            Segment.reopen(path, b -> before.add(new String(b, StandardCharsets.US_ASCII)))) {
            expect(before.equals(List.of("message 0", "message 1")), "up to the torn one");
            // As long as the torn one: the old record behind it starts where this one ends.
            append(segment, "message 9");
            List<String> want = List.of("message 0", "message 1", "message 9");
            expect(read(segment).equals(want), "record 3 of the old run does not come back");
        }
    }

    static void aBatchIsSafeAfterItsForce(Path path) throws IOException {
        try (Segment segment = Segment.prepare(path, 64)) {
            Batch batch = new Batch(segment);
            expect(batch.append(bytes("one"), 3) == 1, "the first");
            expect(batch.append(bytes("two"), 3) == 2, "the second");
            expect(batch.safe() == 0, "appended is not yet safe");
            batch.commit();
            expect(batch.safe() == 2, "one force covers both");
            expect(batch.append(new byte[60], 60) == -1, "full");
            batch.commit();
            expect(batch.safe() == 2, "a refused message is never safe");
        }
    }

    static void aFailedForceMakesNothingSafe(Path path) throws IOException {
        try (Segment segment = Segment.prepare(path, 256)) {
            int[] forces = new int[1];
            Batch batch = new Batch(segment, () -> {
                if (++forces[0] == 2) {
                    throw new IllegalStateException("the disk did not take it");
                }
            });
            batch.append(bytes("one"), 3);
            batch.append(bytes("two"), 3);
            batch.commit();
            expect(forces[0] == 1 && batch.safe() == 2, "one force for two messages");
            batch.commit();
            expect(forces[0] == 1, "and none for nothing new");
            batch.append(bytes("three"), 5);
            try {
                batch.commit();
                throw new AssertionError("a failed force went unnoticed");
            } catch (IllegalStateException e) {
                expect(batch.safe() == 2, "what was not forced is not safe");
            }
            batch.commit();
            expect(forces[0] == 3 && batch.safe() == 3, "the next force covers it");
        }
    }

    /** An append that fails in the middle leaves no length, so there is no half record. */
    static void theLengthGoesInLast(Path path) throws IOException {
        try (Segment segment = Segment.prepare(path, 256)) {
            append(segment, "whole");
            long at = segment.position();
            try {
                segment.append(new byte[3], 10);
                throw new AssertionError("ten bytes out of three");
            } catch (IndexOutOfBoundsException e) {
                expect(segment.position() == at, "it does not move on");
            }
            expect(read(segment).equals(List.of("whole")), "and nothing new can be read");
        }
        byte[] file = Files.readAllBytes(path);
        for (int i = 16; i < 20; i++) {
            expect(file[i] == 0, "the length is still zero");
        }
    }

    /** A file that nobody filled reads as zeros too, so the calls are looked at, not the file. */
    static void fillWritesItAllAndThenForces() throws IOException {
        for (long size : new long[] {1, 4_096, 65_536, 200_001}) {
            for (int most : new int[] {Integer.MAX_VALUE, 1_000}) {
                Disk disk = new Disk(most);
                Segment.fill(disk, size);
                expect(disk.written == size, "the whole size: " + disk.written);
                int last = disk.calls.size() - 1;
                expect(disk.calls.get(last).equals("force true"), "a force at the end");
                expect(disk.calls.indexOf("force true") == last, "and only there");
            }
        }
    }

    /** Linux has a device that is always full. The file that could not be filled is taken away. */
    static void aFullDiskIsReported(Path path) throws IOException {
        Path full = Path.of("/dev/full");
        if (Files.exists(full)) {
            try (FileChannel channel = FileChannel.open(full, StandardOpenOption.WRITE)) {
                Segment.fill(channel, 4_096);
                throw new AssertionError("a full disk went unnoticed");
            } catch (IOException e) {
                expect(e.getMessage().contains("No space left"), "it says why: " + e.getMessage());
            }
        }
        long[] asked = new long[1];
        Segment.prepare(path, 8_192, (channel, size) -> asked[0] = size).close();
        expect(asked[0] == 8_192 && Files.size(path) == 8_192, "the whole file is filled");
        Files.delete(path);
        try {
            Segment.prepare(path, 8_192, (channel, size) -> {
                throw new IOException("no space");
            });
            throw new AssertionError("a file that was not filled was handed out");
        } catch (IOException e) {
            expect(!Files.exists(path), "and no half file is left");
        }
    }

    static void aNewSegmentNeverReplacesAnOldOne(Path path) throws IOException {
        try (Segment segment = Segment.prepare(path, 64)) {
            append(segment, "keep me");
        }
        try {
            Segment.prepare(path, 64).close();
        } catch (FileAlreadyExistsException e) {
            List<String> there = replayed(path, Files.readAllBytes(path));
            expect(there.equals(List.of("keep me")), "the old one is still there");
            return;
        }
        throw new AssertionError("a journal was overwritten");
    }

    /** Another JVM appends 1,000 messages and is stopped at once, with no force and no close. */
    static void aDeadProcessLosesNothing(Path path) throws Exception {
        String java = Path.of(System.getProperty("java.home"), "bin", "java").toString();
        ProcessBuilder builder = new ProcessBuilder(java, "-cp",
            System.getProperty("java.class.path"), Check.class.getName(), "write-and-die",
            path.toString()).redirectErrorStream(true);
        Map<String, String> env = builder.environment();
        env.remove("JAVA_TOOL_OPTIONS");
        Process process = builder.start();
        String said;
        try (InputStream in = process.getInputStream()) {
            said = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        expect(process.waitFor() == 9, "the other JVM was stopped in the middle: " + said);
        List<String> all = new ArrayList<>();
        Segment.reopen(path, b -> all.add(new String(b, StandardCharsets.US_ASCII))).close();
        expect(all.size() == 1_000 && all.get(999).equals("message 999"), "all: " + all.size());
    }

    private static void writeAndDie(Path path) throws IOException {
        Segment segment = Segment.prepare(path, SIZE);
        for (int i = 0; i < 1_000; i++) {
            expect(append(segment, "message " + i), "there is room");
        }
        Runtime.getRuntime().halt(9);
    }
}
