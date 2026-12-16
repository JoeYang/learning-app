package lowlatency.journal;

import static java.lang.Math.min;
import static java.nio.ByteBuffer.allocateDirect;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.lang.foreign.Arena;
import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;
import java.lang.invoke.VarHandle;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.function.Consumer;
import java.util.zip.CRC32C;

/**
 * One file of a journal, mapped into memory. Each record is its length, a checksum and its bytes,
 * and starts at a multiple of 8. A length of zero means: nothing here yet. One thread appends.
 */
final class Segment implements AutoCloseable {
    static final int HEADER = 8;
    private static final int BLOCK = 1 << 16;
    private static final ValueLayout.OfByte BYTE = ValueLayout.JAVA_BYTE;
    private static final VarHandle INT = ValueLayout.JAVA_INT.varHandle();

    private final Arena arena = Arena.ofShared();
    private final MemorySegment file;
    private final CRC32C crc = new CRC32C();
    private long at;

    private Segment(FileChannel channel, long size) throws IOException {
        try {
            file = channel.map(FileChannel.MapMode.READ_WRITE, 0, size, arena);
        } catch (IOException | RuntimeException | Error e) {
            arena.close();
            throw e;
        }
    }

    /**
     * Makes the next file, ready for use: full of zeros that are on the disk, and mapped. A helper
     * thread does this ahead of time. A full disk shows up here, as an IOException, and then the
     * file is taken away again.
     */
    static Segment prepare(Path path, long size) throws IOException {
        return prepare(path, size, Segment::fill);
    }

    /** What puts the zeros on the disk. A test counts it, or lets it fail. */
    interface Filler {
        void fill(FileChannel channel, long size) throws IOException;
    }

    static Segment prepare(Path path, long size, Filler filler) throws IOException {
        Segment segment;
        try (FileChannel channel = FileChannel.open(path, StandardOpenOption.CREATE_NEW,
            StandardOpenOption.READ, StandardOpenOption.WRITE)) {
            try {
                filler.fill(channel, size);
            } catch (IOException e) {
                Files.delete(path);
                throw e;
            }
            segment = new Segment(channel, size);
        }
        try (FileChannel directory = FileChannel.open(path.toAbsolutePath().getParent())) {
            directory.force(true);
        } catch (IOException e) {
            segment.close();
            throw e;
        }
        return segment;
    }

    // snippet:fill
    static void fill(FileChannel c,
            long size)
            throws IOException {
        var pad = allocateDirect(BLOCK);
        long left = size;
        while (left > 0) {
            pad.clear().limit((int)
                min(BLOCK, left));
            left -= c.write(pad);
        }
        c.force(true);
    }
    // end-snippet:fill

    /** Opens a file that a run before this one left behind, and goes on after its last record. */
    static Segment reopen(Path path, Consumer<byte[]> replay) throws IOException {
        Segment segment;
        try (FileChannel channel = FileChannel.open(
            path, StandardOpenOption.READ, StandardOpenOption.WRITE)) {
            segment = new Segment(channel, channel.size());
        }
        segment.at = segment.replay(replay);
        segment.clearFrom(segment.at);
        return segment;
    }

    // snippet:append
    boolean append(byte[] msg, int n) {
        long end = at + HEADER + n;
        if (end > file.byteSize())
            return false;
        putBody(msg, n);
        INT.setRelease(file, at, n);
        at = end + 7 & ~7L;
        return true;
    }
    // end-snippet:append

    private void putBody(byte[] msg, int n) {
        if (n <= 0) {
            throw new IllegalArgumentException("a record of " + n + " bytes");
        }
        crc.reset();
        crc.update(msg, 0, n);
        file.set(ValueLayout.JAVA_INT, at + 4, (int) crc.getValue());
        MemorySegment.copy(msg, 0, file, BYTE, at + HEADER, n);
    }

    /** Asks the disk to hold everything up to here. This is the part that waits. */
    void force() {
        try {
            file.force();
        } catch (UncheckedIOException e) {
            throw new IllegalStateException("the disk did not take the journal", e);
        }
    }

    /**
     * Hands out every whole record, in order, and returns where the next one would start. It stops
     * at the first record that is empty, too long for the file, or does not match its checksum.
     */
    long replay(Consumer<byte[]> out) {
        long p = 0;
        while (p + HEADER <= file.byteSize()) {
            int n = (int) INT.getAcquire(file, p);
            if (n <= 0 || p + HEADER + n > file.byteSize()) {
                return p;
            }
            byte[] body = file.asSlice(p + HEADER, n).toArray(BYTE);
            crc.reset();
            crc.update(body, 0, n);
            if ((int) crc.getValue() != file.get(ValueLayout.JAVA_INT, p + 4)) {
                return p;
            }
            out.accept(body);
            p = p + HEADER + n + 7 & ~7L;
        }
        return p;
    }

    /** What lies after the last whole record must not look like a record later. */
    private void clearFrom(long from) {
        if (from < file.byteSize()) {
            file.asSlice(from).fill((byte) 0);
        }
    }

    long position() {
        return at;
    }

    @Override
    public void close() {
        arena.close();
    }
}
