package lowlatency.clocks;

/** A clock that gives nanoseconds as a long. The real ones are nanoTime and the wall clock. */
interface Ticker {
    long nanos();
}
