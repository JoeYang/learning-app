package lowlatency.snapshot;

import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicIntegerArray;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/** Runs every behaviour that the slides of session 22 claim of the code. It asserts no time. */
public final class Check {
    private Check() {}

    private static final int STOCK = 1;
    /** Before the split: 1,000 shares at up to 100 dollars. After it: 10,000 at up to 10. */
    private static final Limits BEFORE =
        new Limits(1, new long[] {5, 1_000}, new long[] {5, 100});

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) throws Exception {
        aSnapshotNeverChanges();
        oneReadGivesOneVersion();
        twoReadsMixTwoVersions();
        aBlindStoreLosesAChange();
        twoPublishersLoseNothing();
        readersSeeWholeVersions();
        compareAndSetComparesReferences();
        theFreeListIsAStack();
        aHeadThatCameBackFoolsThePlainList();
        theCountedListIsNotFooled();
        noSlotHasTwoOwners();
        System.out.println("snapshot: ok");
    }

    static void aSnapshotNeverChanges() {
        long[] qty = {5, 1_000};
        Limits limits = new Limits(1, qty, new long[] {5, 100});
        qty[STOCK] = 9;
        expect(limits.maxQty(STOCK) == 1_000, "the caller's own array is not shared");
        Limits next = limits.with(STOCK, 10_000, 10);
        expect(limits.maxQty(STOCK) == 1_000 && limits.maxPrice(STOCK) == 100, "the old stays");
        expect(limits.version() == 1 && next.version() == 2, "each version has a number");
        expect(next.maxQty(STOCK) == 10_000 && next.maxPrice(STOCK) == 10, "both have changed");
        expect(next.maxQty(0) == 5 && next.maxPrice(0) == 5, "the others are carried over");
        try {
            new Limits(1, new long[2], new long[1]);
        } catch (IllegalArgumentException e) {
            return;
        }
        throw new AssertionError("half of the limits were accepted");
    }

    static void oneReadGivesOneVersion() {
        Gate gate = new Gate(BEFORE);
        expect(gate.allows(STOCK, 1_000, 100), "inside the old limits");
        expect(!gate.allows(STOCK, 1_001, 100), "one share too many");
        expect(!gate.allows(STOCK, 1_000, 101), "one dollar too many");
        gate.change(STOCK, 10_000, 10);
        expect(gate.allows(STOCK, 10_000, 10), "inside the new limits");
        expect(!gate.allows(STOCK, 10_000, 100), "the mix of both is refused");
    }

    /** The first case: the price limit of the old version, and the quantity limit of the new. */
    static void twoReadsMixTwoVersions() {
        Gate gate = new Gate(BEFORE);
        boolean passed = gate.allowsReadTwice(
            STOCK, 10_000, 100, () -> gate.change(STOCK, 10_000, 10));
        expect(passed, "10,000 shares at 100 pass, which neither version allows");
        expect(!gate.allows(STOCK, 10_000, 100), "the new version refuses it");
        expect(!new Gate(BEFORE).allows(STOCK, 10_000, 100), "so did the old");
    }

    static void aBlindStoreLosesAChange() {
        Gate gate = new Gate(BEFORE);
        gate.changeBlindly(STOCK, 10_000, 10, () -> gate.change(0, 7, 7));
        expect(gate.current().maxQty(0) == 5, "the change of the other publisher is gone");
    }

    static void twoPublishersLoseNothing() throws Exception {
        int each = 20_000;
        Gate gate = new Gate(BEFORE);
        together(List.of(
            () -> publish(gate, 0, each),
            () -> publish(gate, STOCK, each)));
        Limits last = gate.current();
        expect(last.version() == 1 + 2L * each, "every change made one version: " + last.version());
        expect(last.maxQty(0) == each && last.maxQty(STOCK) == each, "the last of each is there");
    }

    private static void publish(Gate gate, int instrument, int times) {
        for (int i = 1; i <= times; i++) {
            gate.change(instrument, i, i);
        }
    }

    /**
     * Both limits of a version are the same number, so a reader can tell a mix. The other thread
     * publishes until the reader has seen many versions. That a reader sees all of a version rests
     * on the field, which the last test looks at: a race that goes well proves nothing.
     */
    static void readersSeeWholeVersions() throws Exception {
        Gate gate = new Gate(new Limits(1, new long[2], new long[2]));
        AtomicBoolean done = new AtomicBoolean();
        AtomicLong versionsSeen = new AtomicLong();
        together(List.of(
            () -> {
                long end = System.nanoTime() + 20_000_000_000L;
                for (int i = 1; versionsSeen.get() < 1_000; i++) {
                    expect(System.nanoTime() - end < 0, "the reader sees new versions");
                    gate.change(STOCK, i, i);
                }
                done.set(true);
            },
            () -> {
                long seen = 0;
                while (!done.get()) {
                    Limits now = gate.current();
                    expect(now.maxQty(STOCK) == now.maxPrice(STOCK), "a whole version");
                    expect(now.version() >= seen, "versions never go back");
                    if (now.version() != seen) {
                        seen = now.version();
                        versionsSeen.incrementAndGet();
                    }
                }
            }));
        Field field = Gate.class.getDeclaredField("current");
        boolean ordered = field.getType() == AtomicReference.class
            || Modifier.isVolatile(field.getModifiers());
        expect(ordered, "the reference is stored with a rule that orders it");
    }

    static void compareAndSetComparesReferences() {
        Long stored = Long.valueOf(1_000_000);
        Long equal = Long.valueOf(1_000_000);
        AtomicReference<Long> boxed = new AtomicReference<>(stored);
        expect(stored.equals(equal) && stored != equal, "equal numbers, two objects");
        expect(!boxed.compareAndSet(equal, 2L), "an equal number is not the same object");
        expect(boxed.compareAndSet(stored, 2L), "the same object is");
        AtomicReference<Long> small = new AtomicReference<>(100L);
        expect(small.compareAndSet(100L, 101L), "small numbers are shared, so a test passes");
        expect(new AtomicLong(1_000_000).compareAndSet(1_000_000, 2), "a long has no such trap");
    }

    static void theFreeListIsAStack() {
        for (boolean counted : new boolean[] {false, true}) {
            FreeList free = new FreeList(3, counted);
            expect(free.take() == 0 && free.take() == 1 && free.take() == 2, "all three");
            expect(free.take() == FreeList.NONE && free.take() == FreeList.NONE, "then none");
            free.give(1);
            free.give(2);
            expect(free.take() == 2 && free.take() == 1, "the last back is the first out");
            expect(new FreeList(0, counted).take() == FreeList.NONE, "a pool of none");
        }
    }

    /** The second case, step by step. In the pause, the first thread is off its core. */
    private static int takeWhileOthersAreBusy(FreeList free) {
        return free.take(new Runnable() {
            private boolean ran;

            @Override
            public void run() {
                if (!ran) {
                    ran = true;
                    expect(free.take() == 0, "the other thread takes slot 0");
                    expect(free.take() == 1, "and slot 1, which it keeps");
                    free.give(0);
                }
            }
        });
    }

    static void aHeadThatCameBackFoolsThePlainList() {
        FreeList free = new FreeList(3, false);
        expect(takeWhileOthersAreBusy(free) == 0, "the first thread gets slot 0");
        expect(free.take() == 1, "the next take hands out slot 1, which is in use");
    }

    static void theCountedListIsNotFooled() {
        FreeList free = new FreeList(3, true);
        expect(takeWhileOthersAreBusy(free) == 0, "the first thread tries again, and gets slot 0");
        expect(free.take() == 2, "the next take hands out slot 2, which is free");
        expect(free.take() == FreeList.NONE, "and slot 1 stays with its owner");
    }

    static void noSlotHasTwoOwners() throws Exception {
        FreeList free = new FreeList(4, true);
        AtomicIntegerArray owners = new AtomicIntegerArray(4);
        Runnable user = () -> {
            for (int i = 0; i < 100_000; i++) {
                int slot = free.take();
                if (slot != FreeList.NONE) {
                    expect(owners.incrementAndGet(slot) == 1, "slot " + slot + " has one owner");
                    owners.decrementAndGet(slot);
                    free.give(slot);
                }
            }
        };
        together(List.of(user, user, user));
        boolean[] back = new boolean[4];
        for (int i = 0; i < 4; i++) {
            back[free.take()] = true;
        }
        expect(back[0] && back[1] && back[2] && back[3], "all four are back, each once");
        expect(free.take() == FreeList.NONE, "and no more");
    }

    /** Runs the tasks at the same time, and fails if one of them does. */
    private static void together(List<Runnable> tasks) throws Exception {
        CyclicBarrier start = new CyclicBarrier(tasks.size());
        AtomicReference<Throwable> failed = new AtomicReference<>();
        List<Thread> threads = new ArrayList<>();
        for (Runnable task : tasks) {
            threads.add(Thread.ofPlatform().daemon().start(() -> {
                try {
                    start.await();
                    task.run();
                } catch (Throwable e) {
                    failed.compareAndSet(null, e);
                }
            }));
        }
        for (Thread thread : threads) {
            thread.join(30_000);
            expect(!thread.isAlive() || failed.get() != null, "a thread is stuck");
        }
        if (failed.get() != null) {
            throw new AssertionError("in a thread", failed.get());
        }
    }
}
