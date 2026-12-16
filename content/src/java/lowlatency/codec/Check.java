package lowlatency.codec;

import java.lang.foreign.Arena;
import java.lang.foreign.MemorySegment;
import java.nio.charset.StandardCharsets;

/** Runs every behaviour that the slides of session 23 claim of the code. It asserts no time. */
public final class Check {
    private Check() {}

    private static final byte[] ACCOUNT = ascii("ACC-17");
    private static final byte[] NOTE = ascii("urgent");
    private static final byte[] TEXT = new byte[65_536];

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    private static byte[] ascii(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }

    private static String text(int length) {
        return new String(TEXT, 0, length, StandardCharsets.US_ASCII);
    }

    public static void main(String[] args) {
        try (Arena arena = Arena.ofConfined()) {
            MemorySegment memory = arena.allocate(1_024);
            anOrderGoesAndComesBack(memory);
            theHeaderIsWhatTheSlideShows(memory);
            outOfOrderGivesTheOtherText(memory);
            theChecksRefuseIt(memory);
            oldAndNewReadEachOther(memory);
            ownConstantsBreakOnTheUpgrade(memory);
            theLastMessageShowsThrough(memory);
        }
        System.out.println("codec: ok");
    }

    private static OrderWriter order(OrderWriter w) {
        return w.id(7).price(456_700).qty(500).symbol(42).side('1');
    }

    static void anOrderGoesAndComesBack(MemorySegment memory) {
        for (long at : new long[] {0, 3, 200}) {
            OrderWriter w = order(new OrderWriter().begin(memory, at)).minQty(100);
            w.text(ACCOUNT).text(NOTE);
            expect(w.size() == 8 + 29 + 2 + 6 + 2 + 6, "53 bytes: " + w.size());
            OrderReader r = new OrderReader(true);
            r.wrap(memory, at);
            expect(text(r.account(TEXT)).equals("ACC-17"), "the account");
            expect(text(r.note(TEXT)).equals("urgent"), "the note");
            expect(r.id() == 7 && r.price() == 456_700 && r.qty() == 500, "fixed fields, any time");
            expect(r.symbol() == 42 && r.side() == '1' && r.minQty() == 100, "in any order");
        }
        OrderWriter empty = order(new OrderWriter().begin(memory, 0)).text(new byte[0]).text(NOTE);
        OrderReader r = new OrderReader(true);
        r.wrap(memory, 0);
        expect(r.account(TEXT) == 0 && text(r.note(TEXT)).equals("urgent"), "an empty account");
        expect(empty.size() == 8 + 29 + 2 + 2 + 6, "an empty text costs two bytes");
    }

    static void theHeaderIsWhatTheSlideShows(MemorySegment memory) {
        new OrderWriter().begin(memory, 0);
        int[] want = {29, 0, 2, 0, 7, 0, 1, 0};
        for (int i = 0; i < want.length; i++) {
            expect(memory.get(java.lang.foreign.ValueLayout.JAVA_BYTE, i) == want[i], "byte " + i);
        }
    }

    static void outOfOrderGivesTheOtherText(MemorySegment memory) {
        order(new OrderWriter().begin(memory, 0)).text(ACCOUNT).text(NOTE);
        OrderReader r = new OrderReader(false);
        r.wrap(memory, 0);
        expect(text(r.note(TEXT)).equals("ACC-17"), "the note, asked for first, is the account");
        expect(text(r.account(TEXT)).equals("urgent"), "and the account is the note");
        r.wrap(memory, 0);
        r.account(TEXT);
        expect(text(r.account(TEXT)).equals("urgent"), "the account, asked for twice, is the note");
    }

    static void theChecksRefuseIt(MemorySegment memory) {
        order(new OrderWriter().begin(memory, 0)).text(ACCOUNT).text(NOTE);
        OrderReader first = new OrderReader(true);
        first.wrap(memory, 0);
        refused(() -> first.note(TEXT), "the note before the account");
        OrderReader twice = new OrderReader(true);
        twice.wrap(memory, 0);
        twice.account(TEXT);
        refused(() -> twice.account(TEXT), "the account twice");
        twice.wrap(memory, 0);
        expect(twice.account(TEXT) == 6, "a new message starts again");
    }

    private static void refused(Runnable bad, String what) {
        try {
            bad.run();
        } catch (IllegalStateException | IndexOutOfBoundsException e) {
            return;
        }
        throw new AssertionError("not refused: " + what);
    }

    /** A reader of version 0 is one that never asks for the new field. */
    static void oldAndNewReadEachOther(MemorySegment memory) {
        order(new OrderWriter().beginOld(memory, 0)).text(ACCOUNT).text(NOTE);
        OrderReader r = new OrderReader(true);
        r.wrap(memory, 0);
        expect(r.minQty() == Layout.NONE, "an old message has no such field");
        expect(r.qty() == 500 && text(r.account(TEXT)).equals("ACC-17"), "the rest is right");
        order(new OrderWriter().begin(memory, 0)).minQty(100).text(ACCOUNT).text(NOTE);
        r.wrap(memory, 0);
        expect(text(r.account(TEXT)).equals("ACC-17"), "an old reader steps over the new field");
    }

    /** The first case: the length of the account is read from the bytes of the new field. */
    static void ownConstantsBreakOnTheUpgrade(MemorySegment memory) {
        order(new OrderWriter().beginOld(memory, 0)).text(ACCOUNT).text(NOTE);
        OrderReader r = new OrderReader(true);
        r.wrapWithOwn(memory, 0, Layout.BLOCK_0, 0);
        expect(text(r.account(TEXT)).equals("ACC-17"), "before the upgrade all is well");
        order(new OrderWriter().begin(memory, 0)).minQty(100).text(ACCOUNT).text(NOTE);
        r.wrapWithOwn(memory, 0, Layout.BLOCK_0, 0);
        expect(r.price() == 456_700 && r.qty() == 500, "after it, the fixed fields are right");
        expect(r.account(TEXT) == 100, "but the account has 100 letters: the new field");
        order(new OrderWriter().begin(memory, 0)).text(ACCOUNT).text(NOTE);
        r.wrapWithOwn(memory, 0, Layout.BLOCK_0, 0);
        expect(r.account(TEXT) == 0, "or none, when the new field was not sent");
    }

    /** The second case: the minimum quantity of the last order. */
    static void theLastMessageShowsThrough(MemorySegment memory) {
        OrderWriter w = new OrderWriter();
        order(w.begin(memory, 0)).minQty(500).text(ACCOUNT).text(NOTE);
        order(w.beginOver(memory, 0)).text(ACCOUNT).text(NOTE);
        OrderReader r = new OrderReader(true);
        r.wrap(memory, 0);
        expect(r.minQty() == 500, "nobody set it, and it is there");
        order(w.begin(memory, 0)).text(ACCOUNT).text(NOTE);
        r.wrap(memory, 0);
        expect(r.minQty() == Layout.NONE, "a writer that starts clean sends none");
    }
}
