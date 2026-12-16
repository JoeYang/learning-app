package lowlatency.leaks;

/** The open orders of an engine. What matters here is the order in which `ids` gives them. */
interface Open {
    void add(long id);

    void remove(long id);

    long[] ids();

    /** What a standby has after it loads a snapshot: the same orders, in a new structure. */
    Open restored();
}
