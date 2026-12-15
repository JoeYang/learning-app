package lowlatency.symbols;

import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * One order line in the style of FIX: numbered fields, with a bar between them. It is a model,
 * with none of the framing and checks of a real one: a field given twice, or a zero, is left to the
 * caller. The same four fields are read in two ways.
 */
final class Line {
    int symbol;
    long price;
    long qty;
    long orderId;

    /** The way a first version is written: cut the text up, then parse the pieces. */
    void readAsText(byte[] line, Map<String, Integer> symbols) {
        String text = new String(line, StandardCharsets.US_ASCII);
        for (String field : text.split("\\|")) {
            String value = field.substring(3);
            switch (field.substring(0, 2)) {
                case "55" -> symbol = symbols.getOrDefault(value, Symbols.UNKNOWN);
                case "44" -> price = Math.round(Double.parseDouble(value) * 10_000);
                case "38" -> qty = Long.parseLong(value);
                case "11" -> orderId = Long.parseLong(value);
                default -> { }
            }
        }
    }

    /** The same fields, read where they lie. False if the line is broken or a field is bad. */
    boolean readInPlace(byte[] line, Symbols symbols) {
        symbol = Symbols.UNKNOWN;
        price = qty = orderId = Digits.BAD;
        int from = 0;
        while (from < line.length) {
            int to = from;
            while (to < line.length && line[to] != '|') {
                to++;
            }
            if (to - from < 4 || line[from + 2] != '=') {
                return false;
            }
            int value = from + 3;
            switch ((int) Digits.whole(line, from, from + 2)) {
                case (int) Digits.BAD -> {
                    return false;
                }
                case 55 -> symbol = symbols.number(line, value, to);
                case 44 -> price = Digits.price4(line, value, to);
                case 38 -> qty = Digits.whole(line, value, to);
                case 11 -> orderId = Digits.whole(line, value, to);
                default -> { }
            }
            from = to + 1;
        }
        return symbol != Symbols.UNKNOWN && price != Digits.BAD
            && qty != Digits.BAD && orderId != Digits.BAD;
    }
}
