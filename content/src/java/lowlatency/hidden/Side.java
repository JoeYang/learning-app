package lowlatency.hidden;

/** The side of an order, sent on the wire as a number. */
enum Side {
    BUY,
    SELL;

    /** The constants, copied once: the method that lists them makes a new array at each call. */
    static final Side[] ALL = values();
}
