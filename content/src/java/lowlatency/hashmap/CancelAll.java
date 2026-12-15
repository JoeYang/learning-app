package lowlatency.hashmap;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/** The case of cancels sent from a loop over a map: the loop's order is the order on the wire. */
final class CancelAll {
    private final Consumer<Order> wire;

    CancelAll(Consumer<Order> wire) {
        this.wire = wire;
    }

    // snippet:cancel
    void cancelAll(
          Map<Side, List<Order>> live) {
        for (var orders : live.values())
            orders.forEach(wire);
    }

    Map<Side, List<Order>> safeMap() {
        // always in declared order
        return new EnumMap<>(
            Side.class);
    }
    // end-snippet:cancel
}
