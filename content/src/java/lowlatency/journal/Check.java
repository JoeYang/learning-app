package lowlatency.journal;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.ArrayList;
import java.util.List;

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
        Path dir = Files.createTempDirectory("journal");
        try {
            whatGoesInComesOut(dir.resolve("a"));
            aFullSegmentRefuses(dir.resolve("b"));
            replayStopsAtTheFirstBadRecord(dir.resolve("c"));
            aRestartGoesOnAfterTheLastWholeRecord(dir.resolve("d"));
            theLengthGoesInLast(dir.resolve("e3"));
            aNewSegmentNeverReplacesAnOldOne(dir.resolve("f"));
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
}
