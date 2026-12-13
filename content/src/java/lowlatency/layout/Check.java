package lowlatency.layout;

import java.util.Map;
import java.util.TreeMap;

/**
 * Runs every behaviour that the slides of session 2 claim. Layout cannot be tested from Java, so
 * this checks only that both layouts hold the same book, and the arithmetic of the slides.
 */
public final class Check {
    private Check() {}

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    public static void main(String[] args) {
        bothLayoutsHoldTheSameBook();
        theArrayIsMadeOnce();
        anEmptyBookHasNoBestPrice();
        theArithmeticOfTheSlides();
        System.out.println("layout: ok");
    }

    /** The same 300 adds, in a fixed pseudo-random order, go into both layouts and a TreeMap. */
    static void bothLayoutsHoldTheSameBook() {
        Book chain = new ChainBook();
        Book array = new ArrayBook(64);
        Map<Long, Long> expected = new TreeMap<>();
        long seed = 12345;
        for (int i = 0; i < 300; i++) {
            seed = seed * 6364136223846793005L + 1442695040888963407L;
            long price = 1000 + ((seed >>> 33) % 41);
            long size = 1 + ((seed >>> 20) % 100);
            chain.add(price, size);
            array.add(price, size);
            expected.merge(price, size, Long::sum);
        }
        expect(expected.size() == 41, "all 41 prices were hit");
        expect(chain.levels() == 41 && array.levels() == 41, "41 levels in both");
        expect(chain.best() == 1040 && array.best() == 1040, "the best price is the highest");
        for (long price = 995; price <= 1045; price++) {
            long want = expected.getOrDefault(price, 0L);
            expect(chain.sizeAt(price) == want, "chain, price " + price);
            expect(array.sizeAt(price) == want, "array, price " + price);
        }
    }

    static void anEmptyBookHasNoBestPrice() {
        for (Book book : new Book[] {new ChainBook(), new ArrayBook(4)}) {
            try {
                book.best();
            } catch (IllegalStateException e) {
                expect(book.levels() == 0, "an empty book has no levels");
                continue;
            }
            throw new AssertionError("an empty book gave a best price");
        }
    }

    static void theArrayIsMadeOnce() {
        Book array = new ArrayBook(2);
        array.add(10, 1);
        array.add(11, 1);
        try {
            array.add(12, 1);
        } catch (IllegalStateException e) {
            expect(array.levels() == 2, "a full book is left as it was");
            return;
        }
        throw new AssertionError("a third level did not fit in two slots");
    }

    /** The numbers of the slides: eight longs to a 64-byte line, and 20 prices in three lines. */
    static void theArithmeticOfTheSlides() {
        int line = 64;
        expect(line / Long.BYTES == 8, "eight longs fill a line");
        expect(Math.ceilDiv(20 * Long.BYTES, line) == 3, "20 prices are 160 bytes: three lines");
        expect(Math.ceilDiv(56 + 20 * Long.BYTES, line) == 4, "starting 56 bytes into a line: four");
        expect(20 * 100 == 2000, "20 misses of 100 ns are 2 microseconds");
        expect(3 * 100 == 300 && 4 * 100 == 400, "3 or 4 misses of 100 ns are 0.3 to 0.4 microseconds");
        expect(7 * Long.BYTES + Long.BYTES == line, "seven padding longs and one field fill a line");
    }
}
