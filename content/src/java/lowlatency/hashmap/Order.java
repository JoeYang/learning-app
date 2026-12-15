package lowlatency.hashmap;

/** A live order, found by its id when a fill or a cancel arrives. */
record Order(long id, Side side, long quantity) {}
