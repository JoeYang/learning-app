package lowlatency.size;

import java.lang.reflect.Field;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Supplier;

/**
 * Runs every behaviour that the slides of session 17 claim. The size of an object depends on the
 * collector, the heap and the headers, so this first reads the header and the pointer of the JVM
 * it runs in, then checks every size against the rule of the slides: the header, plus the fields,
 * rounded up to 8.
 */
public final class Check {
    private Check() {}

    private static final Sizes SIZES = new Sizes();
    /** 12 bytes, or 8 with compact headers. */
    private static final int HEADER = SIZES.of(Variants.Empty::new) < 12 ? 8 : 12;
    /** 4 bytes, or 8 without compressed pointers. */
    private static final int POINTER = SIZES.of(() -> new Order[1_000]) < 6_000 ? 4 : 8;

    static void expect(boolean ok, String message) {
        if (!ok) {
            throw new AssertionError(message);
        }
    }

    /** The rule of the slides. */
    static int rule(int header, int fields) {
        return (header + fields + 7) / 8 * 8;
    }

    private static void weighs(String name, Supplier<?> make, int fields) {
        double got = SIZES.of(make);
        int want = rule(HEADER, fields);
        expect(Math.abs(got - want) < 0.5, name + ": " + got + " bytes, not " + want);
    }

    /** The bytes of the fields that the class declares, read from the class itself. */
    private static int fieldsOf(Class<?> type) {
        int bytes = 0;
        for (Field f : type.getDeclaredFields()) {
            Class<?> t = f.getType();
            bytes += t == long.class ? 8 : t == int.class ? 4
                : t == byte.class || t == boolean.class ? 1 : POINTER;
        }
        return bytes;
    }

    public static void main(String[] args) {
        theRuleGivesTheNumbersOfTheSlides();
        theRuleHoldsInThisJvm();
        theOrderOfTheFieldsDoesNotMatter();
        anArrayOfOrdersHoldsNoOrders();
        theMapWeighsMoreThanTheOrders();
        theSumsOfTheSlides();
        System.out.println("size: ok");
    }

    /** The table of the first rule, the order, and what one more field costs. */
    static void theRuleGivesTheNumbersOfTheSlides() {
        int[] fields = {0, 1, 8, 12, 16};
        int[] usual = {16, 16, 24, 24, 32};
        int[] compact = {8, 16, 16, 24, 24};
        for (int i = 0; i < fields.length; i++) {
            expect(rule(12, fields[i]) == usual[i], "12-byte header, " + fields[i]);
            expect(rule(8, fields[i]) == compact[i], "8-byte header, " + fields[i]);
        }
        int order = fieldsOf(Order.class) - 2 * POINTER + 2 * 4;
        expect(order == 41 && 12 + order == 53 && rule(12, order) == 56, "the order: 41, 53, 56");
        expect(fieldsOf(Variants.WithFlag.class) == fieldsOf(Order.class) + 1, "one flag more");
        expect(fieldsOf(Variants.WithFilled.class) == fieldsOf(Order.class) + 4, "one int more");
        expect(fieldsOf(Variants.Shuffled.class) == fieldsOf(Order.class), "the same fields");
        expect(rule(12, order + 1) == 56, "one more flag is free");
        expect(rule(12, order + 4) == 64, "one more whole number costs 8");
        expect(rule(12, order + 2 * 4) == 64, "pointers of 8 bytes: 64");
        expect(rule(8, order) == 56, "compact headers: still 56");
        expect(rule(8, order + 4) == 56, "compact headers: the whole number is free");
    }

    static void theRuleHoldsInThisJvm() {
        weighs("no fields", Variants.Empty::new, 0);
        weighs("one flag", Variants.OneFlag::new, 1);
        weighs("one long", Variants.OneLong::new, 8);
        weighs("a long and an int", Variants.LongAndInt::new, 12);
        weighs("a long and two ints", Variants.LongAndTwoInts::new, 16);
        weighs("the order", Order::new, fieldsOf(Order.class));
        weighs("the order and a flag", Variants.WithFlag::new, fieldsOf(Variants.WithFlag.class));
        int filled = fieldsOf(Variants.WithFilled.class);
        weighs("the order and an int", Variants.WithFilled::new, filled);
        weighs("a level", Variants.Level::new, fieldsOf(Variants.Level.class));
    }

    static void theOrderOfTheFieldsDoesNotMatter() {
        double tidy = SIZES.of(Order::new);
        double careless = SIZES.of(Variants.Shuffled::new);
        expect(Math.abs(tidy - careless) < 0.5, "same fields: " + tidy + " and " + careless);
    }

    static void anArrayOfOrdersHoldsNoOrders() {
        Order[] orders = new Order[1_000];
        for (Order o : orders) {
            expect(o == null, "a new array holds no orders");
        }
        double bytes = SIZES.of(() -> new Order[1_000]);
        expect(Math.abs(bytes - (16 + 1_000 * POINTER)) < 0.5, "the pointers alone: " + bytes);
    }

    /** 50,000 orders in a standard map that was sized for them. */
    static void theMapWeighsMoreThanTheOrders() {
        int n = 50_000;
        Order one = new Order();
        long before = Sizes.allocated();
        Map<Long, Order> byId = HashMap.newHashMap(n);
        for (long id = 1_000; id < 1_000 + n; id++) {
            byId.put(id, one);
        }
        long map = Sizes.allocated() - before;
        double orders = n * SIZES.of(Order::new);
        expect(byId.size() == n, "all the orders are in the map");
        int node = rule(HEADER, 4 + 3 * POINTER);
        long want = (long) n * (node + rule(HEADER, 8)) + 131_072L * POINTER;
        expect(Math.abs(map - want) < want / 50, "the map took " + map + ", not " + want);
        expect(HEADER == 8 || map > orders, "map " + map + ", orders " + orders);
    }

    static void theSumsOfTheSlides() {
        expect(2_000 * 40 == 80_000, "the levels: 80 KB");
        expect(50_000 * 56 == 2_800_000, "the orders: 2.8 MB");
        expect(50_000 * 56 + 131_072 * 4 == 3_324_288, "the map: 3.3 MB");
        expect(50_000 * 8 == 400_000, "8 bytes less on each order: 0.4 MB");
        double gb = 1L << 30;
        expect(Math.round(430e6 * 60 / gb * 10) == 240, "430 million at 60 bytes: 24.0 GB");
        expect(Math.round(430e6 * 72 / gb * 10) == 288, "430 million at 72 bytes: 28.8 GB");
        expect(3 * 8 + 2 * 4 + 1 + 2 * 4 == 41 && 56 + 4 == 60, "41 bytes as arrays, or 60");
    }
}
