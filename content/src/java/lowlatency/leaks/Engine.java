package lowlatency.leaks;

/**
 * A model engine. Its state and its output depend on the events and on nothing else, as long as the
 * open orders come in a defined order. The digest sums up every output, in order.
 */
final class Engine {
    private final Open open;
    private long digest;
    private long now;
    private long nextId;

    Engine(Open open) {
        this.open = open;
    }

    void apply(Event e) {
        now = e.time();
        switch (e.kind()) {
            case NEW -> {
                open.add(e.id());
                send(nextId());
            }
            case CANCEL -> {
                open.remove(e.id());
                send(e.id());
            }
            case CANCEL_ALL, TIMER -> {
                for (long id : open.ids()) {
                    send(id);
                    open.remove(id);
                }
            }
        }
    }

    /** An id from a counter in the state: a replay draws the same ones. */
    private long nextId() {
        return ++nextId;
    }

    private void send(long id) {
        add(id);
        add(now);
    }

    private void add(long value) {
        digest = digest * 31 + value;
    }

    /** The sum of everything sent, and of the orders that are still open. */
    long digest() {
        long sum = digest;
        for (long id : open.ids()) {
            sum = sum * 31 + id;
        }
        return sum * 31 + nextId;
    }

    /** A second engine with the same state, as a standby has after it loads a snapshot. */
    Engine restored() {
        Engine copy = new Engine(open.restored());
        copy.digest = digest;
        copy.now = now;
        copy.nextId = nextId;
        return copy;
    }

    Open open() {
        return open;
    }
}
