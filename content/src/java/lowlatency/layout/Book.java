package lowlatency.layout;

/** One side of an order book, best price first, held in one of two layouts. */
interface Book {
    /** Adds size at a price: a new level if the price is new. */
    void add(long price, long size);

    /** The size at this price, or 0. */
    long sizeAt(long price);

    int levels();

    /** The best price: the highest. Throws IllegalStateException on an empty book. */
    long best();
}
