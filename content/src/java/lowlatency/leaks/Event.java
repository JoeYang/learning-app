package lowlatency.leaks;

/** One event of the log. Its time was stamped when it was written there. */
record Event(Kind kind, long time, long id) {
    enum Kind {
        NEW,
        CANCEL,
        CANCEL_ALL,
        /** The log's own timer event: the engine asked for it, and the log says when it fires. */
        TIMER
    }
}
