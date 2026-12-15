package lowlatency.hidden;

import java.util.List;

/** The case: a handler that reads well, has no {@code new} in it, and allocates on four lines. */
final class NoisyHandler implements Handler {
    private final Log log;
    private final List<Listener> listeners;
    private Runnable timer = () -> {};
    private long expired;

    NoisyHandler(Log log, List<Listener> listeners) {
        this.log = log;
        this.listeners = listeners;
    }

    @Override
    // snippet:noisy
    public void onOrder(
            int n, long id) {
        Side s = Side.values()[n];
        log.debug("order {}", id);
        for (Listener l : listeners)
            l.onOrder(s, id);
        timer = () -> expire(id);
    }
    // end-snippet:noisy

    private void expire(long id) {
        expired = id;
    }

    long runTimer() {
        timer.run();
        return expired;
    }
}
