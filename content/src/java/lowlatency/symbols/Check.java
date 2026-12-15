package lowlatency.symbols;

import java.lang.management.ManagementFactory;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/** Runs every behaviour that the slides of session 19 claim of the code. It asserts no time. */
public final class Check {
    private Check() {}

    private static final com.sun.management.ThreadMXBean BEAN =
        (com.sun.management.ThreadMXBean) ManagementFactory.getThreadMXBean();
    private static final int N = 20_000;
    private static final byte[] LINE =
        ascii("55=BHP.AX|54=1|38=00500|44=45.6700|11=1000012345|59=0");
    private static Object kept;

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    private static byte[] ascii(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }

    /** The bytes of one call, as a mean over many, after a first round. */
    private static double each(Supplier<?> work) {
        for (int i = 0; i < N; i++) {
            kept = work.get();
        }
        long before = BEAN.getCurrentThreadAllocatedBytes();
        for (int i = 0; i < N; i++) {
            kept = work.get();
        }
        return (BEAN.getCurrentThreadAllocatedBytes() - before) / (double) N;
    }

    public static void main(String[] args) {
        aStringIsTwoObjects();
        eightLettersFitInALong();
        twoLongSymbolsLookAlikeWhenCut();
        paddingIsNotPartOfASymbol();
        symbolsGetTheirNumbersBeforeTheOpen();
        aViewIsNotAString();
        numbersAreReadWhereTheyLie();
        bothWaysReadTheSameLine();
        badLinesAreRefused();
        onlyTheTextWayAllocates();
        aDoubleCannotHoldMostPrices();
        System.out.println("symbols: ok");
    }

    /** The String and the array of its letters: 48 bytes for six letters, or 40 to 56 elsewhere. */
    static void aStringIsTwoObjects() {
        byte[] wire = ascii("BHP.AX");
        double text = each(() -> new String(wire, StandardCharsets.US_ASCII));
        double letters = each(() -> new byte[6]);
        expect(letters >= 16 && text >= letters + 16, "a String " + text + ", array " + letters);
        String all = "55=BHP.AX|54=1";
        expect(each(() -> all.substring(3, 9)) >= letters + 16, "a substring copies");
    }

    static void eightLettersFitInALong() {
        byte[] b = ascii("xBHPx");
        expect(Symbols.pack(b, 1, 4) == ('B' << 16 | 'H' << 8 | 'P'), "three letters, three bytes");
        expect(Symbols.pack(b, 1, 4) == Symbols.pack(ascii("BHP"), 0, 3), "equal text, equal key");
        expect(Symbols.pack(b, 1, 4) != Symbols.pack(ascii("BPH"), 0, 3), "the order counts");
        expect(Symbols.pack(ascii("ABCDEFGH"), 0, 8) > 0, "eight letters fit");
        expect(Symbols.pack(ascii("ABCDEFGHI"), 0, 9) == Symbols.NO_KEY, "nine are refused");
        expect(Symbols.pack(new byte[] {(byte) 0xc1, 'A'}, 0, 2) == 0xc141L, "a byte has no sign");
    }

    /** The case: the two options differ in their ninth letter. */
    static void twoLongSymbolsLookAlikeWhenCut() {
        byte[] low = ascii("ESZ6 C6900");
        byte[] high = ascii("ESZ6 C6950");
        expect(low.length == 10 && low[8] != high[8], "they differ in the ninth letter");
        expect(Symbols.pack(low, 0, 8) == Symbols.pack(high, 0, 8), "cut to eight, one key");
        expect(Symbols.key(low, 0, 10) == Symbols.NO_KEY, "whole, they are refused");
    }

    static void paddingIsNotPartOfASymbol() {
        byte[] padded = ascii("BHP     ");
        expect(Symbols.pack(padded, 0, 8) != Symbols.pack(padded, 0, 3), "spaces make another key");
        expect(Symbols.key(padded, 0, 8) == Symbols.key(padded, 0, 3), "trimmed, the same key");
        expect(Symbols.key(ascii("   "), 0, 3) == Symbols.NO_KEY, "spaces alone are no symbol");
    }

