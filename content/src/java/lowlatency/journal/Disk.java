package lowlatency.journal;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.MappedByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.channels.ReadableByteChannel;
import java.nio.channels.WritableByteChannel;
import java.util.ArrayList;
import java.util.List;

/** A channel for the checks: it writes nothing, and it notes what it was asked to do, in order. */
final class Disk extends FileChannel {
    final List<String> calls = new ArrayList<>();
    private final int most;
    long written;

    /** It takes at most this many bytes at a time, as a real write may. */
    Disk(int most) {
        this.most = most;
    }

    @Override
    public int write(ByteBuffer from) {
        int n = Math.min(most, from.remaining());
        for (int i = 0; i < n; i++) {
            if (from.get() != 0) {
                throw new AssertionError("a byte that is not zero");
            }
        }
        written += n;
        calls.add("write");
        return n;
    }

    @Override
    public void force(boolean metaData) {
        calls.add("force " + metaData);
    }

    @Override
    protected void implCloseChannel() {
        calls.add("close");
    }

    private static UnsupportedOperationException no() {
        return new UnsupportedOperationException("the journal does not use this");
    }

    @Override
    public int read(ByteBuffer to) {
        throw no();
    }

    @Override
    public long read(ByteBuffer[] to, int offset, int length) {
        throw no();
    }

    @Override
    public long write(ByteBuffer[] from, int offset, int length) {
        throw no();
    }

    @Override
    public long position() {
        throw no();
    }

    @Override
    public FileChannel position(long at) {
        throw no();
    }

    @Override
    public long size() {
        throw no();
    }

    @Override
    public FileChannel truncate(long size) {
        throw no();
    }

    @Override
    public long transferTo(long at, long count, WritableByteChannel to) {
        throw no();
    }

    @Override
    public long transferFrom(ReadableByteChannel from, long at, long count) {
        throw no();
    }

    @Override
    public int read(ByteBuffer to, long at) {
        throw no();
    }

    @Override
    public int write(ByteBuffer from, long at) {
        throw no();
    }

    @Override
    public MappedByteBuffer map(MapMode mode, long at, long size) {
        throw no();
    }

    @Override
    public FileLock lock(long at, long size, boolean shared) throws IOException {
        throw no();
    }

    @Override
    public FileLock tryLock(long at, long size, boolean shared) throws IOException {
        throw no();
    }
}
