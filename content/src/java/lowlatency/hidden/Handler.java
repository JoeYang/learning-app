package lowlatency.hidden;

/** What both handlers do with an order: the side is a number from the wire. */
interface Handler {
    void onOrder(int side, long id);
}