    static void symbolsGetTheirNumbersBeforeTheOpen() {
        List<String> today = new ArrayList<>();
        for (int n = 0; n < 3 * 26 * 26; n++) {
            char a = (char) ('A' + n % 26);
            char b = (char) ('A' + n / 26 % 26);
            today.add("" + a + b + "XYZ".charAt(n / 676) + "Q");
        }
        Symbols symbols = new Symbols(today);
        for (int n = 0; n < today.size(); n++) {
            byte[] text = ascii(today.get(n));
            expect(symbols.number(text, 0, text.length) == n, today.get(n) + " is number " + n);
        }
        for (String text : today) {
            byte[] other = ascii(text.replace('Q', 'R'));
            expect(symbols.number(other, 0, other.length) == Symbols.UNKNOWN, "unknown: " + text);
        }
        // Small tables, nearly half full: some of their walks go over the end and round again.
        for (int from = 0; from + 15 <= today.size(); from++) {
            Symbols few = new Symbols(today.subList(from, from + 15));
            for (int n = 0; n < 15; n++) {
                expect(few.number(ascii(today.get(from + n)), 0, 4) == n, "table from " + from);
            }
        }
        expect(symbols.number(ascii("AA"), 0, 2) == Symbols.UNKNOWN, "a new symbol is unknown");
        expect(symbols.number(ascii("AAQAAQAAQ"), 0, 9) == Symbols.UNKNOWN, "so is a long one");
        expect(symbols.number(ascii(""), 0, 0) == Symbols.UNKNOWN, "and an empty one");
        expect(symbols.number(new byte[3], 0, 3) == Symbols.UNKNOWN, "and one of zero bytes");
        byte[] oneZero = {0, 'A', 'A', 'Q'};
        expect(symbols.number(oneZero, 0, 4) == Symbols.UNKNOWN, "or with one");
        expect(new Symbols(List.of()).number(ascii("BHP"), 0, 3) == Symbols.UNKNOWN, "no symbols");
        refused(() -> new Symbols(List.of("ESZ6 C6900")), "a symbol of ten letters");
        refused(() -> new Symbols(List.of("BHP", "BHP ")), "the same symbol twice");
        refused(() -> new Symbols(List.of("AB\u00e9")), "a letter outside ASCII");
    }

    private static void refused(Runnable bad, String what) {
        try {
            bad.run();
        } catch (IllegalArgumentException e) {
            return;
        }
        throw new AssertionError("not refused: " + what);
    }

    static void aViewIsNotAString() {
        View view = new View().over(LINE, 3, 6);
        expect(view.toString().equals("BHP.AX"), "the same text");
        expect(!"BHP.AX".contentEquals("BHP") && "BHP.AX".contentEquals(view), "compared as text");
        expect(!"BHP.AX".equals((Object) view), "a String equals only a String");
        expect(!view.equals((Object) "BHP.AX") && view.equals(view), "and the view only itself");
        Map<CharSequence, Integer> bySymbol = new HashMap<>();
        bySymbol.put("BHP.AX", 7);
        expect(bySymbol.get(view) == null, "the view does not find it");
        expect(bySymbol.get(view.toString()) == 7, "a copy of its text does");
        View odd = new View().over(new byte[] {'X', 'A', (byte) 0xe9, 'B'}, 1, 2);
        expect(odd.charAt(1) == 0xe9, "a byte has no sign");
        for (int outside : new int[] {-1, 2}) {
            try {
                odd.charAt(outside);
            } catch (IndexOutOfBoundsException e) {
                continue;
            }
            throw new AssertionError("the view read outside itself at " + outside);
        }
        expect(odd.subSequence(1, 2).charAt(0) == 0xe9, "a part of a view");
        for (int[] part : new int[][] {{0, 3}, {-1, 1}, {2, 1}}) {
            try {
                odd.subSequence(part[0], part[1]);
            } catch (IndexOutOfBoundsException e) {
                continue;
            }
            throw new AssertionError("a part from " + part[0] + " to " + part[1]);
        }
    }

