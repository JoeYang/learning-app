package lowlatency.hidden;

import java.util.List;

/** The same work with nothing allocated: each line of {@link NoisyHandler} with its fix. */
final class CleanHandler implements Handler {
    private final Log log;
    private final Listener[] listeners;
    /** Made once. It reads the id from a field when it runs, so it captures nothing new. */
    private final Runnable timer = this::expire;
    private long timerId;
    private long expired;

    CleanHandler(Log log, List<Listener> listeners) {
        this.log = log;
        this.listeners = listeners.toArray(new Listener[0]);
    }

    @Override
    public void onOrder(int n, long id) {
        Side s = Side.ALL[n];
        if (log.isDebug()) {
            log.debug("order {}", id);
        }
        for (int i = 0; i < listeners.length; i++) {
            listeners[i].onOrder(s, id);
        }
        timerId = id;
    }

    private void expire() {
        expired = timerId;
    }

    long runTimer() {
        timer.run();
        return expired;
    }
}
