package lowlatency.reuse;

/** The case of an order that went back to the pool while its first holder still read it. */
final class Mistakes {
    private Mistakes() {}

    static long staleRead(OrderPool pool) {
        // snippet:stale
        Order mine = pool.acquire();
        mine.set(1, 5025, 300);
        pool.release(mine);
        Order next = pool.acquire();
        next.set(2, 5031, 100);
        return mine.priceTicks();
        // end-snippet:stale
    }
}