    static void numbersAreReadWhereTheyLie() {
        String line = new String(LINE, StandardCharsets.US_ASCII);
        int from = line.indexOf("38=") + 3;
        expect(Integer.parseInt(line, from, from + 5, 10) == 500, "the JDK reads a range");
        expect(Digits.whole(LINE, from, from + 5) == 500, "and so do we, from the bytes");
        String nines = "9".repeat(18);
        expect(Digits.whole(ascii(nines), 0, 18) == 999_999_999_999_999_999L, "18 digits fit");
        expect(Digits.whole(ascii(nines + "9"), 0, 19) == Digits.BAD, "19 may not");
        String whole = "9".repeat(14);
        expect(Digits.price4(ascii(whole), 0, 14) == 999_999_999_999_990_000L, "14 and 4 decimals");
        expect(Digits.price4(ascii(whole + "9"), 0, 15) == Digits.BAD, "15 may not");
        String[] good = {"45.6700", "45.67", "45", "0.0001", "00045.670000", "45."};
        long[] want = {456_700, 456_700, 450_000, 1, 456_700, 450_000};
        for (int i = 0; i < good.length; i++) {
            expect(Digits.price4(ascii(good[i]), 0, good[i].length()) == want[i], good[i]);
        }
        for (String bad : new String[] {"", ".", "45.67001", "4x.10", "45.6x", "-1", "45.67.1",
            "1234567890123456789"}) {
            expect(Digits.price4(ascii(bad), 0, bad.length()) == Digits.BAD, "refused: " + bad);
        }
    }

    static void bothWaysReadTheSameLine() {
        Line text = new Line();
        Line bytes = new Line();
        text.readAsText(LINE, Map.of("BHP.AX", 0));
        expect(bytes.readInPlace(LINE, new Symbols(List.of("BHP.AX"))), "a good line");
        expect(text.symbol == 0 && bytes.symbol == 0, "the symbol is number 0");
        expect(text.price == 456_700 && bytes.price == 456_700, "45.67 is 456,700");
        expect(text.qty == 500 && bytes.qty == 500, "the quantity");
        expect(text.orderId == 1_000_012_345L && bytes.orderId == text.orderId, "our own id");
    }

    static void badLinesAreRefused() {
        Symbols symbols = new Symbols(List.of("BHP.AX"));
        for (String bad : new String[] {"", "55", "55=", "55=RIO.AX|38=5|44=1|11=1",
            "55=BHP.AX|38=5|44=1|11=1|5x=0", "0g=BHP.AX|38=5|44=1|11=1", "55xBHP.AX|38=5|44=1|11=1", "55=BHP.AX|38=5x|44=1|11=1",
            "55=BHP.AX|38=5|44=1.x|11=1", "55=BHP.AX|38=5|44=1"}) {
            expect(!new Line().readInPlace(ascii(bad), symbols), "refused: " + bad);
        }
    }

    static void onlyTheTextWayAllocates() {
        Line line = new Line();
        Map<String, Integer> map = Map.of("BHP.AX", 0);
        Symbols symbols = new Symbols(List.of("BHP.AX"));
        double text = each(() -> {
            line.readAsText(LINE, map);
            return line;
        });
        double bytes = each(() -> {
            line.readInPlace(LINE, symbols);
            return line;
        });
        expect(text > 400, "cut up as text: " + text);
        expect(bytes < 1, "read in place: " + bytes);
    }

    static void aDoubleCannotHoldMostPrices() {
        expect(0.1 + 0.2 != 0.3, "0.1 and 0.2 do not make 0.3");
        expect(1_000 + 2_000 == 3_000, "ten-thousandths do");
    }
}
