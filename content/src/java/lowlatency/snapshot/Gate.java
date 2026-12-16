package lowlatency.snapshot;

import java.util.concurrent.atomic.AtomicReference;

/** The check of an order against the limits, which other threads may change at any time. */
final class Gate {
    private final AtomicReference<Limits> current;

    Gate(Limits first) {
        current = new AtomicReference<>(first);
    }

    // snippet:check
    boolean allows(int id,
            long qty, long price) {
        Limits now = current.get();
        return qty <= now.maxQty(id)
            && price
                <= now.maxPrice(id);
    }
    // end-snippet:check

    /** The mistake of the first case. `between` stands for what other threads do meanwhile. */
    boolean allowsReadTwice(int id, long qty, long price, Runnable between) {
        boolean priceOk = price <= current.get().maxPrice(id);
        between.run();
        return priceOk && qty <= current.get().maxQty(id);
    }

    // snippet:change
    void change(int id,
            long qty, long price) {
        Limits old;
        Limits next;
        do {
            old = current.get();
            next = old.with(
                id, qty, price);
        } while (!current
            .compareAndSet(old, next));
    }
    // end-snippet:change

    /** The mistake: a plain store, so the change of another publisher may be lost. */
    void changeBlindly(int id, long qty, long price, Runnable between) {
        Limits next = current.get().with(id, qty, price);
        between.run();
        current.set(next);
    }

    Limits current() {
        return current.get();
    }
}
