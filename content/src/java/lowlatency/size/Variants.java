package lowlatency.size;

/** The order again, with one thing changed in each, and the small classes of the first rule. */
final class Variants {
    private Variants() {}

    /** No fields at all. */
    static final class Empty {}

    static final class OneFlag {
        boolean live;
    }

    static final class OneLong {
        long id;
    }

    static final class LongAndInt {
        long id;
        int qty;
    }

    static final class LongAndTwoInts {
        long id;
        int qty;
        int filled;
    }

    /** The fields of the order, declared in a careless order. */
    static final class Shuffled {
        byte side;
        long id;
        Shuffled next;
        int qty;
        long price;
        Shuffled prev;
        int instrument;
        long time;
    }

    /** The order with one more flag. */
    static final class WithFlag {
        long id;
        long price;
        long time;
        int qty;
        int instrument;
        byte side;
        boolean live;
        WithFlag next;
        WithFlag prev;
    }

    /** The order with one more whole number. */
    static final class WithFilled {
        long id;
        long price;
        long time;
        int qty;
        int instrument;
        int filled;
        byte side;
        WithFilled next;
        WithFilled prev;
    }

    /** A price level: its price, its size, its count of orders, and the ends of its queue. */
    static final class Level {
        long price;
        long size;
        int orders;
        Order first;
        Order last;
    }
}
