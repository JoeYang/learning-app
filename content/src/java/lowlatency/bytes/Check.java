package lowlatency.bytes;

import java.lang.foreign.Arena;
import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;
import java.lang.management.ManagementFactory;

/**
 * Runs every behaviour that the slides of session 5 claim of the code, and the sums of its
 * numbers. A failure throws, so the JVM exits 1.
 */
public final class Check {
    private Check() {}

    private static final int CALLS = 1_000_000;
    /** What the thread's allocation counter may be off by, in bytes. */
    private static final int SLACK = 16 * 1024;
    private static final com.sun.management.ThreadMXBean BEAN =
        (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();

    /** One step of some work, called with the number of the call. */
    private interface Work {
        void run(int i);
    }

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    /** The bytes that this thread allocated while it made {@code calls} calls of the work. */
    private static long allocatedBy(Work work, int calls) {
        long before = BEAN.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < calls; i++) {
            work.run(i);
        }
        return BEAN.getCurrentThreadAllocatedBytes() - before;
    }

    /** Writes a number as bytes, least significant first or last: no flyweight is involved. */
    private static void putBytes(MemorySegment seg, long at, long value, int size, boolean little) {
        for (int i = 0; i < size; i++) {
            int shift = 8 * (little ? i : size - 1 - i);
            seg.set(ValueLayout.JAVA_BYTE, at + i, (byte) (value >>> shift));
        }
    }

    /** Two ticks written byte by byte in the layout of the slide: price 8, quantity 4, instrument 4. */
    private static MemorySegment twoTicks(MemorySegment seg) {
        putBytes(seg, 0, 5025, 8, true);
        putBytes(seg, 8, 300, 4, true);
        putBytes(seg, 12, 4001, 4, true);
        putBytes(seg, 16, 5031, 8, true);
        putBytes(seg, 24, 100, 4, true);
        putBytes(seg, 28, 4001, 4, true);
        return seg;
    }

    public static void main(String[] args) {
        expect(BEAN.isThreadAllocatedMemorySupported(), "allocation counting is supported");
        readsEachFieldWhereItLies();
        byteOrderIsPartOfTheLayout();
        aWindowCannotSeeOutsideItsSegment();
        offHeapMemoryEndsWithItsArena();
        keptFlyweightReadsTheRefilledBuffer();
        readingMakesNoObject();
        theSumsOnTheSlides();
        System.out.println("bytes: ok");
    }

    static void readsEachFieldWhereItLies() {
        MemorySegment seg = twoTicks(MemorySegment.ofArray(new byte[32]));
        TickView view = new TickView();
        view.wrap(seg, 0);
        expect(view.price() == 5025 && view.quantity() == 300 && view.instrument() == 4001,
            "the first tick is read at offsets 0, 8 and 12");
        view.wrap(seg, 16);
        expect(view.price() == 5031 && view.quantity() == 100 && view.instrument() == 4001,
            "the second tick is read 16 bytes on");
    }

    static void byteOrderIsPartOfTheLayout() {
        MemorySegment seg = MemorySegment.ofArray(new byte[16]);
        putBytes(seg, 0, 5025, 8, false);
        long read = new TickView().wrap(seg, 0).price();
        expect(read != 5025, "a big-endian number read as little-endian is not the same number");
        expect(read == Long.reverseBytes(5025), "it is the same bytes in the other order");
    }

    static void aWindowCannotSeeOutsideItsSegment() {
        TickView view = new TickView().wrap(MemorySegment.ofArray(new byte[16]), 16);
        try {
            view.price();
        } catch (IndexOutOfBoundsException e) {
            return;
        }
        throw new AssertionError("a read past the end of the segment was allowed");
    }

    /** An off-heap segment is read like a heap one, until its arena is closed. */
    static void offHeapMemoryEndsWithItsArena() {
        Arena arena = Arena.ofConfined();
        MemorySegment seg = arena.allocate(16, 8);
        expect(seg.isNative(), "the segment is off the heap");
        TickView view = new TickView().wrap(seg, 0).set(5025, 300, 4001);
        expect(view.price() == 5025, "readable while the arena is open");
        arena.close();
        try {
            view.price();
        } catch (IllegalStateException e) {
            return;
        }
        throw new AssertionError("a read after the arena was closed was allowed");
    }

    /** The case: a flyweight kept on a buffer reads whatever the buffer holds after the refill. */
    static void keptFlyweightReadsTheRefilledBuffer() {
        MemorySegment buf = MemorySegment.ofArray(new byte[16]);
        new TickView().wrap(buf, 0).set(5025, 300, 4001);
        expect(Kept.keptRead(buf) == 5031, "the kept window shows the refilled price, not 5025");

        new TickView().wrap(buf, 0).set(5025, 300, 4001);
        long copied = new TickView().wrap(buf, 0).price();
        Kept.refill(buf);
        expect(copied == 5025, "a value copied out before the refill stays");
    }

    static void readingMakesNoObject() {
        MemorySegment seg = twoTicks(MemorySegment.ofArray(new byte[32]));
        TickView view = new TickView();
        long[] sink = new long[1];
        Work read = i -> {
            view.wrap(seg, (i & 1) * TickView.SIZE);
            sink[0] += view.price() + view.quantity() + view.instrument();
        };
        allocatedBy(read, 200_000);
        long bytes = allocatedBy(read, CALLS);
        expect(sink[0] != 0, "the loop ran");
        expect(bytes < SLACK, "a million reads allocated " + bytes);

        int n = 100_000;
        Tick[] kept = new Tick[n];
        long built = allocatedBy(i -> kept[i] = Tick.read(view.wrap(seg, (i & 1) * TickView.SIZE)), n);
        expect(built >= 16L * n, "building an object for each tick allocated " + built);
        expect(kept[1].price() == 5031 && kept[0].price() == 5025, "the objects are copies");
    }

    /** The numbers of the slides, as the slides say them. */
    static void theSumsOnTheSlides() {
        expect(TickView.PX + 8 == TickView.QTY, "the price takes bytes 0 to 7");
        expect(TickView.QTY + 4 == TickView.INST, "the quantity takes bytes 8 to 11");
        expect(TickView.INST + 4 == TickView.SIZE, "the instrument takes bytes 12 to 15");
        expect(2 * TickView.SIZE == 32, "the third tick starts at byte 32");
        expect(3 * TickView.SIZE == 48, "the fourth tick starts at byte 48");
        expect(32L * 100_000 == 3_200_000, "32 bytes a tick at 100,000 ticks a second");
    }
}
