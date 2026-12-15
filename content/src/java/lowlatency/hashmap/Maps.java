package lowlatency.hashmap;

import java.util.HashMap;
import java.util.Map;

/** Two maps for a day of 1,000 orders: the first grows on the way there, the second never does. */
final class Maps {
    private Maps() {}

    // snippet:size
    static Map<Long, Order> grows() {
        // 1,000 is a table size
        return new HashMap<>(1_000);
    }

    static Map<Long, Order> ready() {
        // 1,000 is a count of orders
        return HashMap
            .newHashMap(1_000);
    }
    // end-snippet:size
}
