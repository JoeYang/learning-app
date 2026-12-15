package lowlatency.probing;

/** The case of a live order that a lookup no longer finds, because another one was removed. */
final class LostOrder {
    private LostOrder() {}

    /** In a table of 8 slots with no mixing, orders 1 and 9 both start at slot 1. */
    static String lookup(LongMap<String> map) {
        // snippet:lost
        map.put(1, "buy 300");
        // 9 also starts at slot 1
        map.put(9, "sell 100");
        // leaves a hole at slot 1
        map.blank(1);
        // null, but 9 is live
        return map.get(9);
        // end-snippet:lost
    }
}
