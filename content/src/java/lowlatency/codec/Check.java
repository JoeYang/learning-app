package lowlatency.codec;

import java.lang.foreign.Arena;
import java.lang.foreign.MemorySegment;
import java.lang.management.ManagementFactory;
import java.nio.charset.StandardCharsets;

/** Runs every behaviour that the slides of session 23 claim of the code. It asserts no time. */
public final class Check {
    private Check() {}

    private static final com.sun.management.ThreadMXBean BEAN =
        (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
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
            neitherWayAllocates(memory);
            longTextsFitToTheLimit(arena.allocate(200_000));
        }
        fixSaysTheSame();
        fixCountsAndSums();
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

    /** A length takes two bytes with no sign: 40,000 comes back whole, and 65,536 is refused. */
    static void longTextsFitToTheLimit(MemorySegment memory) {
        OrderWriter w = order(new OrderWriter().begin(memory, 0));
        w.text(new byte[40_000]).text(new byte[65_535]);
        OrderReader r = new OrderReader(true);
        r.wrap(memory, 0);
        expect(r.account(TEXT) == 40_000 && r.note(TEXT) == 65_535, "two long texts");
        try {
            order(new OrderWriter().begin(memory, 0)).text(new byte[65_536]);
        } catch (IllegalArgumentException e) {
            return;
        }
        throw new AssertionError("a text whose length does not fit in two bytes");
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

    static void neitherWayAllocates(MemorySegment memory) {
        OrderWriter w = new OrderWriter();
        OrderReader r = new OrderReader(true);
        FixOrder fix = new FixOrder();
        byte[] symbol = ascii("BHP.AX");
        long sum = 0;
        long before = 0;
        int n = 20_000;
        for (int i = 0; i < 2 * n; i++) {
            if (i == n) {
                before = BEAN.getCurrentThreadAllocatedBytes();
            }
            order(w.begin(memory, 0)).text(ACCOUNT).text(NOTE);
            r.wrap(memory, 0);
            sum += r.price() + r.account(TEXT) + r.note(TEXT);
            fix.write(i, 456_700, 500, symbol, '1', ACCOUNT);
            sum += fix.length();
        }
        double each = (BEAN.getCurrentThreadAllocatedBytes() - before) / (double) n;
        expect(each < 1 && sum > 0, "bytes for each order: " + each);
    }

    private static String fix(long id, long price, int qty) {
        FixOrder fix = new FixOrder();
        fix.write(id, price, qty, ascii("BHP.AX"), '1', ACCOUNT);
        return new String(fix.line(), fix.from(), fix.length(), StandardCharsets.US_ASCII)
            .replace('\u0001', '|');
    }

    static void fixSaysTheSame() {
        String text = fix(7, 456_700, 500);
        String want = "8=FIX.4.4|9=52|35=D|1=ACC-17|11=7|55=BHP.AX|54=1|38=500|44=45.6700|10=244|";
        expect(text.equals(want), text);
        expect(fix(1_000_012_345L, 456_700, 500).length() == 83, "83 bytes, an id of ten digits");
        expect(fix(0, 1, 1).contains("|44=0.0001|"), "a price below one");
        expect(fix(Long.MAX_VALUE, 10_000, 1).contains("|11=9223372036854775807|"), "a long id");
        try {
            fix(-1, 1, 1);
        } catch (IllegalArgumentException e) {
            return;
        }
        throw new AssertionError("a negative id");
    }

    /** The length is counted, and the sum added up, by another way than the writer's. */
    static void fixCountsAndSums() {
        for (long id : new long[] {1, 99, 12_345, 1_000_012_345L, Long.MAX_VALUE}) {
            String text = fix(id, 456_700 + id % 1_000, 500);
            int body = text.indexOf('|', text.indexOf("|9=") + 1) + 1;
            int tail = text.indexOf("|10=") + 1;
            String length = text.substring(text.indexOf("|9=") + 3, body - 1);
            expect(tail - body == Integer.parseInt(length), "the length of the body: " + text);
            int sum = 0;
            for (char c : text.substring(0, tail).toCharArray()) {
                sum = (sum + (c == '|' ? 1 : c)) % 256;
            }
            expect(text.endsWith("|10=" + "%03d".formatted(sum) + "|"), sum + ": " + text);
        }
    }
}
