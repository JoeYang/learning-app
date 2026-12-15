package lowlatency.hidden;

/** Something that wants to hear of each order. */
interface Listener {
    void onOrder(Side side, long id);
}
