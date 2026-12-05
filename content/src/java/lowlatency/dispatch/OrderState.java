package lowlatency.dispatch;

/**
 * The life of an order as an enum with a switch, in place of one State object for each state. A
 * move that the order may not make is refused with an exception, and the exception is the
 * failure path: a correct run never makes one.
 */
public enum OrderState {
    NEW,
    PARTIALLY_FILLED,
    FILLED,
    CANCELLED;

    /** What can happen to an order. */
    public enum Event {
        PARTIAL_FILL,
        FULL_FILL,
        CANCEL
    }

    // snippet:values
    // values() copies its array on every call: keep one
    private static final OrderState[] VALUES = values();

    public static OrderState fromCode(int code) {
        return VALUES[code];
    }
    // end-snippet:values

    public boolean isTerminal() {
        return this == FILLED || this == CANCELLED;
    }

    // snippet:transition
    public OrderState on(Event event) {
        return switch (this) {
            case NEW, PARTIALLY_FILLED -> switch (event) {
                case PARTIAL_FILL -> PARTIALLY_FILLED;
                case FULL_FILL -> FILLED;
                case CANCEL -> CANCELLED;
            };
            case FILLED, CANCELLED -> throw refuse(event);
        };
    }
    // end-snippet:transition

    private IllegalStateException refuse(Event event) {
        return new IllegalStateException(this + " refuses " + event);
    }
}
