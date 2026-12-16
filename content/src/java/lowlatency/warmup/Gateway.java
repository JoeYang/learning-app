package lowlatency.warmup;

/** Where the engine hands its orders. */
interface Gateway {
    void send(int symbol, int side, long price, long qty);
}
